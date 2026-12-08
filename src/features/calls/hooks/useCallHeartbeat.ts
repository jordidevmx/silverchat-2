import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { invokeHeartbeatCall } from "../lib/callRpc";
import { useCallStore } from "../stores/callStore";

/** Keeps this client's joined row fresh so the 45 s ghost sweep does not drop
 * it when the tab is alive but idle. Stops on leave. */
export function useCallHeartbeat() {
  const phase = useCallStore((state) => state.phase);
  const callId = useCallStore((state) => state.call?.id ?? null);

  useEffect(() => {
    if (phase !== "answered" || !callId) return;
    const send = () => {
      void invokeHeartbeatCall(supabase, callId);
    };
    send();
    const timer = setInterval(send, 15_000);
    return () => clearInterval(timer);
  }, [phase, callId]);
}
