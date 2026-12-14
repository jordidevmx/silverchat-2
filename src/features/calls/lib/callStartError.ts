// Typed start failure so the UI can pick the right feedback. Kept in lib so
// the feedback mapping is testable without React or the query client.
import type { MediaAvailability, MediaDevice, MediaDiagnosis } from "../types.ts";
import { toAvailability } from "./mediaDiagnosis.ts";

export type CallStartErrorKind =
  | "media"
  | "media-consent"
  | "busy"
  | "error"
  | "selection-required"
  | "unavailable";

export class CallStartError extends Error {
  kind: CallStartErrorKind;
  diagnosis?: MediaDiagnosis;
  device: MediaDevice;

  constructor(
    kind: CallStartErrorKind,
    cause?: unknown,
    diagnosis?: MediaDiagnosis,
    device: MediaDevice = "mic",
  ) {
    super(kind);
    this.name = "CallStartError";
    this.kind = kind;
    this.cause = cause;
    this.diagnosis = diagnosis;
    this.device = device;
  }

  /** Coarse value derived from the precise diagnosis for legacy readers. */
  get media(): MediaAvailability | undefined {
    return this.diagnosis ? toAvailability(this.diagnosis) : undefined;
  }
}
