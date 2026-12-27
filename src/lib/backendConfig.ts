/**
 * backendConfig — THE single source of truth for every Orchid Continuum backend
 * origin the frontend talks to.
 */

import { calyxRelativePath, requestUrlOf } from './calyxOrigin';
import { calyxPublicReadBase, calyxPublicReadUrl } from './calyxPublicRead';

const env = import.meta.env as Record<string, string | undefined>;

export const BACKEND_BASE_URL = (
  env.VITE_BACKEND_BASE_URL ||
  env.VITE_API_BASE_URL ||
  'https://orchid-continuum-public-api.onrender.com'
).replace(/\/$/, '');

/**
 * Canonical Calyx backend origin for University, Mission Control, and reviewer traffic.
 * VITE_CALYX_API_URL is the deployment contract documented for Orchid University.
 * Older aliases remain supported for backward-compatible deployments.
 */
export const CALYX_BACKEND_BASE_URL = (
  env.VITE_CALYX_API_URL ||
  env.VITE_CALYX_BACKEND_BASE_URL ||
  env.VITE_MISSION_CONTROL_BACKEND_URL ||
  'https://orchid-calyx-backend.onrender.com'
).replace(/\/$/, '');

/** Review builds only; null in production. See calyxPublicRead.ts. */
export const CALYX_PUBLIC_READ_BASE = calyxPublicReadBase(env.VITE_CALYX_PUBLIC_READ_BASE);
if ((env.VITE_CALYX_PUBLIC_READ_BASE ?? '').trim() && !CALYX_PUBLIC_READ_BASE) {
  console.warn('[backendConfig] VITE_CALYX_PUBLIC_READ_BASE was rejected; it must be a plain same-origin path.');
}

export const KNOWLEDGE_GRAPH_ENABLED =
  (env.VITE_ENABLE_KNOWLEDGE_GRAPH || '').trim().toLowerCase() === 'true';

const OWNER_SESSION_STORAGE_KEY = 'calyx_owner_session_bearer_v1';
const OWNER_SESSION_PATH = '/api/mission-control/owner/session';
const OWNER_TOKEN_SESSION_PATH = '/api/mission-control/owner/session-token';
const OWNER_TOKEN_REFRESH_PATH = '/api/mission-control/owner/session-token/refresh';

type OwnerTokenResponse = { token?: unknown };

type OwnerAuthFailurePayload = {
  detail?: unknown;
  message?: unknown;
  reason?: unknown;
};

function readOwnerBearerToken(): string | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(OWNER_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Whether this tab holds an owner bearer session. Exposes presence only, never
 * the token, so the member-read helper can defer to the owner identity.
 */
export function hasOwnerBearerSession(): boolean {
  return Boolean(readOwnerBearerToken());
}

function storeOwnerBearerToken(token: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(OWNER_SESSION_STORAGE_KEY, token);
  } catch {
    // The HttpOnly cookie remains available in browsers that permit it.
  }
}

function clearOwnerBearerToken(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(OWNER_SESSION_STORAGE_KEY);
  } catch {
    // Non-fatal.
  }
}

function ownerAuthFailureMessage(payload: OwnerAuthFailurePayload | null, status: number): string {
  const detail = payload?.detail ?? payload?.message ?? payload?.reason;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  return `Calyx backend rejected the owner session (${status}).`;
}

async function showOwnerAuthFailure(response: Response): Promise<void> {
  let payload: OwnerAuthFailurePayload | null = null;
  try {
    payload = await response.clone().json() as OwnerAuthFailurePayload;
  } catch {
    // Fall back to the status-based message below.
  }
  const message = ownerAuthFailureMessage(payload, response.status);
  window.dispatchEvent(new CustomEvent('oc-owner-auth-failure', { detail: { message, status: response.status } }));
  // Mission Control historically swallowed the locked-screen error state. Keep
  // owner authentication fail-closed, but make the failure impossible to miss
  // on Safari/iPad while the locked-screen component is being simplified.
  window.alert(`Mission Control sign-in failed:\n\n${message}`);
}

