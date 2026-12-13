const AUTH_SYNC_CHANNEL = "silverchat:auth";

export interface AuthSyncMessage {
  type: "signed-in";
}

export function isAuthSyncMessage(value: unknown): value is AuthSyncMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "signed-in"
  );
}

function supportsBroadcastChannel() {
  return typeof BroadcastChannel !== "undefined";
}

/**
 * Tell other windows of this browser profile that a session now exists.
 * The message carries no credentials: receivers only revalidate the existing
 * server-side session cookie through the regular refresh endpoint.
 */
export function publishSignedIn(): void {
  if (!supportsBroadcastChannel()) return;
  const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
  try {
    channel.postMessage({ type: "signed-in" } satisfies AuthSyncMessage);
  } finally {
    channel.close();
  }
}

/** Subscribe to sign-in handoffs. Returns a cleanup function. */
export function subscribeToSignedIn(listener: () => void): () => void {
  if (!supportsBroadcastChannel()) return () => {};
  const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
  const onMessage = (event: MessageEvent) => {
    if (isAuthSyncMessage(event.data)) listener();
  };
  channel.addEventListener("message", onMessage);
  return () => {
    channel.removeEventListener("message", onMessage);
    channel.close();
  };
}
