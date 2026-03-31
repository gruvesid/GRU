/**
 * Centralised environment / URL configuration.
 *
 * All runtime URLs are derived from two environment variables:
 *   NEXT_PUBLIC_API_URL  – the API gateway  (e.g. https://gruveon-api.azurewebsites.net)
 *   NEXT_PUBLIC_APP_URL  – this web app     (e.g. https://gruveon-web.azurewebsites.net)
 *
 * In local dev both default to localhost so nothing extra is required.
 * On Azure (or any other host) set both in the App Service "Application settings".
 *
 * Browser strategy:
 *   • localhost  → call the API directly (no proxy; avoids Next.js proxy timeout on long requests)
 *   • production → use the relative /api-backend proxy path (CORS-free; Next.js rewrites route it)
 */

const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';
const rawAppUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';

const isLocalhost = rawApiUrl.includes('localhost') || rawApiUrl.includes('127.0.0.1');

/**
 * Base URL used for all authenticated API calls (v1/*, api/auth/*, etc.).
 *
 * • In the browser on localhost: the full API origin (e.g. http://localhost:4001)
 *   so we bypass the Next.js proxy and avoid its 30-second timeout.
 * • In the browser on production: '/api-backend' — the Next.js rewrite proxy path.
 *   The web server proxies requests transparently, avoiding cross-origin issues.
 * • Server-side (SSR / middleware): always the full NEXT_PUBLIC_API_URL.
 */
export const API_BASE_URL: string =
  typeof window === 'undefined'
    ? rawApiUrl                          // SSR: direct
    : isLocalhost
      ? rawApiUrl                        // browser dev: direct
      : '/api-backend';                  // browser prod: proxy

/**
 * Full API origin — always the actual URL, never a relative path.
 * Use this when you need an absolute URL (e.g. server-side fetch, embed script data-api-url).
 */
export const API_ORIGIN: string = rawApiUrl;

/**
 * This web application's public URL.
 * Used for embed scripts, redirect URIs, OG tags, etc.
 * Falls back to window.location.origin in the browser if the env var is not set.
 */
export const APP_URL: string =
  typeof window !== 'undefined'
    ? (process.env.NEXT_PUBLIC_APP_URL || window.location.origin)
    : rawAppUrl;
