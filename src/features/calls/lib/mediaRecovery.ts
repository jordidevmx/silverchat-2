// Recovery primitives: publish one device into the live room, keep the store
// truthful, and never let a failed device end the call.
import type { LocalAudioTrack, LocalVideoTrack, Room } from "livekit-client";
import { setPreferredDevice, useCallStore } from "../stores/callStore.ts";
import type { MediaAvailability, MediaDevice, MediaDiagnosis } from "../types.ts";
import { classifyMediaError } from "./mediaAccess.ts";
import { diagnoseMedia, type MediaDiagnosisDeps, toAvailability } from "./mediaDiagnosis.ts";

function markPublished(device: MediaDevice, room: Room) {
  if (device === "mic") {
    const track = room.localParticipant.getTrackPublication("microphone" as never)?.track ?? null;
    useCallStore.setState((state) => {
      const diagnosis = { ...state.media.diagnosis };
      delete diagnosis.mic;
      return {
        isMicEnabled: true,
        localAudioTrack: track as LocalAudioTrack | null,
        media: { ...state.media, mic: "ok", diagnosis },
      };
    });
    return;
  }
  const track = room.localParticipant.getTrackPublication("camera" as never)?.track ?? null;
  useCallStore.setState((state) => {
    const diagnosis = { ...state.media.diagnosis };
    delete diagnosis.camera;
    return {
      isCameraEnabled: true,
      localVideoTrack: track as LocalVideoTrack | null,
      media: { ...state.media, camera: "ok", diagnosis },
    };
  });
}

function markUnavailable(
  device: MediaDevice,
  cause: MediaAvailability,
  diagnosis?: MediaDiagnosis,
) {
  useCallStore.setState((state) => ({
    ...(device === "mic" ? { isMicEnabled: false } : { isCameraEnabled: false }),
    media: {
      ...state.media,
      [device]: cause,
      ...(diagnosis ? { diagnosis: { ...state.media.diagnosis, [device]: diagnosis } } : {}),
    },
  }));
}

/** Publish one device into the live room. No room is a predial success (the
 * caller writes the store). A stale preferred device falls back to the default
 * instead of failing. Never throws. */
export async function publishDevice(
  device: MediaDevice,
  deviceId?: string,
  deps: MediaDiagnosisDeps = {},
  signal?: AbortSignal,
): Promise<{ status: MediaAvailability; diagnosis?: MediaDiagnosis }> {
  const { room } = useCallStore.getState();
  if (!room) return { status: "ok" };

  if (deviceId && typeof room.switchActiveDevice === "function") {
    try {
      await room.switchActiveDevice(device === "mic" ? "audioinput" : "videoinput", deviceId);
    } catch (error) {
      console.warn("[call-media] preferred device is no longer available", error);
      setPreferredDevice(device, undefined);
    }
  }

  try {
    if (device === "mic") await room.localParticipant.setMicrophoneEnabled(true);
    else await room.localParticipant.setCameraEnabled(true);
    if (signal?.aborted) return { status: "ok" };
    markPublished(device, room);
    return { status: "ok" };
  } catch (error) {
    const diagnosis = await diagnoseMedia(device, deps, { active: false, error, deviceId });
    const status = toAvailability(diagnosis);
    if (!signal?.aborted) markUnavailable(device, status, diagnosis);
    return { status, diagnosis };
  }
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
  useCallStore.setState((state) => {
    const diagnosis = { ...state.media.diagnosis };
    delete diagnosis[device];
    return { media: { ...state.media, [device]: "ok", diagnosis } };
  });
}
