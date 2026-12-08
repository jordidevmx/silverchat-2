import { MicOff } from "lucide-react";
import { useCallText } from "../i18n";
import type { CallTile } from "../lib/callTiles";
import { CallAvatar } from "./CallAvatar";
import { CallVideo } from "./CallVideo";

/** One participant in the call grid. Video when a camera is published,
 * otherwise the avatar and its audio waveform. Shared by the fullscreen grid
 * and the expanded floating window so both stay identical. */
export function CallParticipantTile({
  tile,
  onSelect,
}: {
  tile: CallTile;
  onSelect?: (tile: CallTile) => void;
}) {
  const say = useCallText();
  const speaking = tile.audioLevel > 4 && !tile.micMuted;
  const name = tile.isSelf ? say("You") : tile.displayName || say("Unavailable contact");

  return (
    <li className="call-tile" data-speaking={speaking} data-self={tile.isSelf}>
      <div className="call-tile-media">
        {tile.videoTrack ? (
          <CallVideo track={tile.videoTrack} mirrored={tile.isSelf} className="call-tile-video" />
        ) : (
          <div className="call-tile-fallback">
            <CallAvatar
              participant={tile.participant}
              size={96}
              mode={tile.micMuted ? "still" : "waveform"}
              audioLevel={tile.audioLevel}
              remoteMuted={false}
            />
          </div>
        )}
        {onSelect && (
          <button
            type="button"
            className="call-tile-focus"
            aria-label={`${say("View participant")}: ${name}`}
            onClick={() => onSelect(tile)}
          />
        )}
      </div>
      <footer className="call-tile-footer">
        <span className="call-tile-name">{name}</span>
        {tile.micMuted && (
          <span className="call-tile-muted" title={say("Muted")}>
            <MicOff size={14} aria-hidden="true" />
            <span className="call-tile-muted-label">{say("Muted")}</span>
          </span>
        )}
      </footer>
    </li>
  );
}
