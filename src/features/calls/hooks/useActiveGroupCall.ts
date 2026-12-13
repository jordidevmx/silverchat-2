import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-provider";
import {
  type ActiveChatCall,
  fetchActiveCallInChat,
  subscribeToActiveCall,
} from "../lib/activeGroupCall";
import { shouldShowJoinBanner } from "../lib/groupCall";
import { useCallStore } from "../stores/callStore";

/** Tracks the active call of a group chat so the timeline can offer "join".
 * Returns null for direct chats and while this client is already in a call. */
export function useActiveGroupCall(chatId: string | undefined, chatType: string) {
  const { user, mfaRequired } = useAuth();
  const phase = useCallStore((state) => state.phase);
  const [call, setCall] = useState<ActiveChatCall | null>(null);
  const enabled =
    Boolean(chatId && user && !mfaRequired) && shouldShowJoinBanner({ chatType, phase });

  useEffect(() => {
    if (!chatId || !enabled) {
      setCall(null);
      return;
    }
    let disposed = false;
    const reload = () => {
      void fetchActiveCallInChat(chatId).then((next) => {
        if (!disposed) setCall(next);
      });
    };
    reload();
    // The subscription also watches call_participants, so later joins update
    // the count and the "full" state without polling.
    const unsubscribe = subscribeToActiveCall(chatId, reload);
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [chatId, enabled]);

  return { call: enabled ? call : null };
}
