export function isPanelInView(
  rect: { top: number; bottom: number },
  viewportHeight: number,
  margin = 12,
): boolean {
  return rect.top >= margin && rect.bottom <= viewportHeight - margin;
}

export function revealLeaderboardPanel(panel: HTMLElement | null): boolean {
  if (!panel) return false;

  const rect = panel.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  if (!isPanelInView(rect, viewportHeight)) {
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  panel.classList.add("is-revealed");
  if (!panel.hasAttribute("tabindex")) panel.tabIndex = -1;
  panel.focus({ preventScroll: true });

  window.setTimeout(() => {
    panel.classList.remove("is-revealed");
  }, 1600);

  return true;
}
