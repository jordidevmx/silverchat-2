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

/** Opens a supervised channel with all bindings and removes it on dispose. */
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
  let latest: RealtimeChannelLike | null = null;
  const controller = startRealtimeChannel({
    open: () => {
      if (latest) {
        const previous = latest;
        latest = null;
        void options.client.removeChannel(previous);
      }
      const channel = options.client.channel(
        uniqueChannelTopic(options.baseTopic, options.entropy),
      );
      for (const binding of options.bindings) {
        channel.on("postgres_changes", binding.filter, binding.handler);
      }
      latest = channel;
      return channel;
    },
    onStatus: options.onStatus,
    onRefresh: options.onRefresh,
    schedule: options.schedule,
    cancel: options.cancel,
  });
  return {
    getStatus: controller.getStatus,
    dispose: () => {
      controller.dispose();
      if (latest) {
        const target = latest;
        latest = null;
        void options.client.removeChannel(target);
      }
    },
  };
}

/**
 * Opens a channel and re-opens it with bounded backoff whenever the server
 * closes it. The first SUBSCRIBED is silent; a reconnect refreshes once.
 */
export function startRealtimeChannel(options: StartRealtimeChannelOptions): RealtimeController {
  const schedule =
    options.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms) as unknown);
  const cancel =
    options.cancel ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));

  let state = initialRealtimeRefreshState;
  let status = "idle";
  let attempt = 0;
  let disposed = false;
  let current: RealtimeChannelLike | null = null;
  let timer: unknown = null;

  const open = () => {
    if (disposed) return;
    const channel = options.open();
    current = channel;
    channel.subscribe((next) => {
      if (disposed) return;
      status = next;
      options.onStatus?.(next);
      const step = advanceRealtimeRefreshState(state, next);
      state = step.state;
      if (step.refresh) options.onRefresh?.();
      if (next === "SUBSCRIBED") attempt = 0;
      if (!shouldRetryRealtimeStatus(next)) return;
      const delay = nextRealtimeRetryDelay(attempt);
      attempt += 1;
      options.onRetry?.(attempt, delay);
      timer = schedule(() => {
        timer = null;
        void current?.unsubscribe?.();
        open();
      }, delay);
    });
  };

  open();

  return {
    getStatus: () => status,
    dispose: () => {
      disposed = true;
      if (timer !== null) cancel(timer);
      timer = null;
      void current?.unsubscribe?.();
    },
  };
}
