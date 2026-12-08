import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { invokeHeartbeatCall } from "../lib/callRpc";
import { useCallStore } from "../stores/callStore";

/** Keeps this client's joined row fresh so the ghost sweep does not drop it
 * while the tab is alive. Background tabs throttle timers (Chrome clamps them
 * after a while), so the server window is 120 s and a returning tab sends one
 * immediately. Stops on leave. */
export function useCallHeartbeat() {
  const phase = useCallStore((state) => state.phase);
  const callId = useCallStore((state) => state.call?.id ?? null);

  useEffect(() => {
    if (phase !== "answered" || !callId) return;
    const send = () => {
      // `.then` is required: supabase-js rpc() is lazy and a bare `void`
      // never attaches the terminal, so the request would never be sent.
      void invokeHeartbeatCall(supabase, callId).then(({ error }) => {
        if (error) console.warn("[calls] heartbeat failed", error.message);
      });
    };
    send();
    const timer = setInterval(send, 15_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") send();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [phase, callId]);
}
