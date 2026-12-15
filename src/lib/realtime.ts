// Framework-free Realtime supervision. The React wrapper lives in
// realtime-react.ts so this module stays importable from Node tests.

export interface RealtimeChannelLike {
  on: (...args: unknown[]) => RealtimeChannelLike;
  subscribe: (handler: (status: string, error?: Error) => void) => unknown;
  unsubscribe?: () => Promise<unknown> | unknown;
}

export interface RealtimeRefreshState {
  subscribedOnce: boolean;
  needsRefresh: boolean;
}

export const initialRealtimeRefreshState: RealtimeRefreshState = {
  subscribedOnce: false,
  needsRefresh: false,
};

export function realtimeEntropy(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

export function uniqueChannelTopic(base: string, entropy: string): string {
  return `${base.trim()}:${entropy}`;
}

export function shouldRetryRealtimeStatus(status: string): boolean {
  return status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED";
}

export function shouldRecreateRealtimeChannel(
  status: string,
  visibilityState: string,
  online: boolean,
): boolean {
  return visibilityState === "visible" && online && status !== "SUBSCRIBED";
}

/** A background tab can lose events while its socket still reports SUBSCRIBED. */
export const MIN_HIDDEN_FOR_RESUME_REFRESH_MS = 2000;

export function shouldRefreshOnResume(
  status: string,
  visibilityState: string,
  online: boolean,
  hiddenMs: number,
): boolean {
  return (
    status === "SUBSCRIBED" &&
    visibilityState === "visible" &&
    online &&
    Number.isFinite(hiddenMs) &&
    hiddenMs >= MIN_HIDDEN_FOR_RESUME_REFRESH_MS
  );
}

export function nextRealtimeRetryDelay(attempt: number): number {
  const normalized = Math.max(0, Math.floor(attempt));
  return Math.min(30_000, 1_000 * 2 ** normalized);
}

export function advanceRealtimeRefreshState(
  state: RealtimeRefreshState,
  status: string,
): { state: RealtimeRefreshState; refresh: boolean } {
  if (status === "SUBSCRIBED") {
    if (state.needsRefresh) {
      return { state: { subscribedOnce: true, needsRefresh: false }, refresh: true };
    }
    if (!state.subscribedOnce) {
      return { state: { subscribedOnce: true, needsRefresh: false }, refresh: false };
    }
    return { state, refresh: false };
  }
  if (shouldRetryRealtimeStatus(status)) {
    return { state: { ...state, needsRefresh: true }, refresh: false };
  }
  return { state, refresh: false };
}

export function shouldRefreshAfterSubscribe(
  previousStatus: string,
  status: string,
  hasSubscribed: boolean,
): boolean {
  return status === "SUBSCRIBED" && hasSubscribed && previousStatus !== "SUBSCRIBED";
}

export interface StartRealtimeChannelOptions {
  open: () => RealtimeChannelLike;
  close?: (channel: RealtimeChannelLike) => void;
  onStatus?: (status: string) => void;
  onRefresh?: () => void;
  onRetry?: (attempt: number, delayMs: number) => void;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

export interface RealtimeController {
  getStatus: () => string;
  dispose: () => void;
}

export interface RealtimeBinding {
  filter: { event: string; schema: string; table: string; filter?: string };
  handler: (payload: unknown) => void;
}

export interface RealtimeClientLike {
  channel(topic: string): RealtimeChannelLike;
  removeChannel(channel: RealtimeChannelLike): Promise<unknown> | unknown;
}

/**
 * Opens a supervised channel with all bindings and removes it on dispose.
 *
 * Every open uses a fresh topic suffix. `realtime-js` may keep a leaving
 * channel in its registry until the server acknowledges the leave, so reusing
 * the same topic can hand back the already-closed instance.
 */
export function createRealtimeController(options: {
  client: RealtimeClientLike;
  baseTopic: string;
  entropy: string;
  bindings: RealtimeBinding[];
  onStatus?: (status: string) => void;
  onRefresh?: () => void;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}): RealtimeController {
  let opens = 0;
  return startRealtimeChannel({
    open: () => {
      const channel = options.client.channel(
        uniqueChannelTopic(options.baseTopic, `${options.entropy}:${opens++}`),
      );
      for (const binding of options.bindings) {
        channel.on("postgres_changes", binding.filter, binding.handler);
      }
      return channel;
    },
    close: (channel) => {
      void options.client.removeChannel(channel);
    },
    onStatus: options.onStatus,
    onRefresh: options.onRefresh,
    schedule: options.schedule,
    cancel: options.cancel,
  });
}

/**
 * Opens a channel and re-opens it with bounded backoff whenever the server
 * closes it. The first SUBSCRIBED is silent; a reconnect refreshes once.
 *
 * Closing a channel emits CLOSED from realtime-js, so every open owns a
 * generation: statuses from a replaced channel are ignored, and a planned
 * close can never schedule another retry.
 */
export function startRealtimeChannel(options: StartRealtimeChannelOptions): RealtimeController {
  const schedule =
    options.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms) as unknown);
  const cancel =
    options.cancel ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const close =
    options.close ??
    ((channel: RealtimeChannelLike) => {
      void channel.unsubscribe?.();
    });

  let state = initialRealtimeRefreshState;
  let status = "idle";
  let attempt = 0;
  let disposed = false;
  let current: RealtimeChannelLike | null = null;
  let timer: unknown = null;
  let generation = 0;

  const cancelPending = () => {
    if (timer === null) return;
    cancel(timer);
    timer = null;
  };

  const open = () => {
    if (disposed) return;
    const openGeneration = ++generation;
    const previous = current;
    const channel = options.open();
    current = channel;
    channel.subscribe((next) => {
      // A replaced channel can report CLOSED long after its successor opened.
      if (disposed || openGeneration !== generation) return;
      status = next;
      options.onStatus?.(next);
      const step = advanceRealtimeRefreshState(state, next);
      state = step.state;
      if (step.refresh) options.onRefresh?.();
      if (next === "SUBSCRIBED") {
        attempt = 0;
        cancelPending();
        return;
      }
      if (!shouldRetryRealtimeStatus(next)) return;
      // Replace any pending retry so duplicated close/error statuses for the
      // same channel cannot multiply timers.
      cancelPending();
      const delay = nextRealtimeRetryDelay(attempt);
      attempt += 1;
      options.onRetry?.(attempt, delay);
      timer = schedule(() => {
        timer = null;
        if (disposed || openGeneration !== generation) return;
        open();
      }, delay);
    });
    if (previous && previous !== channel) close(previous);
  };

  open();

  return {
    getStatus: () => status,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      generation += 1;
      cancelPending();
      const target = current;
      current = null;
      if (target) close(target);
    },
  };
}
