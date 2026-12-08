// Derived views over the participant map. Kept pure so the call surfaces and
// the room wiring share one definition of "the video to show".
import type { RemoteAudioTrack, RemoteVideoTrack } from "livekit-client";
import type { CallMember } from "../types.ts";
import { orderedMembers } from "./groupCall.ts";

interface ParticipantState {
  participants: Record<string, CallMember>;
  selfId: string | null;
}

/** The first remote camera track, used by the floating window and the banner. */
export function primaryRemoteVideo(state: ParticipantState): RemoteVideoTrack | null {
  for (const member of orderedMembers(state.participants)) {
    if (member.id === state.selfId) continue;
    if (member.videoTrack) return member.videoTrack;
  }
  return null;
}

export function remoteAudioTracks(state: ParticipantState): RemoteAudioTrack[] {
  return orderedMembers(state.participants)
    .map((member) => member.audioTrack)
    .filter((track): track is RemoteAudioTrack => Boolean(track));
}

export function remoteVideoCount(state: ParticipantState): number {
  return orderedMembers(state.participants).filter(
    (member) => member.id !== state.selfId && Boolean(member.videoTrack),
  ).length;
}

/** Everyone in the call, including me. */
export function joinedCount(state: ParticipantState): number {
  return Object.keys(state.participants).length + 1;
}
