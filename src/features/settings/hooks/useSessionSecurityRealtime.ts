import { useQueryClient } from "@tanstack/react-query";
import { SESSION_REVOKED } from "@/lib/auth";
import { useAuth } from "@/lib/auth-provider";
import { getOrCreateDeviceFingerprint } from "@/lib/devices";
import { useRealtimeChannel } from "@/lib/realtime-react";
import { isRevokedDeviceEvent } from "../lib/realtime";

/** Signs the current device out when another device revokes its session. */
export function useSessionSecurityRealtime(userId?: string | null) {
  const auth = useAuth();
  const uid = userId ?? auth.user?.id ?? "";
  const cache = useQueryClient();

  const handle = (payload: unknown) => {
    void cache.invalidateQueries({ queryKey: ["devices", uid] });
    const fingerprint = getOrCreateDeviceFingerprint();
    if (!fingerprint) return;
    if (
      isRevokedDeviceEvent(
        payload as { eventType?: string; new?: Record<string, unknown> | null },
        fingerprint,
      )
    ) {
      window.dispatchEvent(new Event(SESSION_REVOKED));
    }
  };

  useRealtimeChannel(
    `session-security:${uid}`,
    [
      {
        filter: {
          event: "UPDATE",
          schema: "public",
          table: "devices",
          filter: `user_id=eq.${uid}`,
        },
        handler: handle,
      },
    ],
    {
      enabled: Boolean(uid),
      onRefresh: () => void cache.invalidateQueries({ queryKey: ["devices", uid] }),
    },
  );
}
