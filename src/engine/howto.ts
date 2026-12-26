const HIDE_KEY = "astroguesser.v1.hideHowToPlay";

export function shouldShowHowToPlay(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) !== "1";
  } catch {
    return true;
  }
}

export function setHideHowToPlay(hide: boolean): void {
  try {
    if (hide) localStorage.setItem(HIDE_KEY, "1");
    else localStorage.removeItem(HIDE_KEY);
  } catch {
    // Ignore quota / private-mode failures; the modal can still be dismissed for this load.
  }
}
