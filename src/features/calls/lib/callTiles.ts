// Tile model for the group-call grid. Pure so ordering, the self tile and the
// profile fallbacks can be tested without a browser.
import type { LocalVideoTrack, RemoteVideoTrack } from "livekit-client";
import type { CallMember, CallParticipant } from "../types.ts";
import { orderedMembers } from "./groupCall.ts";

export interface CallTile {
  id: string;
  participant: CallParticipant;
  displayName: string;
  videoTrack: RemoteVideoTrack | LocalVideoTrack | null;
  audioLevel: number;
  micMuted: boolean;
  isSelf: boolean;
}

/** Self first (stable preview position), then the remote join order. The
 * display name stays empty when the profile is unknown; the tile falls back to
 * "Unavailable contact" so a missing name never renders blank. */
export function buildGroupTiles(input: {
  participants: Record<string, CallMember>;
  selfId: string | null;
  selfProfile: CallParticipant | null;
  localVideoTrack: LocalVideoTrack | null;
  isMicEnabled: boolean;
}): CallTile[] {
  const self: CallTile[] = input.selfId
    ? [
        {
          id: input.selfId,
          participant: input.selfProfile ?? { id: input.selfId },
          displayName: input.selfProfile?.display_name?.trim() ?? "",
          videoTrack: input.localVideoTrack,
          audioLevel: 0,
          micMuted: !input.isMicEnabled,
          isSelf: true,
        },
      ]
    : [];

  const remotes = orderedMembers(input.participants)
    .filter((member) => member.id !== input.selfId)
    .map((member) => ({
      id: member.id,
      participant: member.profile ?? { id: member.id },
      displayName: member.profile?.display_name?.trim() ?? "",
      videoTrack: member.videoTrack,
      audioLevel: member.audioLevel,
      micMuted: member.micMuted,
      isSelf: false,
    }));

  return [...self, ...remotes];
}
