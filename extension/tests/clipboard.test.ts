import { describe, expect, it } from 'bun:test';
import { base64ToPngBlob, copyClaimCard, copyPersonCard } from '../src/lib/clipboard';

describe('clipboard card copy helpers', () => {
  it('decodes base64 into an image/png Blob', async () => {
    // Minimal 4-byte PNG signature
    const pngSig = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const b64 = btoa(String.fromCharCode(...pngSig));
    const blob = base64ToPngBlob(b64);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(4);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes)).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('writes a person card PNG blob to clipboard via background runtime', async () => {
    const sent: unknown[] = [];
    const written: unknown[] = [];
    const g = globalThis as unknown as {
      browser?: unknown;
      navigator?: unknown;
      ClipboardItem?: unknown;
    };
    const prevBrowser = g.browser;
    const prevNavigator = g.navigator;
    const prevClipboardItem = g.ClipboardItem;

    const sampleB64 = btoa('PNG!');
    g.browser = {
      runtime: {
        async sendMessage(msg: unknown) {
          sent.push(msg);
          return { dataBase64: sampleB64, offline: false };
        },
      },
    };
    g.ClipboardItem = class MockClipboardItem {
      public readonly items: Record<string, Blob | Promise<Blob>>;
      constructor(items: Record<string, Blob | Promise<Blob>>) {
        this.items = items;
      }
    };
    g.navigator = {
      clipboard: {
        async write(items: Array<{ items: Record<string, Promise<Blob>> }>) {
          for (const item of items) {
            const blob = await item.items['image/png'];
            written.push(blob);
          }
        },
      },
    };

    try {
      const personRes = await copyPersonCard('Elon-Musk');
      expect(personRes).toBe('copied');
      expect(sent[0]).toEqual({ type: 'OPENCRED_FETCH_PERSON_CARD', slug: 'elon-musk' });

      const claimRes = await copyClaimCard('c_8e3658202202');
      expect(claimRes).toBe('copied');
      expect(sent[1]).toEqual({ type: 'OPENCRED_FETCH_CLAIM_CARD', claimId: 'c_8e3658202202' });
      expect(written.length).toBe(2);
    } finally {
      g.browser = prevBrowser;
      g.navigator = prevNavigator;
      g.ClipboardItem = prevClipboardItem;
    }
  });

  it('returns failed gracefully when background returns no image', async () => {
    const g = globalThis as unknown as {
      browser?: unknown;
      navigator?: unknown;
      ClipboardItem?: unknown;
    };
    const prevBrowser = g.browser;
    const prevNavigator = g.navigator;
    const prevClipboardItem = g.ClipboardItem;

    g.browser = {
      runtime: {
        async sendMessage() {
          return { dataBase64: null, offline: true };
        },
      },
    };
    g.ClipboardItem = class MockClipboardItem {
      public readonly items: Record<string, Promise<Blob>>;
      constructor(items: Record<string, Promise<Blob>>) {
        this.items = items;
      }
    };
    g.navigator = {
      clipboard: {
        async write(items: Array<{ items: Record<string, Promise<Blob>> }>) {
          await items[0]!.items['image/png'];
        },
      },
    };

    try {
      expect(await copyPersonCard('elon-musk')).toBe('failed');
      expect(await copyClaimCard('c_missing')).toBe('failed');
    } finally {
      g.browser = prevBrowser;
      g.navigator = prevNavigator;
      g.ClipboardItem = prevClipboardItem;
    }
  });
});
