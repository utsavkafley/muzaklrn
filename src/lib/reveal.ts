/**
 * Bring an element into view when most of it is off screen. Pressing play
 * shouldn't leave you staring at the settings you just changed — the neck,
 * or the tab, is what you need in front of you once the click starts.
 */
export function reveal(el: HTMLElement | null) {
  if (!el || typeof window === "undefined") return;
  const r = el.getBoundingClientRect();
  const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
  const tall = r.height > window.innerHeight * 0.7;
  // Something taller than the screen is read from its top, so its top has to show.
  if (seen >= Math.min(r.height, window.innerHeight) * 0.7 && !(tall && r.top < 0)) return;
  el.scrollIntoView({ behavior: "smooth", block: tall ? "start" : "center" });
}
