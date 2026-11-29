import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { getSessionSnapshot, subscribeSession } from "@/lib/auth";
import { useAuth } from "@/lib/auth-provider";
import { supabase } from "@/lib/supabase";
import {
  type Assurance,
  deriveSecuritySummary,
  factorSignatureOf,
  factorStateOf,
  securitySummaryKey,
} from "./securitySummary";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function useSecuritySummary() {
  const { user } = useAuth();
  // The provider hydrates auth.user after refreshSession resolves; observing the
  // session snapshot keeps assurance current and the derived key handles the
  // later factor arrival without an invalidation race.
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
  const factors = user?.factors;
  const factorSignature = factorSignatureOf(factors);
  const assurance: Assurance = session?.aal === "aal2" ? "aal2" : "insufficient";

  return useQuery({
    queryKey: securitySummaryKey(user?.id, factorSignature, assurance),
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      if (!user) throw new Error("Not authenticated");
      const factorsState = factorStateOf(factors);

      let backupCount: number | null = null;
      if (factorsState === "verified" && assurance === "aal2") {
        const backup = await supabase
          .from("two_factor_backup_codes")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .is("used_at", null);
        if (backup.error) throw backup.error;
        // A missing exact total is unavailable evidence, never a partial row length.
        backupCount = backup.count;
      }

      // Fetch devices independently of 2FA setup state so authorized no-2FA
      // accounts keep their count. Trust is decided by the derived summary from
      // the complete RLS contract (ownership AND restrictive MFA assurance),
      // never by assuming an omitted factor list means no server-side factor.
      const cutoff = new Date(Date.now() - THIRTY_DAYS_MS).toISOString();
      const devices = await supabase
        .from("devices")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gt("last_active_at", cutoff);
      if (devices.error) throw devices.error;

      return deriveSecuritySummary({
        factorsState,
        assurance,
        backupCount,
        deviceCount: devices.count,
      });
    },
  });
}
