import { describe, it, expect } from "vitest";
import {
  constantTimeEqual,
  isEnforcementEnabled,
  isProbeConfigValid,
  parseEdgeAccessStatus,
  shouldBlockSite,
  buildBlockedSiteHtml,
} from "../src/lib/edgeGate";

describe("NetBounce Edge Gate", () => {
  describe("constantTimeEqual", () => {
    it("matches equal secrets", () => {
      expect(constantTimeEqual("abc123", "abc123")).toBe(true);
      expect(constantTimeEqual("", "")).toBe(true);
    });

    it("rejects different secrets regardless of length or position", () => {
      expect(constantTimeEqual("abc123", "abc124")).toBe(false);
      expect(constantTimeEqual("abc", "abcd")).toBe(false);
      expect(constantTimeEqual("abcd", "abc")).toBe(false);
      expect(constantTimeEqual("", "x")).toBe(false);
    });
  });

  describe("isEnforcementEnabled", () => {
    it("is OFF by default (missing or non-true value)", () => {
      expect(isEnforcementEnabled({})).toBe(false);
      expect(isEnforcementEnabled({ NETBOUNCE_GATEWAY_ENFORCE: "false" })).toBe(false);
      expect(isEnforcementEnabled({ NETBOUNCE_GATEWAY_ENFORCE: "TRUE" })).toBe(false);
      expect(isEnforcementEnabled({ NETBOUNCE_GATEWAY_ENFORCE: "true" })).toBe(true);
    });
  });

  describe("isProbeConfigValid", () => {
    const baseEnv = {
      NETBOUNCE_GATEWAY_SECRET: "s3cret",
      NETBOUNCE_CONTROL_SUPABASE_URL: "https://control.supabase.co",
      NETBOUNCE_CONTROL_SUPABASE_ANON_KEY: "anon-key",
    };

    it("accepts a matching secret when Supabase config exists", () => {
      expect(isProbeConfigValid(baseEnv, "s3cret")).toBe(true);
    });

    it("rejects missing, mismatched, or unconfigured probes", () => {
      expect(isProbeConfigValid(baseEnv, undefined)).toBe(false);
      expect(isProbeConfigValid(baseEnv, "wrong")).toBe(false);
      expect(isProbeConfigValid({ ...baseEnv, NETBOUNCE_GATEWAY_SECRET: "" }, "s3cret")).toBe(false);
      expect(
        isProbeConfigValid({ ...baseEnv, NETBOUNCE_CONTROL_SUPABASE_URL: undefined }, "s3cret"),
      ).toBe(false);
      expect(
        isProbeConfigValid({ ...baseEnv, NETBOUNCE_CONTROL_SUPABASE_ANON_KEY: undefined }, "s3cret"),
      ).toBe(false);
    });
  });

  describe("parseEdgeAccessStatus", () => {
    it("extracts the first row", () => {
      const row = parseEdgeAccessStatus([
        { registration_status: "ACTIVE", access_status: "OFF" },
      ]);
      expect(row).toEqual({ registration_status: "ACTIVE", access_status: "OFF" });
    });

    it("returns null for malformed payloads", () => {
      expect(parseEdgeAccessStatus(null)).toBeNull();
      expect(parseEdgeAccessStatus({})).toBeNull();
      expect(parseEdgeAccessStatus([])).toBeNull();
      expect(parseEdgeAccessStatus([null])).toBeNull();
      expect(parseEdgeAccessStatus(["nope"])).toBeNull();
    });
  });

  describe("shouldBlockSite", () => {
    it("blocks only when ACTIVE and OFF", () => {
      expect(shouldBlockSite({ registration_status: "ACTIVE", access_status: "OFF" })).toBe(true);
    });

    it("passes traffic in every other state", () => {
      expect(shouldBlockSite({ registration_status: "ACTIVE", access_status: "ON" })).toBe(false);
      expect(shouldBlockSite({ registration_status: "PENDING", access_status: "OFF" })).toBe(false);
      expect(shouldBlockSite({ registration_status: null, access_status: null })).toBe(false);
      expect(shouldBlockSite({})).toBe(false);
      expect(shouldBlockSite(null)).toBe(false);
    });
  });

  describe("buildBlockedSiteHtml", () => {
    const html = buildBlockedSiteHtml("bgc.example.com");

    it("renders the Chrome-style refused-to-connect page", () => {
      expect(html).toContain("<title>bgc.example.com</title>");
      expect(html).toContain("This site can&rsquo;t be reached");
      expect(html).toContain("<strong>&lt;bgc.example.com&gt;</strong> refused to connect.");
      expect(html).toContain("Checking the connection");
      expect(html).toContain("Checking the proxy and the firewall");
      expect(html).toContain("ERR_CONNECTION_REFUSED");
      expect(html).toContain(">Details</button>");
      expect(html).toContain(">Reload</button>");
    });

    it("contains zero NetBounce branding", () => {
      expect(html.toLowerCase()).not.toContain("netbounce");
      expect(html.toLowerCase()).not.toContain("gateway");
      expect(html.toLowerCase()).not.toContain("nb-");
      expect(html).not.toContain("503");
    });

    it("escapes hostile hostnames", () => {
      const blocked = buildBlockedSiteHtml('<script>alert("x")</script>');
      expect(blocked).not.toContain("<script>");
      expect(blocked).toContain("&lt;script&gt;");
    });
  });
});
