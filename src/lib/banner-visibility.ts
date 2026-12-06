function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/**
 * Floating prompts and update banners must not cover the first-run onboarding
 * or the chat home. Every other route keeps them.
 */
export function shouldHideFloatingBanner(pathname: string): boolean {
  const path = normalizePath(pathname);
  return (
    path === "/" || path === "/chats" || path === "/onboarding" || path.startsWith("/onboarding/")
  );
}
