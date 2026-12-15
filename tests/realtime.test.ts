import assert from "node:assert/strict";
import test from "node:test";
import {
  isDeviceRevocationEvent,
  userEventInvalidations,
} from "../src/features/settings/lib/userEvents.ts";
import {
  advanceRealtimeRefreshState,
  createRealtimeController,
  initialRealtimeRefreshState,
  nextRealtimeRetryDelay,
  type RealtimeChannelLike,
  shouldRecreateRealtimeChannel,
  shouldRefreshAfterSubscribe,
  shouldRefreshOnResume,
  shouldRetryRealtimeStatus,
  startRealtimeChannel,
  uniqueChannelTopic,
} from "../src/lib/realtime.ts";
import {
  SESSION_EXPIRED,
  SESSION_REVOKED,
  sessionEventForAuthError,
} from "../src/lib/session-events.ts";

test("uniqueChannelTopic keeps the base and appends per-subscription entropy", () => {
  assert.equal(uniqueChannelTopic("chats-list:user-1", "abc"), "chats-list:user-1:abc");
  assert.notEqual(
    uniqueChannelTopic("chats-list:user-1", "one"),
    uniqueChannelTopic("chats-list:user-1", "two"),
  );
  assert.equal(uniqueChannelTopic("  ", "abc"), ":abc");
});

test("retryable statuses are the disconnected channel states only", () => {
  for (const status of ["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"]) {
    assert.equal(shouldRetryRealtimeStatus(status), true, status);
  }
  for (const status of ["SUBSCRIBED", "JOINING", "idle"]) {
    assert.equal(shouldRetryRealtimeStatus(status), false, status);
  }
});

test("resume only recreates a channel that is not subscribed", () => {
  assert.equal(shouldRecreateRealtimeChannel("CLOSED", "visible", true), true);
  assert.equal(shouldRecreateRealtimeChannel("CHANNEL_ERROR", "visible", true), true);
  assert.equal(shouldRecreateRealtimeChannel("SUBSCRIBED", "visible", true), false);
  assert.equal(shouldRecreateRealtimeChannel("CLOSED", "hidden", true), false);
  assert.equal(shouldRecreateRealtimeChannel("CLOSED", "visible", false), false);
});

test("a resume refreshes only a healthy channel that was hidden long enough", () => {
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "visible", true, 2000), true);
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "visible", true, 60_000), true);
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "visible", true, 1999), false);
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "hidden", true, 60_000), false);
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "visible", false, 60_000), false);
  assert.equal(shouldRefreshOnResume("CHANNEL_ERROR", "visible", true, 60_000), false);
  assert.equal(shouldRefreshOnResume("idle", "visible", true, 60_000), false);
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "visible", true, Number.NaN), false);
  assert.equal(shouldRefreshOnResume("SUBSCRIBED", "visible", true, -1), false);
});

test("retry delays grow exponentially and stop at thirty seconds", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map(nextRealtimeRetryDelay),
    [1000, 2000, 4000, 8000, 16000, 30000, 30000],
  );
  assert.equal(nextRealtimeRetryDelay(-1), 1000);
});

test("the first subscribe is silent and a reconnect refreshes once", () => {
  let step = advanceRealtimeRefreshState(initialRealtimeRefreshState, "SUBSCRIBED");
  assert.equal(step.refresh, false);
  step = advanceRealtimeRefreshState(step.state, "CHANNEL_ERROR");
  assert.equal(step.refresh, false);
  step = advanceRealtimeRefreshState(step.state, "SUBSCRIBED");
  assert.equal(step.refresh, true);
  step = advanceRealtimeRefreshState(step.state, "SUBSCRIBED");
  assert.equal(step.refresh, false);
});

test("a status transition helper mirrors the tracker for a single step", () => {
  assert.equal(shouldRefreshAfterSubscribe("CHANNEL_ERROR", "SUBSCRIBED", true), true);
  assert.equal(shouldRefreshAfterSubscribe("SUBSCRIBED", "SUBSCRIBED", true), false);
  assert.equal(shouldRefreshAfterSubscribe("CHANNEL_ERROR", "SUBSCRIBED", false), false);
  assert.equal(shouldRefreshAfterSubscribe("SUBSCRIBED", "CHANNEL_ERROR", true), false);
});

