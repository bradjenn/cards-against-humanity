import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/convexApi";
import type { Id } from "../../convex/_generated/dataModel";

type CallerId = Id<"callers">;
type Remote = { stream?: MediaStream; isConnected?: boolean };
type Peer = {
  connection: RTCPeerConnection;
  receive: (description: string) => Promise<void>;
};

/** Finds your public address. Free, but can't get through every network. */
const STUN: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];
const GATHER_MS = 2000;

/** Waits for every way to reach this browser, so one message can say it all. */
function gathered(connection: RTCPeerConnection) {
  return new Promise<void>((resolve) => {
    const check = () => {
      if (connection.iceGatheringState === "complete") resolve();
    };
    connection.addEventListener("icegatheringstatechange", check);
    window.setTimeout(resolve, GATHER_MS);
    check();
  });
}

/**
 * Joins a game's video call for as long as it's mounted. Browsers connect
 * straight to each other, and Convex only passes on how.
 *
 * shortcut: everyone uploads to everyone, which strains phones past about 8
 * people. Move to a media server (an SFU) if tables get bigger than that.
 */
export function useCall(
  gameId: Id<"games">,
  token: string,
  stream: MediaStream,
  /** The call stopped here, without anyone hanging up. */
  onEnd: () => void,
) {
  const joinCall = useMutation(api.call.joinCall);
  const leaveCall = useMutation(api.call.leaveCall);
  const sendSignal = useMutation(api.call.sendSignal);
  const getRelay = useAction(api.call.getRelay);
  const call = useQuery(api.call.getCall, { gameId, token });
  const peers = useRef(new Map<CallerId, Peer>());
  const iceServers = useRef(STUN);
  const [myId, setMyId] = useState<CallerId | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [remotes, setRemotes] = useState<Record<CallerId, Remote>>({});

  useEffect(() => {
    const seat = { gameId, token };
    const open = peers.current;
    let isDone = false;
    async function join() {
      const relay = await getRelay(seat).catch(() => null);
      if (isDone) return;
      if (relay) iceServers.current = relay;
      const id = await joinCall({
        ...seat,
        // Can already be hidden, when a rematch carries the call on.
        cameraOff: !stream.getVideoTracks()[0]?.enabled,
      });
      if (isDone) await leaveCall({ ...seat, id });
      else setMyId(id);
      return id;
    }
    const joined = join().catch((err) => {
      console.error("Couldn't join the call", err);
      setHasFailed(true);
    });
    return () => {
      isDone = true;
      void joined
        .then((id) => id && leaveCall({ ...seat, id }))
        .catch((err) => console.error("Couldn't leave the call", err));
      for (const peer of open.values()) peer.connection.close();
      open.clear();
    };
  }, [gameId, token, stream, getRelay, joinCall, leaveCall]);

  useEffect(() => {
    if (!myId || !call) return;
    const from = myId;

    function connect(to: CallerId): Peer {
      const connection = new RTCPeerConnection({
        iceServers: iceServers.current,
      });
      // Only one side may start, or both offers would collide.
      const isStarter = from < to;
      let last = "";
      const update = (change: Remote) =>
        setRemotes((all) => ({ ...all, [to]: { ...all[to], ...change } }));

      async function describe(description: RTCSessionDescriptionInit) {
        await connection.setLocalDescription(description);
        await gathered(connection);
        if (connection.signalingState === "closed") return;
        await sendSignal({
          gameId,
          token,
          from,
          to,
          description: JSON.stringify(connection.localDescription),
        });
      }
      const offer = (iceRestart = false) =>
        connection
          .createOffer({ iceRestart })
          .then(describe)
          .catch((err) => console.error("Couldn't call", err));

      for (const track of stream.getTracks()) {
        connection.addTrack(track, stream);
      }
      connection.ontrack = (event) => update({ stream: event.streams[0] });
      connection.onconnectionstatechange = () => {
        const state = connection.connectionState;
        update({ isConnected: state === "connected" });
        // They changed networks, or just walked into a lift.
        if (state === "failed" && isStarter) void offer(true);
      };
      if (isStarter) {
        // Without a camera, still ask to see theirs.
        if (stream.getVideoTracks().length === 0) {
          connection.addTransceiver("video", { direction: "recvonly" });
        }
        void offer();
      }

      return {
        connection,
        async receive(description) {
          if (description === last) return;
          last = description;
          const parsed: RTCSessionDescriptionInit = JSON.parse(description);
          if (parsed.type === "offer") {
            await connection.setRemoteDescription(parsed);
            await describe(await connection.createAnswer());
          } else if (connection.signalingState === "have-local-offer") {
            await connection.setRemoteDescription(parsed);
          }
        },
      };
    }

    const present = new Set(call.callers.map((caller) => caller.id));
    // Just joined, and this list is from before that.
    if (!present.has(from)) return;
    for (const [id, peer] of peers.current) {
      if (present.has(id)) continue;
      peer.connection.close();
      peers.current.delete(id);
      setRemotes(({ [id]: _, ...rest }) => rest);
    }
    for (const id of present) {
      if (id !== from && !peers.current.has(id)) {
        peers.current.set(id, connect(id));
      }
    }
    for (const signal of call.signals) {
      peers.current
        .get(signal.from)
        ?.receive(signal.description)
        .catch((err) => console.error("Couldn't answer", err));
    }
  }, [call, gameId, myId, sendSignal, stream, token]);

  // Gone from the call without leaving it: another tab took over.
  const wasIn = useRef(false);
  const isIn = !!call?.callers.some((caller) => caller.id === myId);
  useEffect(() => {
    if (isIn) wasIn.current = true;
    else if (wasIn.current || hasFailed) onEnd();
  }, [isIn, hasFailed, onEnd]);

  return (call?.callers ?? []).map((caller) => ({
    ...caller,
    ...remotes[caller.id],
  }));
}
