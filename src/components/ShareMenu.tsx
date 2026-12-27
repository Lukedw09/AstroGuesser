import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { downloadBlob, renderScoreCardBlob, type ScoreCardInput } from "../engine/scoreCard";
import { buildTweetIntentUrl, scoreCardFileName } from "../engine/share";

type Props = {
  shareText: string;
  scoreCard: ScoreCardInput;
};

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function ShareMenu({ shareText, scoreCard }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const tweetUrl = buildTweetIntentUrl(shareText);
  const fileName = scoreCardFileName({
    bodyName: scoreCard.bodyName,
    mode: scoreCard.mode,
    dateStamp: scoreCard.dateStamp,
    difficulty: scoreCard.difficulty,
  });

  useEffect(() => {
    setNativeAvailable(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !menuRef.current) return;
    const menu = menuRef.current;
    menu.style.left = "0px";
    menu.style.right = "auto";
    menu.classList.remove("below");
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth - 12) {
      menu.style.left = "auto";
      menu.style.right = "0px";
    }
    if (rect.top < 12) menu.classList.add("below");
    const next = menu.getBoundingClientRect();
    if (next.left < 12) {
      menu.style.left = "0px";
      menu.style.right = "auto";
    }
  }, [open, nativeAvailable, shareText]);

  const copyText = async () => {
    const copiedOk = await writeClipboard(shareText);
    setCopied(copiedOk);
    if (copiedOk) window.setTimeout(() => setCopied(false), 1600);
  };

  const saveCard = async () => {
    setBusy(true);
    try {
      const blob = await renderScoreCardBlob(scoreCard);
      downloadBlob(blob, fileName);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1600);
    } finally {
      setBusy(false);
    }
  };

  const nativeShare = async () => {
    if (!navigator.share) return;
    setBusy(true);
    try {
      const blob = await renderScoreCardBlob(scoreCard);
      const file = new File([blob], fileName, { type: "image/png" });
      const payload: ShareData = { title: "AstroGuesser", text: shareText, url: "https://astroguesser.lukedw09.com" };
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ ...payload, files: [file] });
      } else {
        await navigator.share(payload);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="share-wrap" ref={wrapRef}>
      <button
        type="button"
        className="ghost"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        data-testid="share-result"
      >
        Share
      </button>
      {open && (
        <div className="share-menu" role="menu" ref={menuRef} data-testid="share-menu">
          <a
            role="menuitem"
            className="share-item"
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="share-x"
          >
            Post on X
          </a>
          <button
            type="button"
            role="menuitem"
            className="share-item"
            onClick={() => void saveCard()}
            disabled={busy}
            data-testid="share-save-card"
          >
            {saved ? "Saved PNG" : "Save score card"}
          </button>
          {nativeAvailable && (
            <button
              type="button"
              role="menuitem"
              className="share-item"
              onClick={() => void nativeShare()}
              disabled={busy}
              data-testid="share-native"
            >
              Share…
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="share-item"
            onClick={() => void copyText()}
            data-testid="share-copy"
          >
            {copied ? "Copied" : "Copy text"}
          </button>
        </div>
      )}
    </div>
  );
}
