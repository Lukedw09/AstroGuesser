export function installMobileGuards(): void {
  if (typeof document === "undefined") return;

  const preventGesture = (event: Event) => {
    event.preventDefault();
  };

  document.addEventListener("gesturestart", preventGesture);
  document.addEventListener("gesturechange", preventGesture);
  document.addEventListener("gestureend", preventGesture);
}
