import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { HostControls } from "@/components/game/HostControls";
import { InviteLink } from "@/components/game/InviteLink";
import { JoinForm } from "@/components/game/JoinForm";
import { LobbyPlayers } from "@/components/game/LobbyPlayers";
import { Loading, NotFound } from "@/components/Notice";
import { Wordmark } from "@/components/Wordmark";
import { usePresence } from "@/hooks/usePresence";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import type { Lobby } from "@/types/db";

export const Route = createFileRoute("/game/$slug")({
  component: LobbyPage,
});

function LobbyPage() {
  const { slug } = Route.useParams();
  const session = useSession();
  const lobby = useQuery(
    api.game.getLobby,
    session ? { slug, token: session.token } : "skip",
  );

  if (!session || lobby === undefined) {
    return <Loading>Finding the game…</Loading>;
  }
  if (lobby === null) return <NotFound>There's no game here</NotFound>;

  const { game, me_id } = lobby;
  if (game.status === "FINISHED") {
    return <Navigate to="/game/$slug/game-over" params={{ slug }} replace />;
  }
  if (game.status === "IN_PROGRESS" && me_id) {
    return (
      <Navigate
        to="/game/$slug/round/$roundNumber"
        params={{ slug, roundNumber: String(game.round_number) }}
        replace
      />
    );
  }

  return (
    <LobbyContent
      lobby={lobby}
      token={session.token}
      savedName={session.name}
    />
  );
}

function LobbyContent({
  lobby,
  token,
  savedName,
}: {
  lobby: Lobby;
  token: string;
  savedName: string;
}) {
  const { game, players, me_id } = lobby;
  const { isOnline, canHost } = usePresence(game, token, me_id);

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-6">
      <Wordmark />
      <div className="space-y-4">
        <h1 className="text-5xl leading-none font-black first-letter:uppercase sm:text-6xl">
          {game.slug.replace(/-/g, " ")}
        </h1>
        <p className="text-lg">
          {game.target_score
            ? `First to ${game.target_score} points wins.`
            : "No finish line. The host decides when it's over."}
        </p>
        <InviteLink game={game} />
      </div>

      {!me_id && <JoinForm game={game} token={token} savedName={savedName} />}

      <LobbyPlayers
        game={game}
        players={players}
        token={token}
        meId={me_id}
        canHost={canHost && game.status === "LOBBY"}
        isOnline={isOnline}
      />

      {canHost ? (
        <HostControls lobby={lobby} token={token} />
      ) : (
        me_id && (
          <p className="text-lg font-bold">
            You're in. The game begins when the host starts it.
          </p>
        )
      )}
    </div>
  );
}
