// Build a public URL from the event, never from the current room or its invite parameters.
export function redactTelemetryUrl<T extends { url: string }>(event: T): T | null {
  let url: URL;
  try {
    url = new URL(event.url, location.origin);
  } catch {
    return null;
  }
  if (url.origin !== location.origin) return null;
  if (url.pathname === '/') return { ...event, url: url.origin + '/' };
  if (url.pathname.startsWith('/room/')) return { ...event, url: url.origin + '/room/[id]' };
  return null;
}
