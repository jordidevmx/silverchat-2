import { useEffect, useRef, useState } from "react";
import {
  createRealtimeController,
  type RealtimeBinding,
  type RealtimeClientLike,
  realtimeEntropy,
  shouldRecreateRealtimeChannel,
  shouldRefreshOnResume,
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
  options: { enabled?: boolean; onRefresh?: () => void; refreshOnResume?: boolean } = {},
) {
  const [status, setStatus] = useState("idle");
  const [generation, setGeneration] = useState(0);
  const statusRef = useRef("idle");
  const refreshRef = useRef(options.onRefresh);
  refreshRef.current = options.onRefresh;
  // A resume recreates the controller, whose first SUBSCRIBED is intentionally
  // silent. Remember to refresh once that replacement joins.
  const refreshAfterResume = useRef(false);
  // A visible tab that lost events while hidden still reports SUBSCRIBED, so
  // remember how long it was hidden and catch up once on the way back.
  const refreshOnResume = useRef(options.refreshOnResume === true);
  refreshOnResume.current = options.refreshOnResume === true;
  const hiddenSince = useRef<number | null>(null);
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
      const visibility = typeof document === "undefined" ? "visible" : document.visibilityState;
      if (visibility === "hidden") {
        if (hiddenSince.current === null) hiddenSince.current = Date.now();
        return;
      }
      const online = typeof navigator === "undefined" ? true : navigator.onLine;
      if (shouldRecreateRealtimeChannel(statusRef.current, visibility, online)) {
        refreshAfterResume.current = true;
        hiddenSince.current = null;
        setGeneration((value) => value + 1);
        return;
      }
      const socket = supabase.realtime as unknown as RealtimeSocket;
      if (socket.isConnected?.() === false) {
        refreshAfterResume.current = true;
        hiddenSince.current = null;
        socket.connect();
        return;
      }
      const since = hiddenSince.current;
      hiddenSince.current = null;
      const hiddenMs = since === null ? Number.POSITIVE_INFINITY : Date.now() - since;
      if (
        refreshOnResume.current &&
        shouldRefreshOnResume(statusRef.current, visibility, online, hiddenMs)
      ) {
        refreshRef.current?.();
      }
    };

    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
      hiddenSince.current = null;
      controller.dispose();
      statusRef.current = "idle";
      setStatus("idle");
    };
  }, [baseTopic, bindingsKey, enabled, generation]);

  return status;
}
