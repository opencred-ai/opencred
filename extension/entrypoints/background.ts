import {
  DEFAULT_SETTINGS,
  getLastFailedAttemptAt,
  getSubjectsUpdatedAt,
  loadSettings,
  saveSettings,
  saveSubjectsCache,
  setLastFailedAttemptAt,
} from '../src/lib/storage';
import { parseSubject, validSubjectsFrom } from '../src/lib/subjects';
import type { Subject } from '../src/lib/types';

/**
 * The only four requests the extension's own code makes, all from this service worker:
 *   GET https://opencred.ai/api/subjects              the public list, at most once every 6 hours
 *   GET https://opencred.ai/api/subjects/<slug>       one public record, when a mark is hovered or
 *                                                     focused, or Deep View is opened
 *   GET https://opencred.ai/api/card/<slug>           one shareable person card PNG, only on Copy card
 *   GET https://opencred.ai/api/card/claim/<id>       one shareable claim card PNG, only on Copy claim
 * All are sent without cookies and without a referrer. The API answers with
 * Access-Control-Allow-Origin: *, so no host permission is needed.
 */
const REMOTE_SUBJECTS_URL = 'https://opencred.ai/api/subjects';
const REMOTE_CARD_URL = 'https://opencred.ai/api/card';
const REQUEST_OPTIONS = {
  method: 'GET',
  headers: { Accept: 'application/json' },
  credentials: 'omit',
  referrerPolicy: 'no-referrer',
} as const;
const CARD_REQUEST_OPTIONS = {
  method: 'GET',
  headers: { Accept: 'image/png' },
  credentials: 'omit',
  referrerPolicy: 'no-referrer',
} as const;
const REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FAILED_ATTEMPT_COOLDOWN_MS = 5 * 60 * 1000;
const DETAIL_TTL_MS = 5 * 60 * 1000;
const MAX_CACHED_DETAILS = 24;
const CARD_TTL_MS = 5 * 60 * 1000;
const MAX_CACHED_CARDS = 24;

let inFlightRefresh: Promise<boolean> | null = null;
const detailCache = new Map<string, { subject: Subject; fetchedAt: number }>();
const inFlightDetails = new Map<string, Promise<{ subject: Subject | null; offline: boolean }>>();
const cardCache = new Map<string, { dataBase64: string; fetchedAt: number }>();
const inFlightCards = new Map<string, Promise<{ dataBase64: string | null; offline: boolean }>>();

async function performRefresh(): Promise<boolean> {
  const [updatedAt, lastFailedAttemptAt] = await Promise.all([
    getSubjectsUpdatedAt(),
    getLastFailedAttemptAt(),
  ]);

  if (updatedAt > 0 && Date.now() - updatedAt < REFRESH_INTERVAL_MS) {
    return false;
  }

  if (lastFailedAttemptAt > 0 && Date.now() - lastFailedAttemptAt < FAILED_ATTEMPT_COOLDOWN_MS) {
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(REMOTE_SUBJECTS_URL, {
      ...REQUEST_OPTIONS,
      signal: controller.signal,
    });

    if (!response.ok) {
      await setLastFailedAttemptAt(Date.now());
      return false;
    }

    const payload: unknown = await response.json();
    const list = Array.isArray(payload)
      ? payload
      : typeof payload === 'object' && payload !== null && 'subjects' in payload
        ? (payload as { subjects: unknown }).subjects
        : null;

    // An entry with an unexpected value is skipped; the rest of the list is still used.
    const subjects = validSubjectsFrom(list);
    if (subjects.length > 0) {
      await saveSubjectsCache(subjects);
      return true;
    }

    await setLastFailedAttemptAt(Date.now());
  } catch {
    await setLastFailedAttemptAt(Date.now());
    // Silent fallback: bundled src/data/subjects.json remains active.
  } finally {
    clearTimeout(timer);
  }
  return false;
}

