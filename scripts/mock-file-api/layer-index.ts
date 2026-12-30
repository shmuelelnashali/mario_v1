import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";

const NEWLINE = 0x0a;

/**
 * Byte offsets of every record line in an NDJSON file, so a page is one
 * ranged read instead of loading the whole layer into memory.
 */
type Offsets = Float64Array<ArrayBufferLike>;

export type LayerIndex = {
  path: string;
  count: number;
  /** `starts[i]` is where line i begins; `starts[count]` is the end. */
  starts: Offsets;
};

function grow(buffer: Offsets, needed: number): Offsets {
  if (needed <= buffer.length) {
    return buffer;
  }
  const next = new Float64Array(Math.max(needed, buffer.length * 2));
  next.set(buffer);
  return next;
}

export async function buildLayerIndex(path: string): Promise<LayerIndex> {
  let starts: Offsets = new Float64Array(1024);
  let count = 0;
  let position = 0;
  let lineStart = 0;
  let lineHasContent = false;

  for await (const chunk of createReadStream(path)) {
    const buffer = chunk as Buffer;
    for (let index = 0; index < buffer.length; index += 1) {
      if (buffer[index] !== NEWLINE) {
        lineHasContent = true;
        continue;
      }
      if (lineHasContent) {
        starts = grow(starts, count + 2);
        starts[count] = lineStart;
        count += 1;
      }
      lineStart = position + index + 1;
      lineHasContent = false;
    }
    position += buffer.length;
  }
  if (lineHasContent) {
    starts = grow(starts, count + 2);
    starts[count] = lineStart;
    count += 1;
  }
  starts = grow(starts, count + 1);
  starts[count] = position;
  return { path, count, starts: starts.subarray(0, count + 1) };
}

/** Raw JSON text of records `[offset, offset + limit)`; empty past the end. */
export async function readLayerLines(
  index: LayerIndex,
  offset: number,
  limit: number,
): Promise<string[]> {
  const first = Math.min(offset, index.count);
  const last = Math.min(offset + limit, index.count);
  if (last <= first) {
    return [];
  }
  const from = index.starts[first] ?? 0;
  const to = index.starts[last] ?? from;
  const handle = await open(index.path, "r");
  try {
    const buffer = Buffer.alloc(to - from);
    await handle.read(buffer, 0, buffer.length, from);
    return buffer
      .toString("utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } finally {
    await handle.close();
  }
}
