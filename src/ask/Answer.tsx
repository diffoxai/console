import type { AnswerBlock, AnswerSpan, Question } from "../api/types";
import { githubAddress } from "../home/FindingBlock";
import { t } from "../i18n";

/** The lines a source names: one line, or the first and the last. */
export function linesOf(start: number, end: number): string {
  return start === end ? String(start) : `${start}-${end}`;
}

/**
 * One span of an answer, DRAWN AS TEXT: nothing the model wrote is markup here. A citation and a commit are links to
 * GitHub only where the address the server gave is GitHub's; anywhere else they are the same words without a link.
 */
function Span({ span }: { span: AnswerSpan }) {
  switch (span.t) {
    case "text": return <>{span.text}</>;
    case "code": return <code className="mono">{span.text}</code>;
    case "bold": return <strong>{span.spans.map((one, at) => <Span key={at} span={one} />)}</strong>;
    case "cite": {
      const place = `${span.path}:${linesOf(span.start, span.end)}`;
      const address = githubAddress(span.url);
      return address === null ? <code className="mono">{place}</code>
        : <a className="cite mono" href={address} target="_blank" rel="noreferrer">{place}</a>;
    }
    case "commit": {
      const address = githubAddress(span.url);
      return address === null ? <code className="mono">{span.text}</code>
        : <a className="cite mono" href={address} target="_blank" rel="noreferrer">{span.text}</a>;
    }
  }
}

function Line({ spans }: { spans: AnswerSpan[] }) {
  return <>{spans.map((span, at) => <Span key={at} span={span} />)}</>;
}

function Block({ block }: { block: AnswerBlock }) {
  if (block.type === "paragraph") {
    return <p>{block.lines.map((line, at) => <span key={at}>{at > 0 && <br />}<Line spans={line} /></span>)}</p>;
  }
  const items = block.items.map((item, at) => <li key={at}><Line spans={item} /></li>);
  return block.ordered ? <ol className="answer-list">{items}</ol> : <ul className="answer-list">{items}</ul>;
}

/**
 * What diffox answered: how much it read, the answer's paragraphs and lists, and the lines it quotes with the ones it
 * cites marked. The quoted lines are the ones the server masked; the console draws them as it was given them.
 */
export function Answer({ question }: { question: Question & { answer: NonNullable<Question["answer"]> } }) {
  const { blocks, excerpt } = question.answer;
  const files = question.read.files;
  return (
    <section className="says answer" aria-label={t("ask.answer.label")}>
      <div className="answer-head">
        <span className="answer-who">{t("brand")}</span>
        {files !== null && files > 0 && <span>{t("ask.answer.read", { n: files })}</span>}
      </div>
      <div className="answer-body">{blocks.map((block, at) => <Block key={at} block={block} />)}</div>
      {excerpt !== null && (
        <div className="answer-quote">
          <div className="finding-place mono">{excerpt.path}:{linesOf(excerpt.start, excerpt.end)}</div>
          <ol className="code mono" start={excerpt.start} aria-label={t("finding.lines", { place: `${excerpt.path}:${linesOf(excerpt.start, excerpt.end)}` })}>
            {excerpt.lines.map((line) => (
              <li key={line.n} value={line.n} className={line.cited ? "flagged" : undefined}>
                <span className="code-n" aria-hidden="true">{line.n}</span><code>{line.text}</code>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
