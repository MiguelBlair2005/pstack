// The accept link is opened by the customer, so it must use the public base
// URL, not whatever host the owner happens to be viewing the dashboard on.
export function acceptBaseUrl(origin: string, configured?: string): string {
  const trimmed = configured?.trim();
  if (!trimmed) return origin;
  return trimmed.replace(/\/+$/, "");
}
