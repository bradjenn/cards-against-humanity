import { useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useCall } from "@/hooks/useCall";
import { usePresence } from "@/hooks/usePresence";
import { useRun } from "@/hooks/useRun";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/convexApi";
import { cn } from "@/lib/utils";
import type { Lobby } from "@/types/db";

/** Small, because everyone sends theirs to everyone else. */
const PICTURE = {
  facingMode: "user",
  width: { ideal: 320 },
  height: { ideal: 240 },
  frameRate: { ideal: 20 },
};

async function openCamera() {
  const media = navigator.mediaDevices;
  if (!media) throw new ConvexError("Video calls only work over https");
  try {
    return await media.getUserMedia({ audio: true, video: PICTURE });
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotAllowedError") {
      throw new ConvexError("Allow your camera and microphone, then try again");
    }
  }
  try {
    return await media.getUserMedia({ audio: true });
  } catch {
    throw new ConvexError("Your camera and microphone aren't available");
  }
}

/** The call for whichever game is on screen, if it has one. */
export function VideoCall() {
  const { slug } = useParams({ strict: false });
  const { token } = useSession();
  const lobby = useQuery(api.game.getLobby, slug ? { slug, token } : "skip");
  const [stream, setStream] = useState<MediaStream | null>(null);

  // A rematch loads a new game, and the camera stays on through that.
  const isLoading = !!slug && lobby === undefined;
  const hasCall = !!lobby?.game.video_call && !!lobby.me_id;
  useEffect(() => {
    if (stream && !isLoading && !hasCall) setStream(null);
  }, [stream, isLoading, hasCall]);
  useEffect(
    () => () => {
      for (const track of stream?.getTracks() ?? []) track.stop();
    },
    [stream],
  );

  if (!lobby?.me_id || !hasCall) return null;
  return (
    <CallBar
      key={lobby.game.id}
      lobby={lobby}
      meId={lobby.me_id}
      token={token}
      stream={stream}
      setStream={setStream}
    />
  );
}

function CallBar({
  lobby,
  meId,
  token,
  stream,
  setStream,
}: {
  lobby: Lobby;
  meId: string;
  token: string;
  stream: MediaStream | null;
  setStream: (stream: MediaStream | null) => void;
}) {
  const { game } = lobby;
  // Runs here too because the final scores have no presence of their own.
  const { isOnline } = usePresence(game, token, meId);
  const call = useQuery(api.call.getCall, { gameId: game.id, token });
  const { run, pending, error } = useRun();
  const [hasDropped, setHasDropped] = useState(false);
  const onEnd = useCallback(() => {
    setStream(null);
    setHasDropped(true);
  }, [setStream]);

  const inCall = lobby.players.filter(
    (player) =>
      player.id !== meId &&
      isOnline(player) &&
      call?.callers.some((caller) => caller.player_id === player.id),
  );

  return (
    <section
      aria-label="Video call"
      className="call-bar sticky top-[env(safe-area-inset-top)] z-30 flex h-(--call-height) items-center gap-3 border-b border-white/15 bg-black px-4 lg:px-5"
    >
      {stream ? (
        <LiveCall
          lobby={lobby}
          meId={meId}
          token={token}
          stream={stream}
          isOnline={isOnline}
          onLeave={() => setStream(null)}
          onEnd={onEnd}
        />
      ) : (
        <>
          <p
            role={error || hasDropped ? "alert" : undefined}
            className="flex-1 text-sm leading-tight font-bold"
          >
            {error ??
              (hasDropped
                ? "You dropped out of the call."
                : inCall.length > 0
                  ? `${inCall.map((player) => player.name).join(", ")} ${inCall.length === 1 ? "is" : "are"} in the call.`
                  : "Nobody's in the call yet.")}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={pending}
            onClick={() => {
              setHasDropped(false);
              void run(async () => setStream(await openCamera()));
            }}
          >
            <Video size={18} />
            Join call
          </button>
        </>
      )}
    </section>
  );
}

