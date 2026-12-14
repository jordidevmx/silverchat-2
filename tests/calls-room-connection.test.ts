// Regression tests for Guardian AUD-003 (rounds 4-5): a DISPOSED connection
// attempt (StrictMode double-mount, or any remount sharing the same call id)
// must never tear down or corrupt its replacement — its late token rejection,
// its connected-room teardown ("disconnected" event), its late media events
// (trackSubscribed/trackUnsubscribed/activeSpeakersChanged), its obsolete
// camera publish and its late store write are all ignored, even for identical
// call ids. Uses the extracted startRoomConnection with injected fakes,
// mirroring Guardian's offline probes of the hook.
import assert from "node:assert/strict";
import test from "node:test";
import type { RoomLike } from "../src/features/calls/lib/roomConnection.ts";
import { startRoomConnection } from "../src/features/calls/lib/roomConnection.ts";
import { useCallStore } from "../src/features/calls/stores/callStore.ts";

process.env.NODE_ENV ??= "test";

const CALL_ID = "c1111111-1111-4111-8111-111111111111";
const TOKEN = { token: "t", url: "wss://livekit.example" };

/** Flush every pending microtask (the connect chain is fully fake-resolved). */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

class FakeRoom {
  handlers = new Map<string, ((...args: unknown[]) => void)[]>();
  connectCalls = 0;
  disconnectCalls = 0;
  micEnabledCalls = 0;
  cameraEnabledCalls = 0;
  switchCalls: { kind: string; deviceId: string }[] = [];
  switchFailure: unknown = null;
  /** Optional gates so a test can dispose between publishes and setState. */
  micGate: { promise: Promise<void>; resolve: () => void } | null = null;
  cameraGate: { promise: Promise<void>; resolve: () => void } | null = null;
  /** Optional publish failures, thrown after the gate. */
  micFailure: unknown = null;
  cameraFailure: unknown = null;
  switchActiveDevice = async (kind: string, deviceId: string) => {
    this.switchCalls.push({ kind, deviceId });
    if (this.switchFailure) throw this.switchFailure;
  };
  localParticipant = {
    identity: "local-user",
    setMicrophoneEnabled: async () => {
      this.micEnabledCalls++;
      if (this.micGate) await this.micGate.promise;
      if (this.micFailure) throw this.micFailure;
    },
    setCameraEnabled: async () => {
      this.cameraEnabledCalls++;
      if (this.cameraGate) await this.cameraGate.promise;
      if (this.cameraFailure) throw this.cameraFailure;
    },
    getTrackPublication: () => undefined,
  };

  on(event: string, cb: (...args: never[]) => void): RoomLike {
    const list = this.handlers.get(event) ?? [];
    list.push(cb as (...args: unknown[]) => void);
    this.handlers.set(event, list);
    return this as unknown as RoomLike;
  }

  emit(event: string, ...args: unknown[]) {
    for (const cb of this.handlers.get(event) ?? []) cb(...args);
  }

  connect = async () => {
    this.connectCalls++;
  };

  disconnect = async () => {
    this.disconnectCalls++;
  };
}

interface Attempt {
  dispose: () => void;
  gate: ReturnType<typeof deferred<{ token: string; url: string | null }>>;
  room: FakeRoom | undefined;
}

/** One startRoomConnection attempt whose token fetch is gated. `prepare`
 * runs on the fake room the moment createRoom builds it (before the connect
 * chain continues), so a test can park the chain mid-publish. */
function makeHarness() {
  const lost = { count: 0 };
  return {
    lost,
    start(prepare?: (room: FakeRoom) => void, mode: "voice" | "video" = "voice"): Attempt {
      const gate = deferred<{ token: string; url: string | null }>();
      let room: FakeRoom | undefined;
      const dispose = startRoomConnection(CALL_ID, mode, {
        fetchToken: () => gate.promise,
        createRoom: () => {
          const created = new FakeRoom();
          prepare?.(created);
          room = created;
          return created as unknown as RoomLike;
        },
        onNetworkLost: () => {
          lost.count++;
        },
      });
      return {
        dispose,
        gate,
        get room() {
          return room;
        },
      };
    },
  };
}

