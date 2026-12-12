export function parsePositiveIntId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

export function readTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
