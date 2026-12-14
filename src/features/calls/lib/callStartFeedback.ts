// One place that turns a failed start into feedback. Permission/device
// failures open the recovery guide; the rest keep the existing note.
import {
  notifyCall,
  openMediaHelp,
  setMediaAvailability,
  setMediaDiagnosis,
} from "../stores/callStore.ts";
import { CallStartError } from "./callStartError.ts";
import { toAvailability } from "./mediaDiagnosis.ts";

export type CallTranslator = (text: string, spanish?: string) => string;

/** Returns true when recovery was opened (the caller keeps the pending call). */
export function reportStartFailure(error: unknown, say: CallTranslator): boolean {
  if (error instanceof CallStartError) {
    if ((error.kind === "media" || error.kind === "media-consent") && error.diagnosis) {
      setMediaAvailability(error.device, toAvailability(error.diagnosis));
      setMediaDiagnosis(error.device, error.diagnosis);
      openMediaHelp(error.device, error.kind === "media-consent" ? "consent" : undefined);
      return true;
    }
    if (error.kind === "selection-required") {
      notifyCall(say("Choose who to call from the chat header."));
      return false;
    }
    if (error.kind === "unavailable") {
      notifyCall(say("No one in this group is available to call."));
      return false;
    }
    if (error.kind === "busy") {
      notifyCall(say("You are already in a call"));
      return false;
    }
  }
  notifyCall(say("Failed to start call. Try again."));
  return false;
}
