// Recovery: probe the device again and, inside a call, publish it into the
// live room. Every outcome lands in the store so all surfaces stay truthful.
import type { LocalAudioTrack, LocalVideoTrack, Room } from "livekit-client";
import { useCallStore } from "../stores/callStore.ts";
import type { MediaAvailability, MediaDevice } from "../types.ts";
import { classifyMediaError, detectAvailability, type MediaAccessDeps } from "./mediaAccess.ts";

async function publish(room: Room, device: MediaDevice): Promise<MediaAvailability> {
  try {
    if (device === "mic") await room.localParticipant.setMicrophoneEnabled(true);
    else await room.localParticipant.setCameraEnabled(true);
    return "ok";
  } catch (error) {
    return classifyMediaError(error);
  }
}

function markPublished(device: MediaDevice, room: Room) {
  if (device === "mic") {
    const track = room.localParticipant.getTrackPublication("microphone" as never)?.track ?? null;
    useCallStore.setState((state) => ({
      isMicEnabled: true,
      localAudioTrack: track as LocalAudioTrack | null,
      media: { ...state.media, mic: "ok" },
    }));
    return;
  }
  const track = room.localParticipant.getTrackPublication("camera" as never)?.track ?? null;
  useCallStore.setState((state) => ({
    isCameraEnabled: true,
    localVideoTrack: track as LocalVideoTrack | null,
    media: { ...state.media, camera: "ok" },
  }));
}

function markUnavailable(device: MediaDevice, cause: MediaAvailability) {
  useCallStore.setState((state) => ({
    ...(device === "mic" ? { isMicEnabled: false } : { isCameraEnabled: false }),
    media: { ...state.media, [device]: cause },
  }));
}

/** A failed enable means the device is still off, and the cause is truthful.
 * A failed disable means the track may still be live: leave the enabled flag
 * alone so the UI never claims silence it cannot guarantee. Returns the cause
 * for an enable failure, or null when the device state must not change. */
export function applyToggleFailure(
  device: MediaDevice,
  next: boolean,
  error: unknown,
): MediaAvailability | null {
  if (!next) return null;
  const cause = classifyMediaError(error);
  markUnavailable(device, cause);
  return cause;
}

/** A successful enable is the only place a toggle may claim the device is on. */
export function applyToggleSuccess(device: MediaDevice, next: boolean) {
  if (!next) return;
  useCallStore.setState((state) => ({ media: { ...state.media, [device]: "ok" } }));
}

/** Re-check a device and publish it when a room is live. Never throws: the
 * return value is the resulting availability, already written to the store. */
export async function retryMedia(
  device: MediaDevice,
  deps: MediaAccessDeps = {},
): Promise<MediaAvailability> {
  const detected = await detectAvailability(device, deps);
  const { room } = useCallStore.getState();
  if (detected !== "ok") {
    markUnavailable(device, detected);
    return detected;
  }
  if (!room) {
    useCallStore.setState((state) => ({ media: { ...state.media, [device]: "ok" } }));
    return "ok";
  }
  const result = await publish(room, device);
  if (result === "ok") markPublished(device, room);
  else markUnavailable(device, result);
  return result;
}
