import {
  AlertTriangle,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { cameraControlState } from "../lib/cameraPromotion";
import { isMediaFailure } from "../lib/mediaAccess";
import { openMediaHelp } from "../stores/callStore";
import type { MediaAvailability } from "../types";

function CallRoundButton({
  label,
  active,
  danger,
  warning,
  ariaDisabled,
  control,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  danger?: boolean;
  warning?: boolean;
  ariaDisabled?: boolean;
  control?: "mic" | "camera";
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        aria-disabled={ariaDisabled || undefined}
        data-call-media-control={control}
        onClick={onClick}
        className={cn(
          "relative grid size-16 cursor-pointer place-items-center rounded-full text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          danger
            ? "bg-destructive hover:bg-destructive/90"
            : warning
              ? "bg-destructive/80 hover:bg-destructive"
              : active
                ? "bg-white/10 hover:bg-white/20"
                : "bg-white/25 hover:bg-white/35",
          ariaDisabled && "cursor-default opacity-60",
        )}
      >
        {children}
        {warning && (
          <span className="call-control-warning" aria-hidden="true">
            <AlertTriangle size={12} />
          </span>
        )}
      </button>
      <span className="text-xs text-white/60">{label}</span>
    </div>
  );
}

export interface CallControlState {
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  isSpeakerOn: boolean;
  /** "unknown" while the room is still publishing; a failure is actionable. */
  micAvailability: MediaAvailability;
  cameraAvailability: MediaAvailability;
  /** True only while a camera publish/toggle is in flight. */
  cameraConnecting: boolean;
}

export function CallControls({
  state,
  onToggleMic,
  onToggleSpeaker,
  onToggleCamera,
  onHangup,
  labels,
}: {
  state: CallControlState;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onToggleCamera: () => void;
  onHangup: () => void;
  labels: {
    mute: string;
    unmute: string;
    speakerOn: string;
    speakerOff: string;
    cameraOn: string;
    cameraOff: string;
    micBlocked: string;
    micSilent: string;
    cameraBlocked: string;
    micPending: string;
    cameraPending: string;
    hangup: string;
  };
}) {
  const micPending = state.micAvailability === "unknown";
  const micSilent = state.micAvailability === "silent";
  const micBlocked = isMediaFailure(state.micAvailability);
  const cameraStatus = cameraControlState(state.cameraAvailability, state.cameraConnecting);
  const cameraPending = cameraStatus === "pending";
  const cameraBlocked = cameraStatus === "blocked";

  return (
    <div className="flex items-center gap-4">
      <CallRoundButton
        label={
          micPending
            ? labels.micPending
            : micSilent
              ? labels.micSilent
              : micBlocked
                ? labels.micBlocked
                : state.isMicEnabled
                  ? labels.mute
                  : labels.unmute
        }
        active={micPending || micBlocked ? undefined : !state.isMicEnabled}
        warning={micBlocked}
        ariaDisabled={micPending}
        control="mic"
        onClick={micPending ? () => {} : micBlocked ? () => openMediaHelp("mic") : onToggleMic}
      >
        {state.isMicEnabled && !micPending && !micBlocked ? (
          <Mic size={24} />
        ) : (
          <MicOff size={24} />
        )}
      </CallRoundButton>
      <CallRoundButton
        label={state.isSpeakerOn ? labels.speakerOn : labels.speakerOff}
        active={!state.isSpeakerOn}
        onClick={onToggleSpeaker}
      >
        {state.isSpeakerOn ? <Volume2 size={24} /> : <VolumeX size={24} />}
      </CallRoundButton>
      <CallRoundButton
        label={
          cameraPending
            ? labels.cameraPending
            : cameraBlocked
              ? labels.cameraBlocked
              : state.isCameraEnabled
                ? labels.cameraOff
                : labels.cameraOn
        }
        active={cameraPending || cameraBlocked ? undefined : !state.isCameraEnabled}
        warning={cameraBlocked}
        ariaDisabled={cameraPending}
        control="camera"
        onClick={
          cameraPending ? () => {} : cameraBlocked ? () => openMediaHelp("camera") : onToggleCamera
        }
      >
        {state.isCameraEnabled && !cameraPending && !cameraBlocked ? (
          <Video size={24} />
        ) : (
          <VideoOff size={24} />
        )}
      </CallRoundButton>
      <CallRoundButton label={labels.hangup} danger onClick={onHangup}>
        <PhoneOff size={24} />
      </CallRoundButton>
    </div>
  );
}
