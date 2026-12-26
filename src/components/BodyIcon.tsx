import type { BodyId } from "../bodies/types";

type Props = {
  bodyId: BodyId;
};

export function BodyIcon({ bodyId }: Props) {
  if (bodyId === "mars") {
    return (
      <svg className="body-icon" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7.1" fill="#e8895c" opacity="0.28" />
        <circle cx="9" cy="9" r="5.15" fill="#e07a45" />
        <circle cx="7.1" cy="7.4" r="1.15" fill="#f0b08a" opacity="0.55" />
      </svg>
    );
  }

  return (
    <svg className="body-icon" viewBox="0 0 18 18" aria-hidden="true">
      <mask id="moon-crescent">
        <rect width="18" height="18" fill="#fff" />
        <circle cx="11.15" cy="9" r="5.05" fill="#000" />
      </mask>
      <circle cx="8.4" cy="9" r="6.15" fill="#cfc6b4" mask="url(#moon-crescent)" />
    </svg>
  );
}
