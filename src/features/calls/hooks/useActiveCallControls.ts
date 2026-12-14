import { useCallback } from "react";
import { useCallText } from "../i18n";
import { hangupActiveCall, markCallVideo } from "../lib/callActions";
import { resolveCameraToggle } from "../lib/cameraPromotion";
import { applyToggleFailure, applyToggleSuccess } from "../lib/mediaRecovery";
import { notifyCall, setMediaAvailability, useCallStore } from "../stores/callStore";

/** Shared media and hangup controls for fullscreen and minimized call surfaces. */
export function useActiveCallControls() {
  const say = useCallText();
  const call = useCallStore((state) => state.call);
  const room = useCallStore((state) => state.room);
  const isMicEnabled = useCallStore((state) => state.isMicEnabled);
  const isCameraEnabled = useCallStore((state) => state.isCameraEnabled);
  const isSpeakerOn = useCallStore((state) => state.isSpeakerOn);

  const toggleMic = useCallback(() => {
    if (!room) return;
    const next = !isMicEnabled;
    void room.localParticipant
      .setMicrophoneEnabled(next)
      .then(() => {
        useCallStore.setState({ isMicEnabled: next });
        applyToggleSuccess("mic", next);
      })
      .catch((error) => {
        // Enable failure: tell the truth and let the notice guide the user.
        // Disable failure: the track may still be live, so never claim muted.
        if (applyToggleFailure("mic", next, error) === null) {
          notifyCall(say("Call failed. Try again."));
        }
      });
  }, [isMicEnabled, room, say]);

  const toggleCamera = useCallback(() => {
    if (!room || !call) return;
    const next = !isCameraEnabled;
    const expectedRoom = room;
    const activeCallId = call.id;
    // Track the in-flight publish explicitly: a voice call's camera stays
    // "unknown" (never attempted), which is actionable, not "connecting".
    useCallStore.setState((state) => ({
      media: { ...state.media, cameraConnecting: next },
    }));
    const ownsStore = () => {
      const latest = useCallStore.getState();
      return latest.room === expectedRoom && latest.call?.id === activeCallId;
    };
    void expectedRoom.localParticipant
      .setCameraEnabled(next)
      .then((publication) => {
        const latest = useCallStore.getState();
        const publishedTrack = publication?.videoTrack ?? null;
        const resolution = resolveCameraToggle({
          next,
          callId: activeCallId,
          expectedRoom,
          currentRoom: latest.room,
          currentCallId: latest.call?.id,
          currentPhase: latest.phase,
          publishedVideoTrack: publishedTrack,
        });
        if (resolution.stale) return;
        // Toggling unpublishes/publishes a new track: video surfaces must
        // follow the publication or keep a stopped frozen frame.
        useCallStore.setState((state) => ({
          isCameraEnabled: resolution.isCameraEnabled,
          localVideoTrack: resolution.hasTrack ? publishedTrack : null,
          media: { ...state.media, cameraConnecting: false },
        }));
        if (next && !resolution.hasTrack) {
          // Enabled but nothing published: the camera is effectively missing.
          setMediaAvailability("camera", "missing");
          notifyCall(say("Call failed. Try again."));
          return;
        }
        if (next) applyToggleSuccess("camera", true);
        // Only a camera that actually published marks the call as video.
        // Never mutate store.call.type here: useLiveKitRoom keys its effect on
        // that value and would reconnect the room mid-call.
        if (resolution.shouldPromoteToVideo) {
          void markCallVideo(activeCallId).then((ok) => {
            if (!ok) notifyCall(say("Could not update call details"));
          });
        }
      })
      .catch((error) => {
        // A stale toggle left the store to a newer room/call: never touch it.
        if (!ownsStore()) return;
        useCallStore.setState((state) => ({
          media: { ...state.media, cameraConnecting: false },
        }));
        // Same rule as the mic: a failed enable is a real cause the notice
        // explains; a failed disable must not claim the camera is off.
        if (applyToggleFailure("camera", next, error) === null) {
          notifyCall(say("Call failed. Try again."));
        }
      });
  }, [call, isCameraEnabled, room, say]);

  const toggleSpeaker = useCallback(() => {
    const next = !isSpeakerOn;
    try {
      // Every remote participant has its own audio element; mute them all.
      for (const member of Object.values(useCallStore.getState().participants)) {
        member.audioTrack?.setVolume(next ? 1 : 0);
      }
      useCallStore.setState({ isSpeakerOn: next });
    } catch {
      notifyCall(say("Call failed. Try again."));
    }
  }, [isSpeakerOn, say]);

  // Guardian round 4 (AUD-003): a failed hangup write is never silently
  // discarded.
  const hangup = useCallback(() => {
    void hangupActiveCall("hangup").then((outcome) => {
      if (outcome === "error") notifyCall(say("Call failed. Try again."));
    });
  }, [say]);

  return { toggleMic, toggleCamera, toggleSpeaker, hangup };
}
