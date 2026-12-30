export async function runInBatches<T>(
  items: readonly T[],
  batchSize: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  const size = Math.max(1, batchSize);
  for (let index = 0; index < items.length; index += size) {
    const batch = items.slice(index, index + size);
    await Promise.all(batch.map((item) => worker(item)));
  }
}
