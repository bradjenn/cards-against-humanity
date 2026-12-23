import { Check, Copy, Share } from "lucide-react";
import { useCopyLink } from "@/hooks/useCopyLink";
import { isTouch } from "@/lib/utils";
import type { Game } from "@/types/db";

export function InviteLink({ game }: { game: Game }) {
  const { url, copied, copy } = useCopyLink(game);
  // Desktops have a share menu too, but there people expect to copy.
  const canShare = !!navigator.share && isTouch();
  const CopyIcon = copied ? Check : Copy;

  async function share() {
    try {
      await navigator.share({ title: "Cards Against Humanity", url });
    } catch {
      // Closing the share sheet lands here too, so there's nothing to report.
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="leading-tight">
        <span className="block text-sm text-muted" aria-live="polite">
          {canShare && copied ? "Link copied" : "Game code"}
        </span>
        <button
          type="button"
          className="flex cursor-pointer items-center gap-2"
          aria-label={`${game.join_code}, copy the link`}
          onClick={copy}
        >
          <strong className="text-3xl font-bold tracking-wider lg:text-6xl">
            {game.join_code}
          </strong>
          {canShare && <CopyIcon size={20} />}
        </button>
      </p>
      {canShare ? (
        <button type="button" className="btn btn-secondary" onClick={share}>
          <Share size={18} />
          Invite people
        </button>
      ) : (
        <button type="button" className="btn btn-secondary" onClick={copy}>
          <CopyIcon size={18} />
          {copied ? "Link copied" : "Copy invite link"}
        </button>
      )}
    </div>
  );
}
