// Single entry point for starting a call. Every call starts as voice; the
// camera can be enabled later from the in-call controls.
import { useCallback } from "react";
import { useCallText } from "../i18n";
import { reportStartFailure } from "../lib/callStartFeedback";
import { setPendingCall } from "../stores/callStore";
import { useStartCall } from "./useStartCall";

export function useVoiceCallStart() {
  const say = useCallText();
  const startCall = useStartCall();

  const start = useCallback(
    (
      chatId: string,
      options?: {
        onSuccess?: () => void;
        onDismiss?: () => void;
        memberIds?: string[];
        deviceId?: string;
      },
    ) => {
      if (startCall.isPending) return;
      // Remember the call so a media recovery can continue it without losing
      // the chat or the selected members.
      setPendingCall({
        kind: "start",
        chatId,
        type: "voice",
        memberIds: options?.memberIds,
        deviceId: options?.deviceId,
      });
      startCall.mutate(
        {
          chatId,
          type: "voice",
          memberIds: options?.memberIds,
          deviceId: options?.deviceId,
        },
        {
          onSuccess: () => {
            setPendingCall(null);
            options?.onSuccess?.();
          },
          onError: (error) => {
            // A media failure keeps the pending call (the guide resumes it)
            // and dismisses the source picker/profile first: native dialogs
            // must never stack under the recovery guide.
            if (reportStartFailure(error, say)) {
              options?.onDismiss?.();
              return;
            }
            setPendingCall(null);
          },
        },
      );
    },
    [say, startCall],
  );

  return { start, isPending: startCall.isPending };
}
