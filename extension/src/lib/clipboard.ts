interface RuntimeApiLike {
  sendMessage?: (message: unknown) => Promise<unknown> | void;
}

interface CardResponse {
  dataBase64?: unknown;
  offline?: unknown;
}

export type CopyCardResult = 'copied' | 'failed';

function getRuntimeApi(): RuntimeApiLike | null {
  try {
    const g = globalThis as unknown as {
      browser?: { runtime?: RuntimeApiLike };
      chrome?: { runtime?: RuntimeApiLike };
    };
    const api = g.browser?.runtime ?? g.chrome?.runtime;
    if (api && typeof api.sendMessage === 'function') {
      return api;
    }
  } catch {
    // Running outside an extension context.
  }
  return null;
}

export function base64ToPngBlob(base64: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

async function fetchCardBlob(message: Record<string, unknown>): Promise<Blob> {
  const runtime = getRuntimeApi();
  if (!runtime?.sendMessage) {
    throw new Error('Extension runtime unavailable');
  }
  const response = (await runtime.sendMessage(message)) as CardResponse | undefined;
  if (!response || typeof response.dataBase64 !== 'string' || response.dataBase64.length === 0) {
    throw new Error('Card image unavailable');
  }
  return base64ToPngBlob(response.dataBase64);
}

/**
 * Writes an opencred PNG card to the system clipboard. Passes a Promise<Blob> directly to
 * ClipboardItem so Chrome keeps the click user gesture active while the background worker fetches
 * the PNG from opencred.ai.
 */
async function copyCardToClipboard(message: Record<string, unknown>): Promise<CopyCardResult> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.clipboard?.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return 'failed';
  }
  try {
    const pngBlobPromise = fetchCardBlob(message);
    const item = new ClipboardItem({ 'image/png': pngBlobPromise });
    await navigator.clipboard.write([item]);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function copyPersonCard(slug: string): Promise<CopyCardResult> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return Promise.resolve('failed');
  return copyCardToClipboard({ type: 'OPENCRED_FETCH_PERSON_CARD', slug: normalized });
}

export function copyClaimCard(claimId: string): Promise<CopyCardResult> {
  const normalized = claimId.trim();
  if (!normalized) return Promise.resolve('failed');
  return copyCardToClipboard({ type: 'OPENCRED_FETCH_CLAIM_CARD', claimId: normalized });
}
