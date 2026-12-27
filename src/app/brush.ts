// A single face covers both the pieces and the river. Keep its URL in the
// preload link so the browser can start downloading it before React boots.
export function brushFont() {
  return document.fonts && Array.from(document.fonts).find(face => face.family === 'Brush');
}

export function registerBrush() {
  const preload = document.querySelector<HTMLLinkElement>('#brush-font');
  if (!preload || !document.fonts || typeof FontFace === 'undefined') return;

  const previous = brushFont();
  if (previous?.status === 'loaded') return previous;
  const url = new URL(preload.href);
  if (previous) {
    // A failed face cannot be loaded a second time. Replace it on retry,
    // so a late response cannot override the new font or block fonts.ready.
    document.fonts.delete(previous);
    url.searchParams.set('retry', String(Date.now()));
  }
  const face = new FontFace('Brush', `url("${url}") format("woff")`, {
    unicodeRange: 'U+4E00-9FFF', display: 'swap',
  });
  document.fonts.add(face);
  return face;
}
