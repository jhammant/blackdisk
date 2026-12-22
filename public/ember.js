// Brightness (0 to 1) to the page's colour scale: black, through ember orange, to white.
export function ember(v) {
  const t = Math.min(1, Math.max(0, v));
  return [255 * Math.min(1, t * 2.2), 255 * Math.min(1, Math.max(0, t * 2.2 - 0.6)) * 0.82, 255 * Math.max(0, t * 3 - 2)];
}
