import "server-only";

import { createHash } from "node:crypto";

import { loadConfig } from "@/core/config";
import { resolveClientIp } from "@/core/http/client-ip";

import { normalizeEmail } from "./policy";

/** Stable, non-reversible subject for per-account auth throttling. */
export function emailRateLimitKey(email: string): string {
  const normalized = normalizeEmail(email);
  const digest = createHash("sha256").update(normalized, "utf8").digest("hex");
  return `email:${digest.slice(0, 32)}`;
}

/**
 * Client IP for auth rate limits. Uses trusted-proxy hop counting so leftmost
 * spoofed X-Forwarded-For values are ignored.
 */
export function clientIpRateLimitKey(request: Request): string {
  const { trustedProxyHops } = loadConfig();
  const ip = resolveClientIp(request.headers, trustedProxyHops);
  return ip ? `ip:${ip}` : "ip:unidentified";
}