test("a dropped channel is reopened once and planned closes never schedule retries", () => {
  const scheduled = new Map<number, { fn: () => void; ms: number }>();
  let nextTimer = 1;
  let status = "";
  let refreshes = 0;
  const opened: {
    handler: ((next: string) => void) | null;
    closed: boolean;
  }[] = [];

  const makeChannel = (): RealtimeChannelLike => {
    const state: { handler: ((next: string) => void) | null; closed: boolean } = {
      handler: null,
      closed: false,
    };
    opened.push(state);
    const channel: RealtimeChannelLike = {
      on: () => channel,
      subscribe: (handler) => {
        state.handler = handler;
      },
      unsubscribe: () => {
        state.closed = true;
        // realtime-js announces a planned leave as CLOSED.
        state.handler?.("CLOSED");
        return Promise.resolve();
      },
    };
    return channel;
  };

  const controller = startRealtimeChannel({
    open: makeChannel,
    onStatus: (next) => {
      status = next;
    },
    onRefresh: () => {
      refreshes++;
    },
    schedule: (fn, ms) => {
      const id = nextTimer++;
      scheduled.set(id, { fn, ms });
      return id;
    },
    cancel: (timer) => {
      scheduled.delete(timer as number);
    },
  });

  const runNextRetry = () => {
    const entry = scheduled.entries().next().value;
    assert.ok(entry, "expected a scheduled retry");
    scheduled.delete(entry[0]);
    entry[1].fn();
  };

  opened[0]?.handler?.("SUBSCRIBED");
  assert.equal(status, "SUBSCRIBED");
  assert.equal(refreshes, 0);

  opened[0]?.handler?.("CHANNEL_ERROR");
  assert.equal(scheduled.size, 1);
  assert.equal([...scheduled.values()][0]?.ms, 1000);

  // A duplicate close/error must replace the pending retry, not stack another.
  opened[0]?.handler?.("CLOSED");
  assert.equal(scheduled.size, 1);

  runNextRetry();
  assert.equal(opened.length, 2);
  assert.equal(opened[0]?.closed, true);
  // Closing the previous channel emitted CLOSED, but it was ignored.
  assert.equal(scheduled.size, 0);

  opened[1]?.handler?.("SUBSCRIBED");
  assert.equal(refreshes, 1);
  assert.equal(scheduled.size, 0);

  opened[1]?.handler?.("CLOSED");
  assert.equal(scheduled.size, 1);
  runNextRetry();
  assert.equal(opened.length, 3);
  opened[2]?.handler?.("SUBSCRIBED");
  assert.equal(refreshes, 2);

  controller.dispose();
  assert.equal(opened[2]?.closed, true);
  assert.equal(scheduled.size, 0);
});

test("a retry timer is cancelled when the channel resubscribes first", () => {
  const scheduled = new Map<number, { fn: () => void; ms: number }>();
  let nextTimer = 1;
  const opened: { handler: ((next: string) => void) | null }[] = [];
  const channel = (): RealtimeChannelLike => {
    const state: { handler: ((next: string) => void) | null } = { handler: null };
    opened.push(state);
    const self: RealtimeChannelLike = {
      on: () => self,
      subscribe: (handler) => {
        state.handler = handler;
      },
      unsubscribe: () => Promise.resolve(),
    };
    return self;
  };
  startRealtimeChannel({
    open: channel,
    schedule: (fn, ms) => {
      const id = nextTimer++;
      scheduled.set(id, { fn, ms });
      return id;
    },
    cancel: (timer) => {
      scheduled.delete(timer as number);
    },
  });

  opened[0]?.handler?.("CHANNEL_ERROR");
  assert.equal(scheduled.size, 1);
  opened[0]?.handler?.("SUBSCRIBED");
  assert.equal(scheduled.size, 0);
});

test("channel invitation events refresh invitations and channel caches", () => {
  assert.deepEqual(userEventInvalidations({ kind: "channel_invitation", payload: {} }, "u1"), [
    ["channel-invitations-received", "u1"],
    ["channels", "u1"],
    ["discover-channels", "u1"],
    ["channel-info"],
  ]);
});