test.beforeEach(() => {
  useCallStore.setState({
    phase: "answered",
    isMicEnabled: false,
    isCameraEnabled: false,
    media: {
      ...useCallStore.getState().media,
      mic: "unknown",
      camera: "unknown",
      cameraConnecting: false,
      diagnosis: {},
      preferred: {},
      help: null,
    },
    pendingCall: null,
    call: {
      id: CALL_ID,
      chatId: "a1111111-1111-4111-8111-111111111111",
      type: "voice",
      scope: "direct",
      title: "Peer",
      roomName: "call_x",
      initiatorId: null,
    },
  });
});

test.afterEach(() => {
  useCallStore.setState({ call: null, room: null });
});

test("a voice call can display and hide the peer camera in the same room", async () => {
  const attempt = makeHarness().start();
  try {
    attempt.gate.resolve(TOKEN);
    await flush();
    const room = attempt.room;
    assert.ok(room);
    assert.equal(useCallStore.getState().isCameraEnabled, false);
    const track = { kind: "video" };
    const publication = { track, videoTrack: track };
    const peer = { identity: "other-user" };
    room.emit("trackSubscribed", track, publication, peer);
    assert.equal(useCallStore.getState().participants["other-user"]?.videoTrack, track);
    room.emit("trackMuted", { ...publication, kind: "video" }, peer);
    assert.equal(useCallStore.getState().participants["other-user"]?.videoTrack, null);
    room.emit("trackUnmuted", { ...publication, kind: "video" }, peer);
    assert.equal(useCallStore.getState().participants["other-user"]?.videoTrack, track);
    assert.equal(useCallStore.getState().isCameraEnabled, false);
    assert.equal(room.connectCalls, 1);
  } finally {
    attempt.dispose();
    useCallStore.setState({ participants: {} });
  }
});

test("a disposed attempt's late token rejection cannot end its replacement (identical ids)", async () => {
  const h = makeHarness();
  const first = h.start();
  const second = h.start();

  // The first attempt is torn down, THEN its deferred token request rejects.
  first.dispose();
  first.gate.reject(new Error("late failure from the disposed attempt"));
  await flush();

  assert.equal(h.lost.count, 0, "the disposed attempt's rejection must never hang up");

  // The replacement attempt still connects normally.
  second.gate.resolve(TOKEN);
  await flush();
  assert.equal(second.room?.connectCalls, 1, "the live attempt must connect");
  assert.equal(h.lost.count, 0);

  second.dispose();
});

test("a disposed attempt's connected-room teardown fires no network_lost", async () => {
  const h = makeHarness();
  const first = h.start();
  const second = h.start();

  // Attempt 1 fully connects before being disposed (StrictMode ordering:
  // token resolves while both instances exist).
  first.gate.resolve(TOKEN);
  await flush();
  assert.equal(first.room?.connectCalls, 1);

  // Cleanup disconnects the room; the real Room then emits "disconnected".
  first.dispose();
  first.room?.emit("disconnected");
  await flush();

  assert.equal(h.lost.count, 0, "the disposed room's teardown must never hang up");

  second.gate.resolve(TOKEN);
  await flush();
  assert.equal(h.lost.count, 0);

  second.dispose();
});

test("a disposed attempt never claims the store's room", async () => {
  const h = makeHarness();
  // Park the first attempt between the track publishes and the store write:
  // the camera gate exists from room construction, before the chain runs.
  const cameraGate = deferred<void>();
  const first = h.start((room) => {
    room.cameraGate = { promise: cameraGate.promise, resolve: cameraGate.resolve };
  });
  const second = h.start();

  first.gate.resolve(TOKEN);
  await flush();
  assert.equal(first.room?.connectCalls, 1);

  // Dispose while parked, then let the publishes finish.
  first.dispose();
  cameraGate.resolve();
  await flush();

  assert.equal(first.room?.disconnectCalls, 1, "the disposed room unwinds with a self-disconnect");
  assert.equal(useCallStore.getState().room, null, "the disposed room must not own the store");
  assert.equal(h.lost.count, 0);

  // The live attempt claims the store.
  second.gate.resolve(TOKEN);
  await flush();
  assert.equal(useCallStore.getState().room, second.room);

  second.dispose();
});

