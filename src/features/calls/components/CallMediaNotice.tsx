// Persistent, honest in-call media status. Unlike the call note, this never
// auto-dismisses: while it is visible the user is not being heard/seen.
import { AlertTriangle } from "lucide-react";
import { useCallText } from "../i18n";
import { isMediaFailure } from "../lib/mediaAccess";
import { mediaCauseTitle } from "../lib/mediaGuideSteps";
import { openMediaHelp, useCallStore } from "../stores/callStore";
import type { MediaDevice } from "../types";

export function CallMediaNotice() {
  const say = useCallText();
  const phase = useCallStore((state) => state.phase);
  const media = useCallStore((state) => state.media);

  if (phase !== "answered") return null;
  const micFailing = isMediaFailure(media.mic);
  const cameraFailing = isMediaFailure(media.camera);
  if (!micFailing && !cameraFailing) return null;

  const device: MediaDevice = micFailing ? "mic" : "camera";
  const cause = device === "mic" ? media.mic : media.camera;
  const causeSource = mediaCauseTitle(cause, device);

  return (
    <div role="alert" className="call-media-notice" data-device={device}>
      <AlertTriangle size={16} aria-hidden="true" className="call-media-notice-icon" />
      <span className="call-media-notice-copy">
        <strong>{say(device === "mic" ? "No one can hear you" : "They can't see you")}</strong>
        {causeSource && <span>{say(causeSource)}</span>}
      </span>
      <button
        type="button"
        className="call-media-notice-action"
        onClick={() => openMediaHelp(device)}
      >
        {say("Fix it")}
      </button>
    </div>
  );
}
