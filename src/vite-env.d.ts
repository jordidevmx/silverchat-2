/// <reference types="vite/client" />

// Browser-safe env vars only (real values in .env.local, gitignored).
// VITE_SUPABASE_PUBLISHABLE_KEY is safe to expose only because RLS is enabled (Prompt #4).
interface ImportMetaEnv {
  readonly VITE_APP_VERSION: string;
  readonly VITE_TURNSTILE_SITE_KEY: string;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_VAPID_PUBLIC_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
