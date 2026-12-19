import type { GistConfig, SupabaseConfig } from '../types/vocab';

export interface MagicSyncPayload {
  g?: { t: string; i?: string }; // GitHub Gist token & id
  s?: { u: string; k: string; c: string }; // Supabase url, key, syncCode
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Generates a one-click sync bookmark URL using URL hash (#sync=...).
 * Hash fragments are never sent to any web server.
 */
export function buildMagicSyncUrl(
  gist: GistConfig,
  supabase: SupabaseConfig
): string {
  const payload: MagicSyncPayload = {};
  if (gist.token?.trim()) {
    payload.g = { t: gist.token.trim(), i: gist.gistId?.trim() || undefined };
  }
  if (supabase.url?.trim() && supabase.anonKey?.trim() && supabase.syncCode?.trim()) {
    payload.s = {
      u: supabase.url.trim(),
      k: supabase.anonKey.trim(),
      c: supabase.syncCode.trim(),
    };
  }

  const encoded = toBase64Url(JSON.stringify(payload));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sync=${encoded}`;
}

/**
 * Checks if current URL contains #sync=..., parses config, and immediately clears the hash
 * from the browser address bar for privacy.
 */
export function consumeMagicSyncFromHash(): {
  gist?: GistConfig;
  supabase?: SupabaseConfig;
} | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sync=')) return null;

  const encoded = hash.slice('#sync='.length).trim();
  // Immediately strip hash from address bar so it isn't exposed in screenshots or history
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  if (!encoded) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as MagicSyncPayload;
    const result: { gist?: GistConfig; supabase?: SupabaseConfig } = {};
    if (parsed.g?.t) {
      result.gist = { token: parsed.g.t, gistId: parsed.g.i || '' };
    }
    if (parsed.s?.u && parsed.s?.k && parsed.s?.c) {
      result.supabase = {
        url: parsed.s.u,
        anonKey: parsed.s.k,
        syncCode: parsed.s.c,
      };
    }
    return result.gist || result.supabase ? result : null;
  } catch {
    return null;
  }
}
