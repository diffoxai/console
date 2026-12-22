import type { ReactNode } from "react";
import { t } from "../i18n";

/**
 * THE PAGE WHILE IT LOADS HAS THE SHAPE OF WHAT IS COMING: a screen that loads holds the room of
 * what it loads. Every read the console waits on draws, in its place, the stage, the cards, the rows or the table
 * it will draw, translucent and with nothing in them; what arrives takes that room, so nothing jumps. The words
 * "loading" are said to a screen reader (`role="status"`) and never written on the page.
 *
 * Built from a few parts, so every screen's wait is one family: `ShapeStage` (the green stage), `ShapeCard` (a card with
 * a head and rows), `ShapeRows` (the rows alone, for a card whose head is already drawn), `ShapeTable`, and the
 * screens' own compositions (`ScreenShape`). The parts wait `--sk-delay` before they appear, so a read that answers at
 * once never flashes one; and they are still for whoever asked for less motion (`costs.css`/`home.css`'s `.sk`).
 */
export function Shape({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`sk ${className}`.trim()} role="status" aria-label={t("load.working")}>{children}</div>;
}

/** The green stage: its label, its figure and two lines on the left, three figures and a chart or rows on the right. */
export function StageParts({ side = "chart" }: { side?: "chart" | "rows" }) {
  return (
    <div className="sk-stage">
      <div className="sk-lead"><i className="sk-line w40" /><i className="sk-figure" /><i className="sk-line w70" /><i className="sk-line w50" /></div>
      <div className="sk-side">
        <div className="sk-stats"><i className="sk-line" /><i className="sk-line" /><i className="sk-line" /></div>
        {side === "chart" ? <i className="sk-chart" />
          : <div className="sk-lanes">{[0, 1, 2, 3, 4].map((at) => <i key={at} className="sk-lane" />)}</div>}
      </div>
    </div>
  );
}

/** A row of a list: a title and the line under it, and a short figure at its end. */
function RowParts({ at }: { at: number }) {
  return (
    <div className="sk-row">
      <span className="sk-row-main"><i className={`sk-line ${["w60", "w70", "w50", "w80"][at % 4]}`} /><i className="sk-line sub w30" /></span>
      <i className="sk-line sk-row-end" />
    </div>
  );
}

/** The rows alone, for a card whose head is already drawn. */
export function ShapeRows({ n = 5 }: { n?: number }) {
  return <Shape className="sk-in">{Array.from({ length: n }, (_, at) => <RowParts key={at} at={at} />)}</Shape>;
}

/** A card: its head and `rows` rows. */
export function CardParts({ rows = 5, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className={`sk-card${tall ? " tall" : ""}`}>
      <i className="sk-line big w30" />
      {Array.from({ length: rows }, (_, at) => <RowParts key={at} at={at} />)}
    </div>
  );
}

/** A table: its head row and `rows` rows of `cols` cells. */
function TableParts({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  const line = (key: string, head = false) => (
    <div key={key} className={`sk-tr${head ? " head" : ""}`} style={{ gridTemplateColumns: `2fr repeat(${cols - 1}, 1fr)` }}>
      {Array.from({ length: cols }, (_, at) => <i key={at} className={`sk-line ${at === 0 ? "w70" : "w50"}`} />)}
    </div>
  );
  return (
    <div className="sk-card">
      <i className="sk-line big w30" />
      {line("head", true)}
      {Array.from({ length: rows }, (_, at) => line(String(at)))}
    </div>
  );
}

/** The screens' waits, by what each screen draws: one family of parts, each in its own order. */
export type Screen = "stage" | "stage-list" | "stage-rows-list" | "stage-table" | "stage-two" | "stage-rows-table" | "review" | "cards"
  | "talks" | "talk";

export function ScreenShape({ of }: { of: Screen }) {
  switch (of) {
    case "stage":
      return <Shape><StageParts /></Shape>;
    case "stage-rows-list":
      return <Shape><StageParts side="rows" /><div className="below"><CardParts rows={5} /></div></Shape>;
    case "stage-list":
      return <Shape><StageParts /><div className="below"><CardParts rows={7} /></div></Shape>;
    case "stage-table":
      return <Shape><StageParts /><div className="below"><TableParts /></div></Shape>;
    case "stage-rows-table":
      return <Shape><StageParts side="rows" /><div className="below"><TableParts /></div></Shape>;
    case "stage-two":
      return (
        <Shape>
          <StageParts side="rows" />
          <div className="two"><div className="wide"><CardParts rows={5} /></div><div className="narrow"><CardParts rows={4} /></div></div>
        </Shape>
      );
    case "review":
      return (
        <Shape>
          <StageParts />
          <div className="below"><CardParts rows={4} tall /></div>
        </Shape>
      );
    case "cards":
      return <Shape><CardParts rows={3} /><div className="below"><CardParts rows={4} /></div><div className="below"><CardParts rows={3} /></div></Shape>;
    case "talks":
      return <Shape><CardParts rows={6} /></Shape>;
    case "talk":
      return (
        <Shape className="sk-talk">
          <i className="sk-bubble mine" /><i className="sk-bubble tall" /><i className="sk-bubble mine short" /><i className="sk-bubble" />
        </Shape>
      );
  }
}

/** The console's frame while the accounts are read: the rail's rows and the screen's stage, in their places. */
export function FrameShape() {
  return (
    <div className="app">
      <aside className="rail sk-rail" aria-hidden="true">
        <div className="sk"><i className="sk-line w50 big" /><i className="sk-find" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((at) => <i key={at} className={`sk-line ${["w60", "w70", "w50", "w60"][at % 4]}`} />)}
        </div>
      </aside>
      <main className="content">
        <div className="content-in">
          <Shape>
            <div className="sk-head"><i className="sk-line big w30" /><i className="sk-line w40" /></div>
            <StageParts />
            <div className="below"><CardParts rows={5} /></div>
          </Shape>
        </div>
      </main>
    </div>
  );
}
