import "server-only";

import { Readable } from "node:stream";

import Busboy from "busboy";

import { ValidationError } from "../errors";

/** Room for multipart boundaries and part headers above the file byte cap. */
const MULTIPART_FRAMING_BYTES = 64 * 1024;

const FILE_FIELD = "file";

export type MultipartFilePart = {
  fileName: string;
  stream: Readable;
};

async function* readWebBody(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<Buffer> {
  const reader = body.getReader();
  try {
    let isReading = true;
    while (isReading) {
      const next = await reader.read();
      if (next.done) {
        isReading = false;
        continue;
      }
      yield Buffer.from(next.value);
    }
  } finally {
    reader.releaseLock();
  }
}

function assertContentLength(request: Request, maxBytes: number): void {
  const header = request.headers.get("content-length");
  if (header === null || header.trim() === "") {
    return;
  }
  const length = Number(header);
  if (!Number.isFinite(length)) {
    return;
  }
  if (length > maxBytes + MULTIPART_FRAMING_BYTES) {
    throw new ValidationError("Upload exceeds size limit");
  }
}

/**
 * Read the single `file` part from a multipart body without buffering it.
 * The caller must consume or destroy `stream`.
 */
export function readMultipartFile(
  request: Request,
  options: { maxBytes: number },
): Promise<MultipartFilePart> {
  try {
    assertContentLength(request, options.maxBytes);
  } catch (error) {
    return Promise.reject(
      error instanceof Error
        ? error
        : new ValidationError("Upload exceeds size limit"),
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return Promise.reject(
      new ValidationError("Multipart field 'file' is required"),
    );
  }
  const body = request.body;
  if (!body) {
    return Promise.reject(
      new ValidationError("Multipart field 'file' is required"),
    );
  }

  return new Promise((resolve, reject) => {
    const parser = Busboy({
      headers: { "content-type": contentType },
      limits: { files: 1 },
    });
    let isSettled = false;

    const fail = (error: unknown): void => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      reject(
        error instanceof ValidationError
          ? error
          : new ValidationError("Multipart field 'file' is required"),
      );
    };

    parser.on("file", (name, stream, info) => {
      if (isSettled || name !== FILE_FIELD) {
        stream.resume();
        return;
      }
      isSettled = true;
      // Hold the part until the caller pipes it, so the body is not buffered.
      stream.pause();
      resolve({
        fileName: info.filename ?? "",
        stream,
      });
    });
    parser.on("error", fail);
    parser.on("close", () => {
      if (!isSettled) {
        fail(new ValidationError("Multipart field 'file' is required"));
      }
    });

    const source = Readable.from(readWebBody(body));
    source.on("error", fail);
    source.pipe(parser);
  });
}
