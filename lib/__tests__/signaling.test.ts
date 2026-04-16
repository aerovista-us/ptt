import { describe, expect, it } from "vitest";
import {
  asPeerInfo,
  isRecord,
  parseServerSignalingMessage,
  parseSignalingJson,
  serializeClientMessage,
} from "@/lib/signaling";

describe("parseSignalingJson", () => {
  it("returns null for invalid JSON", () => {
    expect(parseSignalingJson("")).toBeNull();
    expect(parseSignalingJson("{")).toBeNull();
  });

  it("returns null for non-objects", () => {
    expect(parseSignalingJson("1")).toBeNull();
    expect(parseSignalingJson("null")).toBeNull();
  });
});

describe("parseServerSignalingMessage", () => {
  it("parses welcome", () => {
    expect(parseServerSignalingMessage(JSON.stringify({ type: "welcome", peerId: "a" }))).toEqual({
      type: "welcome",
      peerId: "a",
    });
  });

  it("parses room-state with peers", () => {
    const msg = parseServerSignalingMessage(
      JSON.stringify({
        type: "room-state",
        channelId: "c1",
        peers: [{ peerId: "p1", displayName: "A" }],
      }),
    );
    expect(msg).toEqual({
      type: "room-state",
      channelId: "c1",
      peers: [{ peerId: "p1", displayName: "A" }],
    });
  });

  it("parses pair-ready", () => {
    expect(
      parseServerSignalingMessage(
        JSON.stringify({
          type: "pair-ready",
          isOfferer: true,
          remote: { peerId: "x", displayName: "B" },
        }),
      ),
    ).toEqual({
      type: "pair-ready",
      isOfferer: true,
      remote: { peerId: "x", displayName: "B" },
    });
  });

  it("returns null for unknown type", () => {
    expect(parseServerSignalingMessage(JSON.stringify({ type: "nope" }))).toBeNull();
  });
});

describe("serializeClientMessage", () => {
  it("round-trips join shape", () => {
    const msg = {
      type: "join" as const,
      channelId: "Frontier Main",
      peerId: "id",
      displayName: "Ranger",
    };
    expect(JSON.parse(serializeClientMessage(msg))).toEqual(msg);
  });
});

describe("helpers", () => {
  it("isRecord", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
  });

  it("asPeerInfo", () => {
    expect(asPeerInfo({ peerId: "1", displayName: "x" })).toEqual({
      peerId: "1",
      displayName: "x",
    });
    expect(asPeerInfo({ peerId: 1 })).toBeNull();
  });
});
