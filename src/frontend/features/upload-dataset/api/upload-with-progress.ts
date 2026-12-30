import type { UploadByteProgress } from "../lib/upload-progress";

export type UploadProgressHandler = (progress: UploadByteProgress) => void;

const SKIP_REQUEST_HEADERS = new Set([
  "connection",
  "content-length",
  "cookie",
  "host",
]);

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function responseFromXhr(xhr: XMLHttpRequest): Response {
  const headers = new Headers();
  const raw = xhr.getAllResponseHeaders().trim();
  if (raw) {
    for (const line of raw.split(/[\r\n]+/)) {
      const separator = line.indexOf(":");
      if (separator <= 0) {
        continue;
      }
      headers.append(
        line.slice(0, separator).trim(),
        line.slice(separator + 1).trim(),
      );
    }
  }
  return new Response(xhr.responseText, {
    status: xhr.status,
    statusText: xhr.statusText,
    headers,
  });
}

function applyRequestHeaders(xhr: XMLHttpRequest, headers: Headers): void {
  headers.forEach((value, key) => {
    if (!value || SKIP_REQUEST_HEADERS.has(key.toLowerCase())) {
      return;
    }
    try {
      xhr.setRequestHeader(key, value);
    } catch {}
  });
}

export function createUploadProgressFetch(
  onProgress: UploadProgressHandler,
): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    if (request.signal.aborted) {
      throw abortError();
    }
    const body = await request.blob();
    return await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let isSettled = false;
      const finish = (action: () => void) => {
        if (isSettled) {
          return;
        }
        isSettled = true;
        action();
      };

      xhr.open(request.method, request.url);
      xhr.withCredentials = true;
      applyRequestHeaders(xhr, request.headers);
      xhr.upload.onprogress = (event) => {
        const total = event.lengthComputable ? event.total : body.size;
        onProgress({ loaded: event.loaded, total });
      };
      xhr.onload = () => {
        finish(() => {
          resolve(responseFromXhr(xhr));
        });
      };
      xhr.onerror = () => {
        finish(() => {
          reject(new TypeError("Network request failed"));
        });
      };
      xhr.onabort = () => {
        finish(() => {
          reject(abortError());
        });
      };
      request.signal.addEventListener("abort", () => {
        xhr.abort();
      });
      xhr.send(body);
    });
  };
}
