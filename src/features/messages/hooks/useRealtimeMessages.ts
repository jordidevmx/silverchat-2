import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useAuth } from "@/lib/auth-provider";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { chatRealtimeBindings, createChatRealtimeInvalidator } from "../lib/realtime";

export function useRealtimeMessages(chatId: string, enabled = true) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const cache = useQueryClient();

  const invalidator = useMemo(
    () =>
      createChatRealtimeInvalidator({
        userId,
        chatId,
        cache,
        invalidate: (queryKey) => {
          void cache.invalidateQueries({ queryKey });
        },
      }),
    [cache, chatId, userId],
  );

  useEffect(() => {
    invalidator.activate();
    return () => invalidator.dispose();
  }, [invalidator]);

  const bindings = useMemo(
    () =>
      chatRealtimeBindings({
        userId,
        chatId,
        onRefresh: invalidator.refresh,
        onVisibleRefresh: invalidator.refreshVisible,
      }),
    [chatId, invalidator, userId],
  );

  useRealtimeChannel(`conversation:${userId}:${chatId}`, bindings, {
    enabled: enabled && Boolean(userId),
    onRefresh: invalidator.refresh,
    refreshOnResume: true,
  });
}
