// Typed start failure so the UI can pick the right feedback. Kept in lib so
// the feedback mapping is testable without React or the query client.
import type { MediaAvailability, MediaDevice } from "../types.ts";

export type CallStartErrorKind = "media" | "busy" | "error" | "selection-required" | "unavailable";

export class CallStartError extends Error {
  kind: CallStartErrorKind;
  media?: MediaAvailability;
  device: MediaDevice;

  constructor(
    kind: CallStartErrorKind,
    cause?: unknown,
    media?: MediaAvailability,
    device: MediaDevice = "mic",
  ) {
    super(kind);
    this.name = "CallStartError";
    this.kind = kind;
    this.cause = cause;
    this.media = media;
    this.device = device;
  }
}
