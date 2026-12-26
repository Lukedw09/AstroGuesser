import { useEffect, useState } from "react";
import { setHideHowToPlay } from "../engine/howto";

type Props = {
  open: boolean;
  onClose: () => void;
};

export function HowToPlay({ open, onClose }: Props) {
  const [dontShow, setDontShow] = useState(false);

  const dismiss = () => {
    if (dontShow) setHideHowToPlay(true);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dontShow, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" data-testid="how-to-play" onClick={dismiss}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-play-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="how-to-play-title">How to play</h2>
          <button type="button" className="icon-btn" onClick={dismiss} aria-label="Close" data-testid="how-to-play-close">
            ×
          </button>
        </div>
        <ol className="how-to-steps">
          <li>Inspect the orbital crop.</li>
          <li>Drop a pin on the unlabeled map.</li>
          <li>Earn up to 5,000 pts per round from km error.</li>
          <li>Play Classic, Daily, or Live Multiplayer.</li>
        </ol>
        <label className="check-row">
          <input
            type="checkbox"
            checked={dontShow}
            onChange={(event) => setDontShow(event.target.checked)}
            data-testid="how-to-play-hide"
          />
          Don't show this again
        </label>
        <button type="button" className="primary" onClick={dismiss} data-testid="how-to-play-got-it">
          Got it
        </button>
      </div>
    </div>
  );
}
