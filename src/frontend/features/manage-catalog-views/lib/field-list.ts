export function matchesFieldSearch(
  field: { key: string; label: string; physicalName: string },
  search: string,
): boolean {
  const needle = search.trim().toLowerCase();
  if (needle === "") {
    return true;
  }
  return [field.key, field.label, field.physicalName].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

export function moveKey(
  keys: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  const moved = keys[fromIndex];
  if (
    moved === undefined ||
    fromIndex === toIndex ||
    toIndex < 0 ||
    toIndex >= keys.length
  ) {
    return [...keys];
  }
  const next = [...keys];
  next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
