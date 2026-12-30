import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

import type { MockCredentials } from "./types";

function headerValue(
  headers: IncomingHttpHeaders,
  name: string,
): string | null {
  const value = headers[name];
  const single = Array.isArray(value) ? value[0] : value;
  return single && single.length > 0 ? single : null;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Equal-length digests keep the comparison constant-time for any input. */
function safeEqual(actual: string, expected: string): boolean {
  return timingSafeEqual(digest(actual), digest(expected));
}

export function isAuthorized(
  headers: IncomingHttpHeaders,
  credentials: MockCredentials,
): boolean {
  const username = headerValue(headers, "username");
  const authorization = headerValue(headers, "authorization");
  if (!username || !authorization) {
    return false;
  }
  const isUserMatch = safeEqual(username, credentials.username);
  const isSecretMatch = safeEqual(authorization, credentials.authorization);
  return isUserMatch && isSecretMatch;
}

export function loadMockCredentials(
  env: NodeJS.ProcessEnv,
): MockCredentials | null {
  const username = env.MOCK_FILE_API_USERNAME?.trim();
  const authorization = env.MOCK_FILE_API_AUTHORIZATION?.trim();
  if (!username || !authorization) {
    return null;
  }
  return { username, authorization };
}
