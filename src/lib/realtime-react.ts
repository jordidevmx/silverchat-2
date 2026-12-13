import { useEffect, useRef, useState } from "react";
import {
  createRealtimeController,
  type RealtimeBinding,
  type RealtimeClientLike,
  realtimeEntropy,
  shouldRecreateRealtimeChannel,
} from "./realtime";
import { supabase } from "./supabase";

interface RealtimeSocket {
  isConnected?: () => boolean;
  connect: () => void;
}

/**
 * Owns one supervised Realtime channel for a component. The base topic is
 * suffixed per mount so a closing channel can never be reused by the next one.
 */
export function useRealtimeChannel(
  baseTopic: string,
  bindings: RealtimeBinding[],
  options: { enabled?: boolean; onRefresh?: () => void } = {},
) {
  const [status, setStatus] = useState("idle");
  const [generation, setGeneration] = useState(0);
  const statusRef = useRef("idle");
  const refreshRef = useRef(options.onRefresh);
  refreshRef.current = options.onRefresh;
  // A resume recreates the controller, whose first SUBSCRIBED is intentionally
  // silent. Remember to refresh once that replacement joins.
  const refreshAfterResume = useRef(false);
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;
  const bindingsKey = JSON.stringify(bindings.map((binding) => binding.filter));
  const enabled = options.enabled !== false;

  // biome-ignore lint/correctness/useExhaustiveDependencies: bindingsKey and generation are restart triggers, not values the effect body reads.
  useEffect(() => {
    if (!enabled) return;
    const controller = createRealtimeController({
      client: supabase.realtime as unknown as RealtimeClientLike,
      baseTopic,
      entropy: realtimeEntropy(),
      bindings: bindingsRef.current,
      onStatus: (next) => {
        statusRef.current = next;
        setStatus(next);
        if (next === "SUBSCRIBED" && refreshAfterResume.current) {
          refreshAfterResume.current = false;
          refreshRef.current?.();
        }
      },
      onRefresh: () => refreshRef.current?.(),
    });

    const resume = () => {
      const online = typeof navigator === "undefined" ? true : navigator.onLine;
      if (
        shouldRecreateRealtimeChannel(
          statusRef.current,
          typeof document === "undefined" ? "visible" : document.visibilityState,
          online,
        )
      ) {
        refreshAfterResume.current = true;
        setGeneration((value) => value + 1);
        return;
      }
      const socket = supabase.realtime as unknown as RealtimeSocket;
      if (socket.isConnected?.() === false) {
        refreshAfterResume.current = true;
        socket.connect();
      }
    };

    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
      controller.dispose();
      statusRef.current = "idle";
      setStatus("idle");
    };
  }, [baseTopic, bindingsKey, enabled, generation]);

  return status;
}