test("a disposed attempt's late media events cannot corrupt the replacement's store", async () => {
  const h = makeHarness();
  // Park the old attempt at its microphone publish (Guardian's round-5 probe).
  const micGate = deferred<void>();
  const first = h.start((room) => {
    room.micGate = { promise: micGate.promise, resolve: micGate.resolve };
  });
  const second = h.start();

  first.gate.resolve(TOKEN);
  await flush();
  assert.equal(first.room?.micEnabledCalls, 1, "the old attempt reached the mic publish");

  // Dispose the old attempt while its mic enable is pending; the replacement
  // connects and receives the live video subscription.
  first.dispose();
  second.gate.resolve(TOKEN);
  await flush();
  assert.equal(useCallStore.getState().room, second.room);

  const liveTrack = { kind: "video" };
  second.room?.emit("trackSubscribed", liveTrack, { kind: "video" }, { identity: "remote" });
  assert.equal(useCallStore.getState().participants.remote?.videoTrack, liveTrack);

  // The old room's late unsubscription must NOT clear the replacement's track.
  let detached = 0;
  const staleTrack = { kind: "video", detach: () => detached++, attach: () => {} };
  first.room?.emit("trackUnsubscribed", staleTrack, { kind: "video" }, { identity: "remote" });
  assert.equal(
    useCallStore.getState().participants.remote?.videoTrack,
    liveTrack,
    "the disposed room's unsubscription must not null the replacement's track",
  );
  assert.equal(detached, 1, "the old room still detaches its own track");

  // A disposed room's late audio level must not drive the replacement either.
  first.room?.emit("activeSpeakersChanged", [{ identity: "remote", audioLevel: 0.9 }]);
  assert.equal(useCallStore.getState().participants.remote?.audioLevel ?? 0, 0);

  // Unwinding the parked chain never starts the camera and never writes.
  micGate.resolve();
  await flush();
  assert.equal(first.room?.cameraEnabledCalls, 0, "no obsolete camera publish after dispose");
  assert.equal(first.room?.disconnectCalls, 1);
  assert.equal(useCallStore.getState().room, second.room);

  second.dispose();
});

test("a disposed attempt never issues its camera publish", async () => {
  const h = makeHarness();
  const micGate = deferred<void>();
  const only = h.start((room) => {
    room.micGate = { promise: micGate.promise, resolve: micGate.resolve };
  });

  only.gate.resolve(TOKEN);
  await flush();
  assert.equal(only.room?.micEnabledCalls, 1);

  // Dispose between the mic and camera publishes, then let the mic finish.
  only.dispose();
  micGate.resolve();
  await flush();

  assert.equal(only.room?.cameraEnabledCalls, 0, "the disposed room must not request the camera");
  assert.equal(only.room?.disconnectCalls, 1, "the disposed room unwinds with a self-disconnect");
  assert.equal(useCallStore.getState().room, null);
  assert.equal(h.lost.count, 0);
});

test("a LIVE attempt's connect failure still reports network lost", async () => {
  const h = makeHarness();
  const live = h.start();

  live.gate.reject(new Error("boom"));
  await flush();

  assert.equal(h.lost.count, 1, "the live attempt's failure must surface");

  live.dispose();
});

test("a track subscribed while the connection is still settling survives", async () => {
  const h = makeHarness();
  const cameraGate = deferred<void>();
  const attempt = h.start((room) => {
    room.cameraGate = { promise: cameraGate.promise, resolve: cameraGate.resolve };
  });

  attempt.gate.resolve(TOKEN);
  await flush();
  const track = { kind: "video" };
  attempt.room?.emit("trackSubscribed", track, {}, { identity: "remote" });

  // Let the post-connect publishes finish; the participant must not be wiped.
  cameraGate.resolve();
  await flush();

  assert.equal(useCallStore.getState().participants.remote?.videoTrack, track);
  attempt.dispose();
});

