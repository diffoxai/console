import type { CSSProperties, ReactNode } from "react";
import { ChartDates, middle } from "../chart/Dates";
import { drawnAs, SQUARE_GAP } from "../chart/grid";
import { laneSquare } from "./lanes";

/** One lane of a chart of lanes: what it is called, how many changes it holds, and its columns, oldest first. Where the
 *  columns say whether they are on the record, a tick is drawn under each one that is. `whole` is what the name is short
 *  for, where it is: a name longer than the lane's room is cut, and the whole of it is the name's title. */
export interface ChartLane {
  key: string;
  name: ReactNode;
  whole?: string;
  total: number;
  cols: { from: string; to: string; attention: number; plain: number; onRecord?: boolean }[];
}

/**
 * Lanes of days on a stage: a square a change, stacked up from each lane's own line, the ones that want a look in orange
 * and nearest the line. ONE SIDE FOR EVERY LANE'S SQUARES, the one the tallest stack of any lane leaves: a square is a
 * change in each lane, and a lane with taller stacks grows taller instead of drawing smaller changes. Where the tallest
 * would outgrow its room a square stands for `each` changes in every lane (`changesPerLaneSquare`), each mark rounded up
 * on its own; the page says so, and `label` counts every change. `foot` is drawn between the lanes and the dates (a row
 * of release marks).
 */
export function LaneChart({ lanes: counted, each, label, foot }: { lanes: ChartLane[]; each: number; label: string; foot?: ReactNode }) {
  const lanes = counted.map((lane) => ({
    ...lane, cols: lane.cols.map((col) => ({ ...col, attention: drawnAs(col.attention, each), plain: drawnAs(col.plain, each) })),
  }));
  const columns = lanes[0]?.cols ?? [];
  const tallest = (lane: ChartLane) => Math.max(0, ...lane.cols.map((col) => col.attention + col.plain));
  const size = Math.min(...lanes.map((lane) => laneSquare(tallest(lane))));
  return (
    <figure className="lanes" role="img" aria-label={label}>
      {lanes.map((lane) => (
        <div key={lane.key} className="lane">
          <span className="lane-name"><span title={lane.whole}>{lane.name}</span><span>{lane.total}</span></span>
          <div className="chart" style={{ "--most": `${size}px`, "--n": columns.length } as CSSProperties}>
            <div className="chart-up" style={{ height: Math.max(22, tallest(lane) * (size + SQUARE_GAP) + SQUARE_GAP) }}>
              {lane.cols.flatMap((col, column) => Array.from({ length: col.attention + col.plain }, (_one, at) => (
                <i key={`${column}-${at}`} className={`sq ${at < col.attention ? "critical" : "fixed"}`}
                   style={{ left: middle(column, columns.length), "--row": at } as CSSProperties} />
              )))}
            </div>
            <div className="chart-axis" />
            {lane.cols.some((col) => col.onRecord !== undefined) && (
              <div className="chart-down ticks">
                {lane.cols.map((col, at) => (col.onRecord === true
                  ? <i key={col.from} className="tick" style={{ left: middle(at, columns.length) }} />
                  : <i key={col.from} className="tick off" data-off-record="" style={{ left: middle(at, columns.length) }} />))}
              </div>
            )}
          </div>
        </div>
      ))}
      {foot}
      <div className="lane dates"><span /><div><ChartDates cols={columns} /></div></div>
    </figure>
  );
}
