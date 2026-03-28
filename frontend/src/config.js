/**
 * In development, use the Vite proxy (/api, /ws) so the browser talks to the
 * same origin as the app. That avoids "Failed to fetch" from CORS or localhost
 * resolution issues.
 *
 * Set VITE_API_URL in .env to force a direct API URL (e.g. production).
 */
const directUrl = import.meta.env.VITE_API_URL;

export const API_BASE =
  import.meta.env.DEV && !directUrl
    ? "/api"
    : (directUrl || "http://127.0.0.1:8000").replace(/\/$/, "");

export function getWebSocketUrl() {
  if (import.meta.env.DEV && !directUrl) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws`;
  }
  const base = (directUrl || "http://127.0.0.1:8000").replace(/\/$/, "");
  return base.replace(/^http/, "ws") + "/ws";
}
