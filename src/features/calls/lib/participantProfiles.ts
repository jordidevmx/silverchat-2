// Pure profile-tile helpers. The Supabase fetch lives in the hook so this
// module stays dependency-free and unit-testable without the app aliases.

export interface ProfileHolder {
  profile: unknown | null;
}

/** Identities whose profile has not arrived yet. Sorted so the effect key is
 * stable across renders that carry the same set. */
export function missingProfileIds(participants: Record<string, ProfileHolder>): string[] {
  return Object.keys(participants)
    .filter((id) => !participants[id]?.profile)
    .sort();
}
