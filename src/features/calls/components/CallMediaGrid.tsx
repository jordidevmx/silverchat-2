import { gridLayout } from "../lib/groupCall.ts";
import { CallParticipantTile, type CallTile } from "./CallParticipantTile";

/** Responsive participant grid. The column count comes from the participant
 * count; CSS container queries collapse it when the surface is narrow. Self
 * always comes first so the local preview keeps a stable position. */
export function CallMediaGrid({ tiles }: { tiles: CallTile[] }) {
  const layout = gridLayout(tiles.length);
  return (
    <div className="call-grid-scope">
      <ul
        className="call-grid"
        data-count={Math.min(tiles.length, 8)}
        data-columns={layout.columns}
        data-layout={`${layout.columns}x${layout.rows}`}
      >
        {tiles.map((tile) => (
          <CallParticipantTile key={tile.id} tile={tile} />
        ))}
      </ul>
    </div>
  );
}
