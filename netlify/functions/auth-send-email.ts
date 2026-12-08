import { createEmailProvider } from "../../server/email/providers/index.ts";
import { handleSupabaseSendEmailHook } from "../../server/email/supabase-hook.ts";
import type { Locale } from "../../server/email/types.ts";
import { isSupportedLanguage } from "../../src/lib/language-registry.ts";
import { adminClient, required } from "./_lib/supabase-admin.ts";

export default async function handler(req: Request): Promise<Response> {
  return handleSupabaseSendEmailHook(req, {
    hookSecret: required("SEND_EMAIL_HOOK_SECRET"),
    siteUrl: required("SITE_URL"),
    provider: createEmailProvider(process.env),
    resolveUserLocale: async (userId: string): Promise<Locale | null> => {
      const { data, error } = await adminClient()
        .from("user_settings")
        .select("language")
        .eq("user_id", userId)
        .maybeSingle();
      if (error || !data) return null;
      return isSupportedLanguage(data.language) ? data.language : null;
    },
  });
}