function refreshSubjectsIfStale(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = performRefresh().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

function storeDetailCache(slug: string, subject: Subject): void {
  if (detailCache.has(slug)) {
    detailCache.delete(slug);
  }
  detailCache.set(slug, { subject, fetchedAt: Date.now() });
  while (detailCache.size > MAX_CACHED_DETAILS) {
    const oldest = detailCache.keys().next().value;
    if (!oldest) break;
    detailCache.delete(oldest);
  }
}

async function fetchSubjectDetailInBackground(
  rawSlug: string,
  force = false,
): Promise<{ subject: Subject | null; offline: boolean }> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return { subject: null, offline: false };
  }

  if (!force) {
    const cached = detailCache.get(slug);
    if (cached && Date.now() - cached.fetchedAt < DETAIL_TTL_MS) {
      return { subject: cached.subject, offline: false };
    }
  }

  const existing = inFlightDetails.get(slug);
  if (existing) return existing;

  const task = (async (): Promise<{ subject: Subject | null; offline: boolean }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${REMOTE_SUBJECTS_URL}/${encodeURIComponent(slug)}`, {
        ...REQUEST_OPTIONS,
        signal: controller.signal,
      });

      if (!response.ok) {
        return { subject: null, offline: response.status >= 500 };
      }

      const subject = parseSubject(await response.json());
      if (subject) {
        storeDetailCache(slug, subject);
        return { subject, offline: false };
      }
      return { subject: null, offline: false };
    } catch {
      return { subject: null, offline: true };
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => {
    inFlightDetails.delete(slug);
  });

  inFlightDetails.set(slug, task);
  return task;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function storeCardCache(cacheKey: string, dataBase64: string): void {
  if (cardCache.has(cacheKey)) {
    cardCache.delete(cacheKey);
  }
  cardCache.set(cacheKey, { dataBase64, fetchedAt: Date.now() });
  while (cardCache.size > MAX_CACHED_CARDS) {
    const oldest = cardCache.keys().next().value;
    if (!oldest) break;
    cardCache.delete(oldest);
  }
}

async function fetchCardPngInBackground(
  cacheKey: string,
  fetcher: (signal: AbortSignal) => Promise<Response>,
): Promise<{ dataBase64: string | null; offline: boolean }> {
  const cached = cardCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CARD_TTL_MS) {
    return { dataBase64: cached.dataBase64, offline: false };
  }

  const existing = inFlightCards.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<{ dataBase64: string | null; offline: boolean }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetcher(controller.signal);
      if (!response.ok) {
        return { dataBase64: null, offline: response.status >= 500 };
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('image/png')) {
        return { dataBase64: null, offline: false };
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0) {
        return { dataBase64: null, offline: false };
      }
      const dataBase64 = arrayBufferToBase64(buffer);
      storeCardCache(cacheKey, dataBase64);
      return { dataBase64, offline: false };
    } catch {
      return { dataBase64: null, offline: true };
    } finally {
      clearTimeout(timer);
    }
  })().finally(() => {
    inFlightCards.delete(cacheKey);
  });

  inFlightCards.set(cacheKey, task);
  return task;
}

function fetchPersonCardInBackground(rawSlug: string): Promise<{ dataBase64: string | null; offline: boolean }> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return Promise.resolve({ dataBase64: null, offline: false });
  }
  return fetchCardPngInBackground(`person:${slug}`, (signal) =>
    fetch(`${REMOTE_CARD_URL}/${encodeURIComponent(slug)}`, {
      ...CARD_REQUEST_OPTIONS,
      signal,
    }),
  );
}

function fetchClaimCardInBackground(rawClaimId: string): Promise<{ dataBase64: string | null; offline: boolean }> {
  const claimId = rawClaimId.trim();
  if (!claimId || !/^[A-Za-z0-9_-]{1,128}$/.test(claimId)) {
    return Promise.resolve({ dataBase64: null, offline: false });
  }
  return fetchCardPngInBackground(`claim:${claimId}`, (signal) =>
    fetch(`${REMOTE_CARD_URL}/claim/${encodeURIComponent(claimId)}`, {
      ...CARD_REQUEST_OPTIONS,
      signal,
    }),
  );
}

export default defineBackground(() => {
  const init = async () => {
    const current = await loadSettings();
    await saveSettings({
      enabledX: typeof current.enabledX === 'boolean' ? current.enabledX : DEFAULT_SETTINGS.enabledX,
      enabledLinkedIn:
        typeof current.enabledLinkedIn === 'boolean'
          ? current.enabledLinkedIn
          : DEFAULT_SETTINGS.enabledLinkedIn,
      enabledBluesky:
        typeof current.enabledBluesky === 'boolean'
          ? current.enabledBluesky
          : DEFAULT_SETTINGS.enabledBluesky,
    });
    void refreshSubjectsIfStale();
  };

  browser.runtime.onInstalled.addListener(() => {
    void init();
  });

  browser.runtime.onStartup.addListener(() => {
    void refreshSubjectsIfStale();
  });

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (typeof message !== 'object' || message === null) {
      return undefined;
    }

    const msg = message as { type?: string; slug?: unknown; claimId?: unknown; force?: unknown };

    if (msg.type === 'OPENCRED_REFRESH_SUBJECTS') {
      void refreshSubjectsIfStale()
        .then((updated) => {
          sendResponse({ updated });
        })
        .catch(() => {
          sendResponse({ updated: false });
        });
      return true;
    }

    if (msg.type === 'OPENCRED_FETCH_SUBJECT_DETAIL' && typeof msg.slug === 'string') {
      void fetchSubjectDetailInBackground(msg.slug, Boolean(msg.force))
        .then((result) => {
          sendResponse(result);
        })
        .catch(() => {
          sendResponse({ subject: null, offline: true });
        });
      return true;
    }

    if (msg.type === 'OPENCRED_FETCH_PERSON_CARD' && typeof msg.slug === 'string') {
      void fetchPersonCardInBackground(msg.slug)
        .then((result) => {
          sendResponse(result);
        })
        .catch(() => {
          sendResponse({ dataBase64: null, offline: true });
        });
      return true;
    }

    if (msg.type === 'OPENCRED_FETCH_CLAIM_CARD' && typeof msg.claimId === 'string') {
      void fetchClaimCardInBackground(msg.claimId)
        .then((result) => {
          sendResponse(result);
        })
        .catch(() => {
          sendResponse({ dataBase64: null, offline: true });
        });
      return true;
    }

    return undefined;
  });
});
