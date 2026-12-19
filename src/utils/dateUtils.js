/**
 * Parse a date string into a local Date without UTC midnight timezone shift.
 * Supports `YYYY-MM-DD`, ISO timestamps with `T`, and `Date` instances.
 */
export function parseLocalDate(dateString) {
  if (!dateString) return new Date();
  if (dateString instanceof Date) return new Date(dateString.getTime());
  if (typeof dateString === "string" && dateString.includes("T")) {
    return new Date(dateString);
  }
  return new Date(`${dateString}T00:00:00`);
}

/**
 * Format a Date into a canonical local `YYYY-MM-DD` string.
 */
export function formatLocalISODate(date = new Date()) {
  const d = date instanceof Date ? date : parseLocalDate(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
