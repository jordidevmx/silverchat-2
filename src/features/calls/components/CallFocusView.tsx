import { MicOff, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useCallText } from "../i18n";
import type { CallTile } from "../lib/callTiles";
import { CallAvatar } from "./CallAvatar";
import { CallVideo } from "./CallVideo";

/** Expanded view of one participant, opened by tapping/clicking their tile.
 * Reuses the same media as the grid tile; Escape and the close button return
 * to the grid (the outer dialog owns the real Escape/close behavior). */
export function CallFocusView({ tile, onClose }: { tile: CallTile; onClose: () => void }) {
  const say = useCallText();
  const closeRef = useRef<HTMLButtonElement>(null);
  const name = tile.isSelf ? say("You") : tile.displayName || say("Unavailable contact");

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  return (
    <section
      className="call-focus"
      aria-label={name}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <button
        ref={closeRef}
        type="button"
        className="call-focus-close"
        aria-label={say("Back to grid")}
        title={say("Back to grid")}
        onClick={onClose}
      >
        <X size={20} aria-hidden="true" />
      </button>
      <div className="call-focus-media">
        {tile.videoTrack ? (
          <CallVideo track={tile.videoTrack} mirrored={tile.isSelf} className="call-focus-video" />
        ) : (
          <CallAvatar
            participant={tile.participant}
            size={180}
            mode={tile.micMuted ? "still" : "waveform"}
            audioLevel={tile.audioLevel}
          />
        )}
      </div>
      <div className="call-focus-bar">
        <span className="call-focus-name">{name}</span>
        {tile.micMuted && (
          <span className="call-focus-muted">
            <MicOff size={16} aria-hidden="true" />
            {say("Muted")}
          </span>
        )}
      </div>
    </section>
  );
}
