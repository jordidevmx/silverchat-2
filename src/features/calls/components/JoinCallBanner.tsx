import { Phone } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/app/providers/i18n-provider";
import type { ChatDetails } from "@/features/messages/types";
import { useAuth } from "@/lib/auth-provider";
import { useActiveGroupCall } from "../hooks/useActiveGroupCall";
import { useCallText } from "../i18n";
import { joinActiveGroupCall } from "../lib/activeGroupCall";
import { requestCallPermissions } from "../lib/callActions";
import { canJoinCall } from "../lib/groupCall";
import { formatParticipantCount } from "../lib/participantCount";
import { notifyCall, useCallStore } from "../stores/callStore";

/** In-timeline affordance for a group call already in progress. Shown to
 * members who are not in a call; the server enforces the capacity. */
export function JoinCallBanner({ chat }: { chat: ChatDetails }) {
  const say = useCallText();
  const { language } = useI18n();
  const { user } = useAuth();
  const { call } = useActiveGroupCall(chat.id, chat.type);
  const [busy, setBusy] = useState(false);

  if (!call) return null;
  const full = !canJoinCall(call.joinedCount);

  const join = async () => {
    if (busy || full) return;
    setBusy(true);
    // Same L6 rule as every other entry point: ask for the microphone before
    // joining, so a denial gets the permission note instead of a network error.
    const granted = await requestCallPermissions(false);
    if (granted !== "ok") {
      setBusy(false);
      notifyCall(
        say(
          granted === "permission"
            ? "Camera/microphone access is required. Enable it in your browser settings."
            : "Call failed. Try again.",
        ),
      );
      return;
    }
    const result = await joinActiveGroupCall(call.id);
    setBusy(false);
    if (!result.ok) {
      notifyCall(say(result.full ? "Call is full" : "Call failed. Try again."));
      return;
    }
    useCallStore.setState({
      phase: "answered",
      selfId: user?.id ?? null,
      answeredAt: new Date().toISOString(),
      isCameraEnabled: false,
      call: {
        id: call.id,
        chatId: chat.id,
        type: call.type,
        scope: "group",
        title: chat.name,
        roomName: "",
        initiatorId: null,
      },
    });
  };

  return (
    <div className="call-join-banner" role="status">
      <span className="call-join-banner-icon" aria-hidden="true">
        <Phone size={16} />
      </span>
      <span className="call-join-banner-text">
        <strong>{say("Group call")}</strong>
        <span>{formatParticipantCount(call.joinedCount, language)}</span>
      </span>
      <button
        type="button"
        className="call-join-banner-btn"
        disabled={busy || full}
        onClick={() => void join()}
      >
        {full ? say("Call is full") : say("Join call")}
      </button>
    </div>
  );
}
