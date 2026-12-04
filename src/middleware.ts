import { NextResponse, type NextRequest } from "next/server";
import {
  GATE_PROBE_HEADER,
  GATE_SECRET_HEADER,
  GATE_STATUS_HEADER,
  buildBlockedSiteHtml,
  isEnforcementEnabled,
  isProbeConfigValid,
  parseEdgeAccessStatus,
  shouldBlockSite,
} from "@/lib/edgeGate";

export const config = {
  // No matcher: cover ALL routes ("/" and every subpath).
};

const RPC_TIMEOUT_MS = 3000;

/**
 * NetBounce Edge Gate (Vercel Direct Middleware mode).
 *
 * Gated OFF by default: unless NETBOUNCE_GATEWAY_ENFORCE === "true", every
 * request passes straight through and live traffic is untouched.
 *
 * With enforcement ON:
 *  - Control Center probes (x-edge-gate-probe: 1) authenticate via
 *    x-netbounce-gateway-secret (constant-time) and answer 204 ready.
 *  - Normal visitors are checked against the Control Center RPC
 *    get_edge_access_status; only ACTIVE + OFF returns the neutral
 *    Chrome-style 503 "refused to connect" page. Any RPC failure fails
 *    open so visitors are never blocked by a Control Center outage.
 */
export async function middleware(request: NextRequest): Promise<Response> {
  // Feature gate: pass everything through when enforcement is OFF.
  if (!isEnforcementEnabled(process.env)) {
    return NextResponse.next();
  }

  const hostname = new URL(request.url).hostname;

  // Authenticated Control Center probe.
  if (request.headers.get(GATE_PROBE_HEADER) === "1") {
    if (
      isProbeConfigValid(process.env, request.headers.get(GATE_SECRET_HEADER) ?? undefined)
    ) {
      return new Response(null, {
        status: 204,
        headers: {
          [GATE_STATUS_HEADER]: "ready",
          "cache-control": "no-store",
        },
      });
    }
    return new Response(null, { status: 403 });
  }

  // Normal visitor: check live ON/OFF status in the Control Center.
  const controlUrl = process.env.NETBOUNCE_CONTROL_SUPABASE_URL;
  const anonKey = process.env.NETBOUNCE_CONTROL_SUPABASE_ANON_KEY;
  if (!controlUrl || !anonKey) {
    // Not configured: fail open.
    return NextResponse.next();
  }

  try {
    const response = await fetch(
      `${controlUrl}/rest/v1/rpc/get_edge_access_status`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ target_hostname: hostname }),
        cache: "no-store",
        signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      return NextResponse.next();
    }

    const row = parseEdgeAccessStatus(await response.json());
    if (shouldBlockSite(row)) {
      return new Response(buildBlockedSiteHtml(hostname), {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control":
            "no-store, no-cache, must-revalidate, max-age=0",
        },
      });
    }
  } catch {
    // Timeout or network error: fail open, never block live traffic.
  }

  return NextResponse.next();
}
