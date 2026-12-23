import { Check, Copy, Share } from "lucide-react";
import { useState } from "react";
import type { Game } from "@/types/db";

export function InviteLink({ game }: { game: Game }) {
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const url = `${window.location.origin}/game/${game.slug}`;
  // Desktops have a share menu too, but there people expect to copy.
  const canShare =
    !!navigator.share && window.matchMedia("(pointer: coarse)").matches;

  async function share() {
    try {
      await navigator.share({ title: "Cards Against Humanity", url });
    } catch {
      // Closing the share sheet lands here too, so there's nothing to report.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The clipboard is blocked on plain http, so show the link instead.
      setShowLink(true);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <p>
        Game code{" "}
        <strong className="ml-1 text-3xl font-black tracking-wider select-text">
          {game.join_code}
        </strong>
      </p>
      {canShare ? (
        <button type="button" className="btn btn-outline" onClick={share}>
          <Share size={18} />
          Invite people
        </button>
      ) : (
        <button type="button" className="btn btn-outline" onClick={copy}>
          {copied ? <Check size={18} /> : <Copy size={18} />}
          {copied ? "Link copied" : "Copy invite link"}
        </button>
      )}
      {showLink && (
        <input
          className="input w-full"
          aria-label="Invite link"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
        />
      )}
    </div>
  );
}