test("a blocked mic keeps the call connected in listen-only mode", async () => {
  const h = makeHarness();
  const attempt = h.start((room) => {
    room.micFailure = new DOMException("blocked", "NotAllowedError");
  });

  attempt.gate.resolve(TOKEN);
  await flush();

  const state = useCallStore.getState();
  assert.equal(state.room, attempt.room, "the room survives a denied microphone");
  assert.equal(state.isMicEnabled, false);
  assert.equal(state.media.mic, "blocked");
  assert.equal(h.lost.count, 0, "a publish failure is not a network loss");
  attempt.dispose();
});

test("a blocked camera keeps audio working in a video call", async () => {
  const h = makeHarness();
  const attempt = h.start((room) => {
    room.cameraFailure = new DOMException("blocked", "NotAllowedError");
  }, "video");

  attempt.gate.resolve(TOKEN);
  await flush();

  const state = useCallStore.getState();
  assert.equal(state.room, attempt.room);
  assert.equal(state.isMicEnabled, true);
  assert.equal(state.isCameraEnabled, false);
  assert.equal(state.media.mic, "ok");
  assert.equal(state.media.camera, "blocked");
  assert.equal(h.lost.count, 0);
  attempt.dispose();
});

test("a successful publish records the device as available and clears a stale diagnosis", async () => {
  useCallStore.setState({
    media: {
      ...useCallStore.getState().media,
      diagnosis: {
        mic: {
          device: "mic",
          cause: "blocked",
          permission: "denied",
          permissionUnknown: false,
          secure: true,
          supported: true,
          inputs: 1,
          enumerated: true,
          labels: [],
          browser: "chrome",
          os: "windows",
          standalone: false,
          active: false,
        },
      },
    },
  });
  const h = makeHarness();
  const attempt = h.start();

  attempt.gate.resolve(TOKEN);
  await flush();

  const state = useCallStore.getState();
  assert.equal(state.isMicEnabled, true);
  assert.equal(state.media.mic, "ok");
  assert.equal(state.media.diagnosis.mic, undefined, "a successful publish clears the old cause");
  assert.equal(state.media.camera, "unknown", "a voice call never touches the camera");
  attempt.dispose();
});

test("a voice call claims the room without marking the camera as connecting", async () => {
  const h = makeHarness();
  const micGate = deferred<void>();
  const attempt = h.start((room) => {
    room.micGate = { promise: micGate.promise, resolve: micGate.resolve };
  }, "voice");

  attempt.gate.resolve(TOKEN);
  await flush();

  const pending = useCallStore.getState();
  assert.equal(pending.room, attempt.room);
  assert.equal(pending.media.camera, "unknown");
  assert.equal(pending.media.cameraConnecting, false);

  micGate.resolve();
  await flush();
  assert.equal(useCallStore.getState().media.mic, "ok");
  attempt.dispose();
});

test("a late voice-mode publish does not clobber a camera enabled while the mic connected", async () => {
  const h = makeHarness();
  const micGate = deferred<void>();
  const attempt = h.start((room) => {
    room.micGate = { promise: micGate.promise, resolve: micGate.resolve };
  });

  attempt.gate.resolve(TOKEN);
  await flush();
  assert.equal(useCallStore.getState().room, attempt.room);

  const track = { kind: "video", sid: "TR_camera" };
  useCallStore.setState((state) => ({
    isCameraEnabled: true,
    localVideoTrack: track as never,
    media: { ...state.media, camera: "ok", cameraConnecting: false },
  }));

  micGate.resolve();
  await flush();

  const state = useCallStore.getState();
  assert.equal(state.media.mic, "ok");
  assert.equal(state.isCameraEnabled, true, "camera stays enabled");
  assert.equal(state.localVideoTrack, track, "local camera track survives");
  assert.equal(state.media.camera, "ok", "camera availability survives");
  assert.equal(state.media.cameraConnecting, false);
  attempt.dispose();
});

