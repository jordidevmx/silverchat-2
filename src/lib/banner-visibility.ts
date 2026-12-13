function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/**
 * PWA banners belong to the signed-in app shell. They stay visible from login
 * onward, including the chats home, and never interrupt the public landing,
 * auth flows or first-run onboarding.
 */
export function shouldHidePwaBanner(pathname: string): boolean {
  const path = normalizePath(pathname);
  return (
    path === "/" ||
    path === "/auth" ||
    path.startsWith("/auth/") ||
    path === "/onboarding" ||
    path.startsWith("/onboarding/")
  );
}