async function refreshOwnerBearerFromCookie(
  nativeFetch: typeof window.fetch,
): Promise<string | null> {
  try {
    const response = await nativeFetch(
      `${CALYX_BACKEND_BASE_URL}${OWNER_TOKEN_REFRESH_PATH}`,
      {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'include',
      },
    );
    if (!response.ok) return null;
    const payload = await response.json() as OwnerTokenResponse;
    if (typeof payload.token !== 'string' || !payload.token || payload.token === 'cookie') return null;
    storeOwnerBearerToken(payload.token);
    return payload.token;
  } catch {
    return null;
  }
}

declare global {
  interface Window {
    /**
     * Set once the owner-session fetch transport has been installed, so a
     * second import cannot wrap `window.fetch` twice.
     *
     * Declared rather than reached via `window as Window & Record<string,
     * unknown>`: Window has no index signature, so that cast did not typecheck
     * (TS2352), and declaring the one property we own is both accurate and how
     * this repo already handles ad-hoc globals (see useGlobeGl's `Window.Globe`).
     */
    __calyxOwnerSessionTransportInstalled?: boolean;
  }
}

/**
 * Install one owner-auth transport for every Calyx request.
 *
 * Mission Control creates one signed owner session. The same session is reused
 * automatically by taxonomy, runtime, harvester, governance, and other owner
 * tools. When Safari sends the valid cookie for reads but drops it on a later
 * cross-site POST/multipart request, the transport converts that same session
 * to a same-tab bearer and retries once. No second login is required.
 */