test("a late voice-mode publish keeps an in-flight camera toggle pending", async () => {
  const h = makeHarness();
  const micGate = deferred<void>();
  const attempt = h.start((room) => {
    room.micGate = { promise: micGate.promise, resolve: micGate.resolve };
  });

  attempt.gate.resolve(TOKEN);
  await flush();

  useCallStore.setState((state) => ({
    media: { ...state.media, cameraConnecting: true },
  }));

  micGate.resolve();
  await flush();

  const state = useCallStore.getState();
  assert.equal(state.media.mic, "ok");
  assert.equal(state.media.cameraConnecting, true, "pending toggle stays pending");
  attempt.dispose();
});

test("a video call marks the camera connecting while publishing and clears it after", async () => {
  const h = makeHarness();
  const cameraGate = deferred<void>();
  const attempt = h.start((room) => {
    room.cameraGate = { promise: cameraGate.promise, resolve: cameraGate.resolve };
  }, "video");

  attempt.gate.resolve(TOKEN);
  await flush();
  assert.equal(useCallStore.getState().media.cameraConnecting, true);

  cameraGate.resolve();
  await flush();
  const state = useCallStore.getState();
  assert.equal(state.media.camera, "ok");
  assert.equal(state.media.cameraConnecting, false);
  attempt.dispose();
});

test("disposing a video attempt while the camera is pending clears the connecting flag", async () => {
  const h = makeHarness();
  const cameraGate = deferred<void>();
  const attempt = h.start((room) => {
    room.cameraGate = { promise: cameraGate.promise, resolve: cameraGate.resolve };
  }, "video");

  attempt.gate.resolve(TOKEN);
  await flush();
  assert.equal(useCallStore.getState().media.cameraConnecting, true);

  attempt.dispose();
  await flush();
  assert.equal(useCallStore.getState().media.cameraConnecting, false);

  cameraGate.resolve();
  await flush();
  assert.equal(useCallStore.getState().media.cameraConnecting, false);
});

test("the preferred microphone is applied before publishing", async () => {
  useCallStore.setState({
    media: { ...useCallStore.getState().media, preferred: { mic: "dev-1" } },
  });
  const h = makeHarness();
  const attempt = h.start();

  attempt.gate.resolve(TOKEN);
  await flush();

  assert.deepEqual(attempt.room?.switchCalls, [{ kind: "audioinput", deviceId: "dev-1" }]);
  assert.equal(useCallStore.getState().isMicEnabled, true);
  attempt.dispose();
});

test("a stale preferred microphone falls back to the default publish", async () => {
  useCallStore.setState({
    media: { ...useCallStore.getState().media, preferred: { mic: "stale-id" } },
  });
  const h = makeHarness();
  const attempt = h.start((room) => {
    room.switchFailure = new DOMException("gone", "NotFoundError");
  });

  attempt.gate.resolve(TOKEN);
  await flush();

  const state = useCallStore.getState();
  assert.deepEqual(attempt.room?.switchCalls, [{ kind: "audioinput", deviceId: "stale-id" }]);
  assert.equal(attempt.room?.micEnabledCalls, 1);
  assert.equal(state.isMicEnabled, true);
  assert.deepEqual(state.media.preferred, {}, "the stale preference is cleared");
  attempt.dispose();
});

test("without a preferred device no switch is attempted", async () => {
  const h = makeHarness();
  const attempt = h.start();

  attempt.gate.resolve(TOKEN);
  await flush();

  assert.deepEqual(attempt.room?.switchCalls, []);
  attempt.dispose();
});

test("a publish failure stores the precise diagnosis", async () => {
  const h = makeHarness();
  const attempt = h.start((room) => {
    room.micFailure = new DOMException("busy", "NotReadableError");
  });

  attempt.gate.resolve(TOKEN);
  await flush();

  const state = useCallStore.getState();
  assert.equal(state.media.mic, "busy");
  assert.equal(state.media.diagnosis.mic?.cause, "busy");
  assert.equal(state.room, attempt.room, "the call stays connected");
  attempt.dispose();
});