function LiveCall({
  lobby: { game, players },
  meId,
  token,
  stream,
  isOnline,
  onLeave,
  onEnd,
}: {
  lobby: Lobby;
  meId: string;
  token: string;
  stream: MediaStream;
  isOnline: ReturnType<typeof usePresence>["isOnline"];
  onLeave: () => void;
  onEnd: () => void;
}) {
  const callers = useCall(game.id, token, stream, onEnd);
  const setCameraOff = useMutation(api.call.setCameraOff);
  const cameras = stream.getVideoTracks();
  const me = players.find(({ id }) => id === meId);
  // Read from the tracks, which outlive this through a rematch.
  const [isMuted, setIsMuted] = useState(
    () => !stream.getAudioTracks()[0]?.enabled,
  );
  const [isHidden, setIsHidden] = useState(() => !cameras[0]?.enabled);

  return (
    <>
      <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto lg:h-full lg:py-3 overscroll-x-contain scrollbar-none">
        <Face
          name={me?.name ?? "You"}
          stream={stream}
          isMe
          isMuted={isMuted}
          isHidden={isHidden}
        />
        {callers.map((caller) => {
          const player = players.find(({ id }) => id === caller.player_id);
          // Closing the browser doesn't hang up, so don't wait for them.
          if (!player || player.id === meId) return null;
          if (!caller.isConnected && !isOnline(player)) return null;
          return (
            <Face
              key={caller.id}
              name={player.name}
              stream={caller.stream}
              isHidden={caller.camera_off}
              isConnecting={!caller.isConnected}
            />
          );
        })}
      </ul>
      <div className="grid shrink-0 grid-cols-2 gap-1.5 lg:flex">
        <button
          type="button"
          className="btn btn-secondary btn-square"
          aria-label="Mute"
          aria-pressed={isMuted}
          onClick={() => {
            for (const track of stream.getAudioTracks()) {
              track.enabled = isMuted;
            }
            setIsMuted(!isMuted);
          }}
        >
          {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-square"
          aria-label="Hide my camera"
          aria-pressed={isHidden}
          disabled={cameras.length === 0}
          onClick={() => {
            for (const track of cameras) track.enabled = isHidden;
            setIsHidden(!isHidden);
            setCameraOff({
              gameId: game.id,
              token,
              cameraOff: !isHidden,
            }).catch((err) =>
              console.error("Couldn't share the camera's state", err),
            );
          }}
        >
          {isHidden ? <VideoOff size={18} /> : <Video size={18} />}
        </button>
        <button
          type="button"
          className="btn btn-secondary col-span-2 lg:btn-square"
          aria-label="Leave call"
          onClick={onLeave}
        >
          <PhoneOff size={18} />
        </button>
      </div>
    </>
  );
}

function Face({
  name,
  stream,
  isMe = false,
  isMuted = false,
  isHidden,
  isConnecting = false,
}: {
  name: string;
  stream: MediaStream | undefined;
  isMe?: boolean;
  isMuted?: boolean;
  isHidden: boolean;
  isConnecting?: boolean;
}) {
  return (
    <li className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-surface lg:aspect-4/3 lg:h-full lg:w-auto lg:min-w-28 lg:shrink">
      <video
        ref={(video) => {
          if (video && stream && video.srcObject !== stream) {
            video.srcObject = stream;
          }
        }}
        autoPlay
        playsInline
        muted={isMe}
        className={cn("size-full object-cover", isMe && "-scale-x-100")}
      />
      {/* Over the video, not instead of it, because that plays their voice. */}
      {(isHidden || isConnecting) && (
        <span className="absolute inset-0 grid place-items-center bg-surface pb-5 lg:pb-7">
          <span className="grid size-10 place-items-center rounded-full bg-base-300 text-xl font-bold uppercase lg:size-20 lg:text-4xl">
            {isConnecting ? (
              <span className="loading loading-spinner">
                <span className="sr-only">Connecting</span>
              </span>
            ) : (
              <span role="img" aria-label="Camera off">
                {Array.from(name)[0]}
              </span>
            )}
          </span>
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-black/70 px-1.5 text-xs leading-5 font-bold lg:px-2 lg:text-sm lg:leading-7">
        <span className="truncate">{isMe ? "You" : name}</span>
        {isMuted && (
          <MicOff size={14} className="shrink-0" aria-label="Muted" />
        )}
      </span>
    </li>
  );
}