function installOwnerSessionTransport(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (window.__calyxOwnerSessionTransportInstalled) return;
  window.__calyxOwnerSessionTransportInstalled = true;

  const nativeFetch = window.fetch.bind(window);
  let ownerLoginAttemptInProgress = false;

  window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const originalUrl = requestUrlOf(input);
    const originalMethod = (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    // Exact parsed-origin match, never a string prefix: `startsWith` would hand
    // the owner bearer (and the cookie-recovery retry) to lookalikes such as
    // `https://<calyx-host>.attacker.test/...` or `https://<calyx-host>@attacker.test/...`.
    // Every credential decision below derives from this one gate.
    const calyxPath = calyxRelativePath(originalUrl, CALYX_BACKEND_BASE_URL);
    const isCalyxRequest = calyxPath !== null;
    const originalPath = calyxPath ?? '';
    const isOwnerLogin = isCalyxRequest && originalPath === OWNER_SESSION_PATH && originalMethod === 'POST';
    const isOwnerSessionInspection = isCalyxRequest && originalPath === OWNER_SESSION_PATH && originalMethod === 'GET';
    const isOwnerLogout = isCalyxRequest && originalPath === OWNER_SESSION_PATH && originalMethod === 'DELETE';
    const isTokenRefresh = isCalyxRequest && originalPath === OWNER_TOKEN_REFRESH_PATH;

    // Send exactly what was checked. For a string/URL/stringifiable input the
    // validated URL string is sent, never the original object: an object whose
    // toString changes, or a URL mutated during the recovery await below,
    // would otherwise be checked as Calyx and sent elsewhere with the bearer.
    // A Request is sent as-is: its URL is immutable and was read from the
    // native getter.
    let requestInput: RequestInfo | URL = input instanceof Request ? input : originalUrl;
    if (isOwnerLogin) {
      ownerLoginAttemptInProgress = true;
      requestInput = `${CALYX_BACKEND_BASE_URL}${OWNER_TOKEN_SESSION_PATH}`;
    }

    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));

    // A review build sends the journey's public GETs through its own origin, before any owner
    // credential is considered. A caller that authenticates itself is never diverted.
    const publicReadUrl = input instanceof Request || headers.has('Authorization')
      ? null
      : calyxPublicReadUrl(CALYX_PUBLIC_READ_BASE, { url: originalUrl, calyxPath, method: originalMethod });
    if (publicReadUrl) return nativeFetch(publicReadUrl, { ...init, headers, credentials: 'omit' });

    const existingBearer = readOwnerBearerToken();
    if (isCalyxRequest && existingBearer && !isOwnerLogin && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${existingBearer}`);
    }

    // Only Calyx (first-party, cookie-based owner session) requests should
    // default to sending credentials. Forcing 'include' on every fetch —
    // including third-party/public reads like iNaturalist, Supabase, and the
    // harvester — breaks CORS for any of them that (correctly) serve a
    // wildcard Access-Control-Allow-Origin, which the Fetch spec forbids
    // combining with credentialed requests.
    const credentials = init.credentials ?? (isCalyxRequest ? 'include' : 'same-origin');
    let response = await nativeFetch(requestInput, { ...init, headers, credentials });

    if (isOwnerLogin && !response.ok) {
      ownerLoginAttemptInProgress = false;
      await showOwnerAuthFailure(response);
    }

    if (isOwnerLogin && response.ok) {
      try {
        const payload = await response.clone().json() as OwnerTokenResponse;
        if (typeof payload.token === 'string' && payload.token && payload.token !== 'cookie') {
          storeOwnerBearerToken(payload.token);
        }
      } catch {
        // The follow-up owner-session inspection will fail closed.
      }
    }

    const shouldRecoverExistingSession =
      isCalyxRequest &&
      response.status === 401 &&
      !isOwnerLogin &&
      !isOwnerLogout &&
      !isTokenRefresh &&
      !headers.has('Authorization');

    if (shouldRecoverExistingSession) {
      const recoveredBearer = await refreshOwnerBearerFromCookie(nativeFetch);
      if (recoveredBearer) {
        const retryHeaders = new Headers(headers);
        retryHeaders.set('Authorization', `Bearer ${recoveredBearer}`);
        response = await nativeFetch(requestInput, {
          ...init,
          headers: retryHeaders,
          credentials: init.credentials ?? 'include',
        });
      }
    }

    if (isOwnerSessionInspection && ownerLoginAttemptInProgress) {
      ownerLoginAttemptInProgress = false;
      if (!response.ok) await showOwnerAuthFailure(response);
    }

    if (isOwnerLogout) {
      ownerLoginAttemptInProgress = false;
      clearOwnerBearerToken();
    }
    return response;
  };
}

installOwnerSessionTransport();

export const IMAGES_BACKEND_BASE_URL = (
  env.VITE_IMAGES_BACKEND_BASE_URL ||
  env.VITE_IMAGE_BACKEND_BASE_URL ||
  'https://orchidcontinuumharvester2.onrender.com'
).replace(/\/$/, '');

export const LEGACY_ONRENDER_BASE_URL = (
  env.VITE_LEGACY_ONRENDER_BASE_URL ||
  'https://orchidcontinuum.onrender.com'
).replace(/\/$/, '');

/**
 * Public Atlas occurrence points, generalised on the server (Calyx backend,
 * `app/atlas_intelligence/public_occurrences.py`): grid-cell centres only, no
 * raw coordinates and no locality text ever reach the browser.
 */
export const ATLAS_PUBLIC_READ_BASE_URL = resolveAtlasPublicReadBase(
  env.VITE_ATLAS_PUBLIC_READ_BASE_URL,
  CALYX_BACKEND_BASE_URL,
);
const ATLAS_PUBLIC_READ_DEFAULT = resolveAtlasPublicReadBase(undefined, CALYX_BACKEND_BASE_URL);
if ((env.VITE_ATLAS_PUBLIC_READ_BASE_URL ?? '').trim() && ATLAS_PUBLIC_READ_BASE_URL === ATLAS_PUBLIC_READ_DEFAULT) {
  // A review build whose override was rejected would otherwise fail only as CORS errors.
  console.warn('[backendConfig] VITE_ATLAS_PUBLIC_READ_BASE_URL was rejected as unsafe; public Atlas reads use Calyx /atlas/public.');
}
export const ATLAS_PUBLIC_OCCURRENCES_URL = `${ATLAS_PUBLIC_READ_BASE_URL}/occurrences`;
export const ATLAS_PUBLIC_CURATED_URL = `${ATLAS_PUBLIC_READ_BASE_URL}/curated-occurrences`;
/**
 * Public Atlas grid-cell summary (`app/atlas_intelligence/public_cells.py`):
 * record counts per generalised cell, never finer than each record's own
 * public cell, with no record ids or names.
 */
export const ATLAS_PUBLIC_CELLS_URL = `${ATLAS_PUBLIC_READ_BASE_URL}/cells`;

/**
 * Review-only override for the three public Atlas reads above.
 *
 * Unset (production): `${CALYX_BACKEND_BASE_URL}/atlas/public`, exactly as
 * before, with the existing request behaviour.
 *
 * Set (an isolated review build): the base those three reads use, either a
 * same-origin path that the review host rewrites to Calyx's `/atlas/public/*`
 * (e.g. `/calyx-atlas-public`) or an absolute https origin+path. It changes
 * nothing else: Mission Control, Calyx chat and every owner route still use
 * CALYX_BACKEND_BASE_URL, so no Calyx allowlist has to be widened. Anything
 * else (http, credentials in the URL, query, fragment, `.`/`..` segments,
 * a `%` in a path value, a protocol-relative path, or the Calyx origin itself) is ignored and the
 * production default is kept.
 */
export function resolveAtlasPublicReadBase(raw: string | undefined, calyxBase: string): string {
  const fallback = `${calyxBase.replace(/\/$/, '')}/atlas/public`;
  const value = (raw ?? '').trim();
  if (!value) return fallback;
  if (value.startsWith('/')) {
    // `%` is rejected outright: a percent-encoded dot segment (`%2e%2e`) would be normalised by the browser.
    if (value.startsWith('//') || value.includes('\\') || value.includes('%') || /[?#]/.test(value) || /(^|\/)\.\.?(\/|$)/.test(value)) {
      return fallback;
    }
    const path = value.replace(/\/+$/, '');
    return path || fallback;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return fallback;
    // The Calyx origin itself is never an override target: the owner transport
    // would attach the owner bearer to it.
    if (url.origin === new URL(calyxBase).origin) return fallback;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return fallback;
  }
}

/** True only when a review build points the public Atlas reads away from the default. */
export const ATLAS_PUBLIC_READ_OVERRIDDEN = ATLAS_PUBLIC_READ_BASE_URL !== ATLAS_PUBLIC_READ_DEFAULT;

/**
 * Request options for the three public Atlas reads. Production default: no
 * change (undefined credentials, the existing transport decides). When a review
 * override is active the reads are public and anonymous: no cookies
 * (credentials 'omit'), and the owner transport never adds a bearer because the
 * URL is not the Calyx origin.
 */
export function atlasPublicReadInit(init: RequestInit = {}): RequestInit {
  if (!ATLAS_PUBLIC_READ_OVERRIDDEN) return init;
  return { ...init, credentials: 'omit' };
}

/**
 * The public API serves occurrences at `/api/atlas/occurrences`; the bare
 * `/atlas/occurrences` path 404s in production (#931). The health probe is
 * derived from the data URL so the two can never point at different routes.
 */
export const ATLAS_OCCURRENCES_URL = `${BACKEND_BASE_URL}/api/atlas/occurrences`;
export const ATLAS_OCCURRENCES_PROBE_URL = `${ATLAS_OCCURRENCES_URL}?limit=1`;