test("community removal and role changes refresh every community surface", () => {
  for (const kind of ["community_removed", "community_role_changed"]) {
    assert.deepEqual(userEventInvalidations({ kind, payload: {} }, "u1"), [
      ["communities", "u1"],
      ["community", "u1"],
      ["community-chats", "u1"],
      ["community-members", "u1"],
      ["chats", "u1"],
      ["chat-detail", "u1"],
    ]);
  }
});

test("unknown user events invalidate nothing", () => {
  assert.deepEqual(userEventInvalidations({ kind: "something_else", payload: {} }, "u1"), []);
});

test("device revocation events refresh device and security caches", () => {
  assert.deepEqual(
    userEventInvalidations({ kind: "device_revoked", payload: { device_fingerprint: "fp" } }, "u1"),
    [["devices", "u1"], ["security-summary"]],
  );
});

test("a device revocation only matches the local fingerprint", () => {
  const event = { kind: "device_revoked", payload: { device_fingerprint: "fp-1" } };
  assert.equal(isDeviceRevocationEvent(event, "fp-1"), true);
  assert.equal(isDeviceRevocationEvent(event, "fp-2"), false);
  assert.equal(isDeviceRevocationEvent({ kind: "other", payload: {} }, "fp-1"), false);
  assert.equal(isDeviceRevocationEvent({ kind: "device_revoked", payload: {} }, "fp-1"), false);
});

test("a refresh 401 maps session_revoked to the revocation notice", () => {
  assert.equal(sessionEventForAuthError({ status: 401, code: "session_revoked" }), SESSION_REVOKED);
  assert.equal(
    sessionEventForAuthError({ status: 401, code: "refresh_required" }),
    SESSION_EXPIRED,
  );
  assert.equal(sessionEventForAuthError({ status: 401, code: "invalid_totp" }), null);
  assert.equal(sessionEventForAuthError({ status: 503, code: "refresh_unavailable" }), null);
});

test("the controller installs every binding, uses a fresh topic per open, and removes the latest channel", () => {
  const topics: string[] = [];
  const installed: unknown[][] = [];
  const removed: RealtimeChannelLike[] = [];
  const scheduled = new Map<number, () => void>();
  let nextTimer = 1;
  const opened: { handler: ((status: string) => void) | null }[] = [];

  const client = {
    channel: (topic: string) => {
      topics.push(topic);
      const state: { handler: ((status: string) => void) | null } = { handler: null };
      opened.push(state);
      const channel: RealtimeChannelLike = {
        on: (...args) => {
          installed.push(args);
          return channel;
        },
        subscribe: (next) => {
          state.handler = next;
        },
        unsubscribe: () => {
          state.handler?.("CLOSED");
          return Promise.resolve();
        },
      };
      return channel;
    },
    removeChannel: (target: RealtimeChannelLike) => {
      removed.push(target);
      void target.unsubscribe?.();
      return Promise.resolve();
    },
  };

  const controller = createRealtimeController({
    client,
    baseTopic: "app:user-1",
    entropy: "once",
    bindings: [
      {
        filter: { event: "INSERT", schema: "public", table: "stories" },
        handler: () => undefined,
      },
    ],
    schedule: (fn) => {
      const id = nextTimer++;
      scheduled.set(id, fn);
      return id;
    },
    cancel: (timer) => {
      scheduled.delete(timer as number);
    },
  });

  assert.deepEqual(topics, ["app:user-1:once:0"]);
  assert.equal(installed.length, 1);
  assert.deepEqual(installed[0]?.[1], { event: "INSERT", schema: "public", table: "stories" });
  opened[0]?.handler?.("SUBSCRIBED");

  opened[0]?.handler?.("CHANNEL_ERROR");
  assert.equal(scheduled.size, 1);
  const [retry] = scheduled.keys();
  assert.ok(retry !== undefined, "expected a scheduled retry");
  const runRetry = scheduled.get(retry);
  scheduled.delete(retry);
  runRetry?.();
  assert.deepEqual(topics, ["app:user-1:once:0", "app:user-1:once:1"]);
  assert.equal(removed.length, 1);
  assert.equal(scheduled.size, 0);
  opened[1]?.handler?.("SUBSCRIBED");

  controller.dispose();
  assert.equal(removed.length, 2);
  assert.equal(scheduled.size, 0);
});
