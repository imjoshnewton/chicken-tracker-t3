import type { Tile } from "../../../lib/screens/today";
import { StatTile } from "../ui/StatTile";

/** Today's stat tiles (last 30 days), wrapping onto more rows when narrow. */
export function RangeTiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-3">
      {tiles.map((t) => (
        <StatTile key={t.key} label={t.label} value={t.value} sub={t.sub} variant={t.variant} valueTone={t.valueTone} />
      ))}
    </div>
  );
}
