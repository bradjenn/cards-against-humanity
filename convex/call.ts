import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  action,
  internalQuery,
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { getSeat, requirePlayer } from "./seats";

/** Real ones are well under this, even with a lot of network addresses. */
const MAX_DESCRIPTION = 30_000;

const seatArgs = { gameId: v.id("games"), token: v.string() };

async function getCaller(ctx: QueryCtx, playerId: Id<"gamePlayers">) {
  return await ctx.db
    .query("callers")
    .withIndex("by_player", (q) => q.eq("playerId", playerId))
    .unique();
}

/** Takes a player out of the call, along with everything sent to or by them. */
export async function hangUp(ctx: MutationCtx, playerId: Id<"gamePlayers">) {
  const caller = await getCaller(ctx, playerId);
  if (!caller) return;
  const signals = [
    ...(await ctx.db
      .query("callSignals")
      .withIndex("by_to_from", (q) => q.eq("to", caller._id))
      .collect()),
    ...(await ctx.db
      .query("callSignals")
      .withIndex("by_from", (q) => q.eq("from", caller._id))
      .collect()),
  ];
  for (const signal of signals) await ctx.db.delete(signal._id);
  await ctx.db.delete(caller._id);
}

/** Everyone in the call, and what they've sent to you alone. */
export const getCall = query({
  args: seatArgs,
  handler: async (ctx, { gameId, token }) => {
    const seat = await getSeat(ctx, gameId, token);
    if (!seat || seat.removed) return null;
    const callers = await ctx.db
      .query("callers")
      .withIndex("by_game", (q) => q.eq("gameId", gameId))
      .collect();
    const me = callers.find((caller) => caller.playerId === seat._id);
    const signals = me
      ? await ctx.db
          .query("callSignals")
          .withIndex("by_to_from", (q) => q.eq("to", me._id))
          .collect()
      : [];
    return {
      callers: callers.map((caller) => ({
        id: caller._id,
        player_id: caller.playerId,
        camera_off: caller.cameraOff ?? false,
      })),
      signals: signals.map(({ from, description }) => ({ from, description })),
    };
  },
});

export const joinCall = mutation({
  args: { ...seatArgs, cameraOff: v.boolean() },
  handler: async (ctx, { gameId, token, cameraOff }) => {
    const player = await requirePlayer(ctx, gameId, token);
    if (!(await ctx.db.get(gameId))?.videoCall) {
      throw new ConvexError("This game has no video call");
    }
    await hangUp(ctx, player._id);
    return await ctx.db.insert("callers", {
      gameId,
      playerId: player._id,
      cameraOff,
    });
  },
});

export const setCameraOff = mutation({
  args: { ...seatArgs, cameraOff: v.boolean() },
  handler: async (ctx, { gameId, token, cameraOff }) => {
    const player = await requirePlayer(ctx, gameId, token);
    const caller = await getCaller(ctx, player._id);
    // Still joining. That sends the camera's state itself.
    if (caller) await ctx.db.patch(caller._id, { cameraOff });
  },
});

export const leaveCall = mutation({
  args: { ...seatArgs, id: v.id("callers") },
  handler: async (ctx, { gameId, token, id }) => {
    const seat = await getSeat(ctx, gameId, token);
    const caller = seat && (await getCaller(ctx, seat._id));
    // A tab that was replaced by another mustn't hang up for the new one.
    if (caller?._id === id) await hangUp(ctx, caller.playerId);
  },
});

/** Replaces whatever this caller last sent to the other one. */
export const sendSignal = mutation({
  args: {
    ...seatArgs,
    from: v.id("callers"),
    to: v.id("callers"),
    description: v.string(),
  },
  handler: async (ctx, { gameId, token, from, to, description }) => {
    const player = await requirePlayer(ctx, gameId, token);
    if (description.length > MAX_DESCRIPTION) {
      throw new ConvexError("That message is too long");
    }
    const caller = await getCaller(ctx, player._id);
    const other = await ctx.db.get(to);
    // Either of them may have just hung up, which isn't worth an error.
    if (caller?._id !== from || other?.gameId !== gameId) return;

    const existing = await ctx.db
      .query("callSignals")
      .withIndex("by_to_from", (q) => q.eq("to", to).eq("from", from))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { description });
    else await ctx.db.insert("callSignals", { from, to, description });
  },
});

export const canCall = internalQuery({
  args: seatArgs,
  handler: async (ctx, { gameId, token }) => {
    const seat = await getSeat(ctx, gameId, token);
    const game = await ctx.db.get(gameId);
    return !!seat && !seat.removed && !!game?.videoCall;
  },
});

/** A relay for people whose networks block direct calls. Null without one. */
export const getRelay = action({
  args: seatArgs,
  handler: async (ctx, args): Promise<RTCIceServer[] | null> => {
    const { TURN_KEY_ID, TURN_KEY_API_TOKEN } = process.env;
    if (!TURN_KEY_ID || !TURN_KEY_API_TOKEN) return null;
    // Relayed video is billed, so only hand it to people in a game.
    if (!(await ctx.runQuery(internal.call.canCall, args))) return null;

    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${TURN_KEY_ID}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TURN_KEY_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 86_400 }),
      },
    );
    if (!response.ok) {
      console.error("Cloudflare TURN refused", response.status);
      return null;
    }
    return (await response.json()).iceServers;
  },
});
