import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { OFFLINE_AFTER_MS } from "@/domain/rules";
import { api } from "@/lib/convexApi";
import type { Game, GamePlayer } from "@/types/db";

const HEARTBEAT_MS = 15_000;

/** Reports this player as here, and says who else is. */
export function usePresence(game: Game, token: string, meId: string | null) {
  const heartbeat = useMutation(api.game.heartbeat);
  const presence = useQuery(api.game.getPresence, { gameId: game.id });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const beat = () => {
      setNow(Date.now());
      if (meId) {
        heartbeat({ gameId: game.id, token }).catch((err) =>
          console.error("Heartbeat failed", err),
        );
      }
    };
    beat();
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    // Phones pause timers in the background; check in as soon as they're back.
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [game.id, heartbeat, meId, token]);

  const isOnline = (player: Pick<GamePlayer, "id" | "is_bot">) => {
    if (player.is_bot || player.id === meId || !presence) return true;
    const seen = presence.find((row) => row.player_id === player.id);
    return !!seen && now - seen.last_seen < OFFLINE_AFTER_MS;
  };

  // Mirrors requireHost on the server: anyone can host while the host is away.
  const canHost =
    !!meId &&
    (meId === game.created_by ||
      !game.created_by ||
      !isOnline({ id: game.created_by, is_bot: false }));

  return { isOnline, canHost };
}
