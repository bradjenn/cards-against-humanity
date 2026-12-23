import { useState } from "react";
import type { Game } from "@/types/db";

export function useCopyLink(game: Pick<Game, "slug">) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/game/${game.slug}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The clipboard is blocked on plain http, so show the link instead.
      window.prompt("Copy this link", url);
    }
  }

  return { url, copied, copy };
}
