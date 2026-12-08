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
    const unsubscribe = subscribeToActiveCall(chatId, reload);
    // Later joins only touch call_participants, so the call row does not
    // change; a light poll keeps the count and the "full" state honest.
    const timer = setInterval(reload, 10_000);
    return () => {
      disposed = true;
      clearInterval(timer);
      unsubscribe();
    };
  }, [chatId, enabled]);

  return { call: enabled ? call : null };
}
