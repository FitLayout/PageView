/**
 * Authentication using an OpenID Connect provider (Keycloak).
 *
 * The configuration is read at runtime from auth-config.json placed next to index.html:
 *   { "auth": { "url": "/idp", "realm": "fitlayout", "clientId": "fitlayout-web" } }
 * The url may be relative to the current origin. When the file is missing, "auth" is null,
 * or the provider is not reachable, authentication is disabled and the application
 * works with the anonymous (guest) user only.
 *
 * For development, the authentication may be switched off completely (without contacting
 * the provider) by setting the VITE_AUTH_DISABLED=true environment variable
 * (e.g. `npm run dev:noauth` or in .env.development.local).
 */
import Keycloak from 'keycloak-js';

const CONFIG_URL = import.meta.env.BASE_URL + 'auth-config.json';
const APP_URL = window.location.origin + import.meta.env.BASE_URL;
const RETURN_HASH_KEY = 'auth.returnHash';
const LAST_LOGIN_KEY = 'auth.lastLoginRedirect';
const LOGIN_LOOP_GUARD_MS = 30000; // do not redirect to login again within this period
const REFRESH_INTERVAL_MS = 30000; // how often to check the token validity
const MIN_VALIDITY_S = 70; // refresh the token when it expires in less than this
const PROBE_TIMEOUT_MS = 3000; // max time to wait for the provider availability check
const INIT_TIMEOUT_MS = 10000; // max time to wait for the provider initialization

interface AuthConfig {
    url: string;
    realm: string;
    clientId: string;
}

let keycloak: Keycloak | null = null;
let config: AuthConfig | null = null;

async function loadConfig(): Promise<AuthConfig | null> {
    try {
        const response = await fetch(CONFIG_URL, { cache: 'no-store' });
        if (!response.ok) {
            return null;
        }
        const data = await response.json();
        if (!data || !data.auth || !data.auth.url || !data.auth.realm || !data.auth.clientId) {
            return null;
        }
        return {
            ...data.auth,
            url: new URL(data.auth.url, window.location.origin).href.replace(/\/+$/, '')
        };
    } catch (e) {
        return null;
    }
}

/**
 * Quickly checks whether the provider responds so that we do not wait for long timeouts
 * when it is not running.
 */
async function isProviderReachable(cfg: AuthConfig): Promise<boolean> {
    const url = cfg.url + '/realms/' + encodeURIComponent(cfg.realm) + '/.well-known/openid-configuration';
    try {
        const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
        return response.ok;
    } catch (e) {
        return false;
    }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timeout after ' + ms + ' ms')), ms);
        promise.then(
            (value) => { clearTimeout(timer); resolve(value); },
            (error) => { clearTimeout(timer); reject(error); }
        );
    });
}

/**
 * Initializes the authentication. Must be called (and awaited) before the application is mounted.
 * Never throws; on failure the authentication is disabled.
 * @returns the application route (e.g. '/r/repo1') that was active before a login redirect
 * and should be restored, or null
 */
export async function initAuth(): Promise<string | null> {
    if (import.meta.env.VITE_AUTH_DISABLED === 'true') {
        console.info('Authentication is disabled by VITE_AUTH_DISABLED, running in anonymous mode');
        return null;
    }
    config = await loadConfig();
    if (!config) {
        console.info('Authentication is not configured, running in anonymous mode');
        return null;
    }
    if (!await isProviderReachable(config)) {
        console.error('Authentication provider is not reachable, running in anonymous mode');
        config = null;
        return null;
    }
    try {
        keycloak = new Keycloak({ url: config.url, realm: config.realm, clientId: config.clientId });
        // keycloak-js has no timeout for the silent SSO check; avoid waiting forever
        await withTimeout(keycloak.init({
            onLoad: 'check-sso',
            silentCheckSsoRedirectUri: APP_URL + 'silent-check-sso.html',
            responseMode: 'query', // the application uses the URL fragment for routing
            pkceMethod: 'S256',
            checkLoginIframe: false,
            redirectUri: APP_URL
        }), INIT_TIMEOUT_MS);
    } catch (e) {
        console.error('Authentication provider initialization failed, running in anonymous mode', e);
        keycloak = null;
        config = null;
        return null;
    }
    // the application route used before the login redirect (the redirect URI has no fragment)
    const returnHash = sessionStorage.getItem(RETURN_HASH_KEY);
    sessionStorage.removeItem(RETURN_HASH_KEY);
    const returnRoute = (returnHash && returnHash.startsWith('#/')) ? returnHash.substring(1) : null;
    // keep the access token valid so that it can be used synchronously
    keycloak.onTokenExpired = () => refreshToken();
    setInterval(() => refreshToken(), REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            refreshToken();
        }
    });
    return returnRoute;
}

/**
 * Tries to refresh the access token when it is about to expire.
 * @returns true when a valid token is available
 */
export async function refreshToken(): Promise<boolean> {
    if (!keycloak || !keycloak.authenticated) {
        return false;
    }
    try {
        await keycloak.updateToken(MIN_VALIDITY_S);
        return true;
    } catch (e) {
        // the SSO session has ended (expired or logged out elsewhere)
        keycloak.clearToken();
        return false;
    }
}

export function isAuthEnabled(): boolean {
    return keycloak !== null;
}

export function isAuthenticated(): boolean {
    return keycloak !== null && !!keycloak.authenticated && !!keycloak.token;
}

/**
 * Returns the current access token or null for anonymous access.
 */
export function getToken(): string | null {
    return (keycloak && isAuthenticated()) ? (keycloak.token ?? null) : null;
}

/**
 * Redirects to the login page. Returns false (without redirecting) when the authentication
 * is disabled or, for automatic redirects (userAction = false), when we already have a token
 * obtained by a very recent login and the server still rejects it. That indicates a server
 * configuration problem and prevents endless redirect loops (the SSO login itself is silent).
 */
export function login(userAction: boolean = false): boolean {
    if (!keycloak) {
        return false;
    }
    const last = parseInt(sessionStorage.getItem(LAST_LOGIN_KEY) || '0');
    if (!userAction && isAuthenticated() && Date.now() - last < LOGIN_LOOP_GUARD_MS) {
        console.error('The server rejected the credentials right after login; not redirecting again.');
        return false;
    }
    sessionStorage.setItem(LAST_LOGIN_KEY, String(Date.now()));
    sessionStorage.setItem(RETURN_HASH_KEY, window.location.hash || '');
    keycloak.login({ redirectUri: APP_URL });
    return true;
}

export function logout(): void {
    if (keycloak) {
        keycloak.logout({ redirectUri: APP_URL });
    }
}

/**
 * URL of the user account management page (profile, password, sessions).
 */
export function accountUrl(): string | null {
    return keycloak ? keycloak.createAccountUrl({ redirectUri: APP_URL }) : null;
}

/**
 * URL of the administration console of the realm (user management).
 */
export function adminConsoleUrl(): string | null {
    return config ? config.url + '/admin/' + encodeURIComponent(config.realm) + '/console/' : null;
}
