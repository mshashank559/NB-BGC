/**
 * NetBounce Edge Gate — pure, dependency-free logic shared by the Next.js
 * Edge Middleware. Kept free of `next/server` imports so it is unit-testable
 * with plain vitest.
 *
 * Enforcement is always gated behind NETBOUNCE_GATEWAY_ENFORCE === "true".
 * When the gate is OFF every request passes through untouched, so live
 * production traffic is never affected until the flag is explicitly enabled.
 */

export const GATE_PROBE_HEADER = "x-edge-gate-probe";
export const GATE_SECRET_HEADER = "x-netbounce-gateway-secret";
export const GATE_STATUS_HEADER = "x-edge-gate-status";

export interface EdgeAccessStatusRow {
  registration_status?: string | null;
  access_status?: string | null;
  [key: string]: unknown;
}

/**
 * Constant-time string comparison (timing-safe equality without any
 * external dependency, safe in the Edge runtime).
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

/**
 * The gate only ever blocks traffic when explicitly enabled.
 */
export function isEnforcementEnabled(env: Record<string, string | undefined>): boolean {
  return env.NETBOUNCE_GATEWAY_ENFORCE === "true";
}

/**
 * Probe prerequisites: a shared secret must exist on both sides and the
 * Control Center Supabase connection must be configured.
 */
export function isProbeConfigValid(
  env: Record<string, string | undefined>,
  providedSecret: string | undefined,
): boolean {
  const expected = env.NETBOUNCE_GATEWAY_SECRET;
  if (!expected || !providedSecret) return false;
  if (!env.NETBOUNCE_CONTROL_SUPABASE_URL || !env.NETBOUNCE_CONTROL_SUPABASE_ANON_KEY) {
    return false;
  }
  return constantTimeEqual(providedSecret, expected);
}

/**
 * Extract the first row's statuses from the get_edge_access_status RPC
 * response. Returns null for any malformed payload.
 */
export function parseEdgeAccessStatus(payload: unknown): EdgeAccessStatusRow | null {
  if (!Array.isArray(payload) || payload.length === 0) return null;
  const row = payload[0];
  if (typeof row !== "object" || row === null) return null;
  return row as EdgeAccessStatusRow;
}

/**
 * The site is turned OFF only when the app is registered as ACTIVE in the
 * Control Center AND its access toggle is OFF. Anything else (including
 * unknown statuses and errors) passes traffic through — fail-open by design.
 */
export function shouldBlockSite(row: EdgeAccessStatusRow | null): boolean {
  if (!row) return false;
  return row.registration_status === "ACTIVE" && row.access_status === "OFF";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Neutral Chrome-style "This site can't be reached" page. Contains no
 * NetBounce branding of any kind — the visitor sees what a browser shows
 * when a server refuses the connection.
 */
export function buildBlockedSiteHtml(hostname: string): string {
  const host = escapeHtml(hostname);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${host}</title>
<style>
  html { -webkit-text-size-adjust: 100%; font-size: 125%; }
  body {
    background: #fff;
    color: #202124;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
    font-size: 75%;
    margin: 0;
    padding: 0;
  }
  .error-page { padding: 4vh 8vw; }
  .error-title { font-size: 1.6em; font-weight: 400; margin: 0 0 0.4em; }
  .error-subtitle { color: #5f6368; font-size: 1.1em; margin: 0 0 1.6em; }
  .error-code { color: #9aa0a6; font-size: 0.85em; font-family: monospace; margin-top: 1.6em; }
  ul { margin: 0; padding-left: 1.4em; }
  li { margin: 0.3em 0; }
  .buttons { margin-top: 2.2em; }
  .btn {
    background: #f1f3f4;
    border: 1px solid #dadce0;
    border-radius: 4px;
    color: #3c4043;
    cursor: pointer;
    font-size: 1em;
    padding: 0.6em 1.4em;
    margin-right: 0.8em;
  }
  .btn:hover { background: #e8eaed; }
</style>
</head>
<body>
<div class="error-page">
  <h1 class="error-title">This site can&rsquo;t be reached</h1>
  <p class="error-subtitle"><strong>&lt;${host}&gt;</strong> refused to connect.</p>
  <p>Try:</p>
  <ul>
    <li>Checking the connection</li>
    <li>Checking the proxy and the firewall</li>
  </ul>
  <p class="error-code">ERR_CONNECTION_REFUSED</p>
  <div class="buttons">
    <button class="btn" onclick="window.history.back()">Details</button>
    <button class="btn" onclick="window.location.reload()">Reload</button>
  </div>
</div>
</body>
</html>`;
}
