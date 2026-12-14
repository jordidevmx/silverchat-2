// Predial recovery: the failed start/join is resumed once the user fixes the
// device, so the selected chat and members are never lost.
import { useId } from "react";
import { Modal } from "@/components/ui/modal";
import { useAuth } from "@/lib/auth-provider";
import { useVoiceCallStart } from "../hooks/useVoiceCallStart";
import { useCallText } from "../i18n";
import { enterJoinedGroupCall, joinActiveGroupCall } from "../lib/activeGroupCall";
import type { MediaRepairOutcome } from "../lib/mediaRepair";
import { pendingStartDevice, pendingStartType } from "../lib/pendingCall";
import { closeMediaHelp, notifyCall, setPendingCall, useCallStore } from "../stores/callStore";
import { CallMediaGuide } from "./CallMediaGuide";

export function PendingCallResume() {
  const say = useCallText();
  const { user } = useAuth();
  const pending = useCallStore((state) => state.pendingCall);
  const help = useCallStore((state) => state.media.help);
  const phase = useCallStore((state) => state.phase);
  const { start } = useVoiceCallStart();
  const headingId = useId();

  if (phase !== "idle" || !pending || !help) return null;

  const close = () => {
    setPendingCall(null);
    closeMediaHelp();
  };

  const resolved = (outcome?: Extract<MediaRepairOutcome, { kind: "fixed" }>) => {
    closeMediaHelp();
    if (pending.kind === "start") {
      start(pending.chatId, {
        memberIds: pending.memberIds,
        deviceId: pendingStartDevice(pending, outcome),
        type: pendingStartType(pending, outcome),
        // The repair proved the device works; never re-open the consent card
        // (browsers without a queryable permission state would loop forever).
        consented: true,
      });
      return;
    }
    void joinActiveGroupCall(pending.callId).then((joined) => {
      if (!joined.ok) {
        notifyCall(say(joined.full ? "Call is full" : "Call failed. Try again."));
        setPendingCall(null);
        return;
      }
      enterJoinedGroupCall({
        id: pending.callId,
        chatId: pending.chatId,
        type: pending.type,
        title: pending.title,
        userId: user?.id ?? null,
      });
    });
  };

  return (
    <Modal
      title={say(help.device === "mic" ? "Microphone access" : "Camera access")}
      labelledBy={headingId}
      onClose={close}
    >
      <CallMediaGuide
        device={help.device}
        inCall={false}
        consent={help.mode === "consent"}
        onResolved={resolved}
        onClose={close}
        headingId={headingId}
      />
    </Modal>
  );
}
