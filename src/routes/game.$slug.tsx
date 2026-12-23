import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { BackLink } from "@/components/BackLink";
import { FirstCzar } from "@/components/game/FirstCzar";
import { HostControls } from "@/components/game/HostControls";
import { InviteLink } from "@/components/game/InviteLink";
import { JoinForm } from "@/components/game/JoinForm";
import { LobbyPlayers } from "@/components/game/LobbyPlayers";
import { Loading, NotFound } from "@/components/Notice";
import { HOUSE_RULES } from "@/domain/rules";
import { usePresence } from "@/hooks/usePresence";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import type { Lobby } from "@/types/db";

export const Route = createFileRoute("/game/$slug")({
  component: LobbyPage,
});

function LobbyPage() {
  const { slug } = Route.useParams();
  const { token, name } = useSession();
  const lobby = useQuery(api.game.getLobby, { slug, token });

  if (lobby === undefined) return <Loading>Finding the game…</Loading>;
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
    <LobbyContent key={slug} lobby={lobby} token={token} savedName={name} />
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
  const rules = HOUSE_RULES.filter(({ key }) => game.house_rules.includes(key));
  const isLobby = game.status === "LOBBY";

  return (
    <div className="mx-auto max-w-lg space-y-7 px-5 pt-3 pb-36 lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-start lg:gap-x-16 lg:space-y-0 lg:px-12 lg:pt-6">
      <div className="space-y-7 lg:space-y-10">
        <div>
          <BackLink />
          <h1 className="mt-1 text-4xl font-bold lg:text-6xl first-letter:uppercase">
            {game.slug.replace(/-/g, " ")}
          </h1>
          <p className="mt-2 text-muted">
            {game.video_call && "On a video call. "}
            {game.target_score
              ? `First to ${game.target_score} points.`
              : "No finish line. The host decides when it's over."}
            {rules.length > 0 &&
              ` House rules: ${rules.map((rule) => rule.name).join(", ")}.`}
          </p>
        </div>

        {!me_id && <JoinForm game={game} token={token} savedName={savedName} />}
        <InviteLink game={game} />
        {me_id && isLobby && !game.house_rules.includes("godIsDead") && (
          <FirstCzar game={game} players={players} token={token} meId={me_id} />
        )}
      </div>

      <div className="space-y-7 lg:pt-14">
        <LobbyPlayers
          game={game}
          players={players}
          token={token}
          meId={me_id}
          canHost={canHost && isLobby}
          isOnline={isOnline}
        />

        {canHost ? (
          <HostControls lobby={lobby} token={token} />
        ) : (
          me_id && (
            <p className="font-bold">
              You're in. The game begins when the host starts it.
            </p>
          )
        )}
      </div>
    </div>
  );
}
