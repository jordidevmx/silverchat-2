import type { LocalVideoTrack, RemoteVideoTrack } from "livekit-client";
import { MicOff } from "lucide-react";
import { useCallText } from "../i18n";
import type { CallParticipant } from "../stores/callStore";
import { CallAvatar } from "./CallAvatar";
import { CallVideo } from "./CallVideo";

export interface CallTile {
  id: string;
  participant: CallParticipant;
  displayName: string;
  videoTrack: RemoteVideoTrack | LocalVideoTrack | null;
  audioLevel: number;
  micMuted: boolean;
  isSelf: boolean;
}

/** One participant in the call grid. Video when a camera is published,
 * otherwise the avatar and its audio waveform. Shared by the fullscreen grid
 * and the expanded floating window so both stay identical. */
export function CallParticipantTile({ tile }: { tile: CallTile }) {
  const say = useCallText();
  const speaking = tile.audioLevel > 4 && !tile.micMuted;

  return (
    <li
      className="call-tile"
      data-speaking={speaking}
      data-self={tile.isSelf}
      aria-label={
        tile.isSelf
          ? `${say("You")}${tile.micMuted ? ` · ${say("Muted")}` : ""}`
          : `${tile.displayName}${tile.micMuted ? ` · ${say("Muted")}` : ""}`
      }
    >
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
      </div>
      <footer className="call-tile-footer">
        <span className="call-tile-name">{tile.isSelf ? say("You") : tile.displayName}</span>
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
