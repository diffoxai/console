import type { Excerpt } from "../api/types";
import { OutIcon } from "../app/icons";
import { t } from "../i18n";

/** The categories the console has words for, by the server's own keys. `uncategorised` is a finding whose kind names
 *  no category of the server's. */
export const CATEGORIES = ["security", "correctness", "reliability", "performance", "api", "tests", "documentation",
                           "maintainability", "dependencies", "accessibility", "uncategorised"] as const;

/** An address the console will put in a link to GitHub: one that begins with GitHub's own origin, and nothing else.
 *  The server writes these addresses itself; the page still opens no address of another scheme or another site. */
export function githubAddress(address: string | null): string | null {
  return address !== null && address.startsWith("https://github.com/") ? address : null;
}

/** A finding's category in the page's language; one the console does not know is written as the server names it. */
export function categoryOf(category: string): string {
  const known = CATEGORIES.find((one) => one === category);
  return known === undefined ? category : t(`category.${known}`);
}

type Severity = "blocking" | "minor" | "suggestion";
const MARK = { blocking: "critical", minor: "warn", suggestion: "info" } as const;

/** How grave a finding is: the word, which reads without the colour, and the colour that finds it down a column. */
export function SeverityWord({ severity }: { severity: Severity }) {
  return <span className={`sev ${severity}`}><i className={`mark ${MARK[severity]}`} aria-hidden="true" />{t(`class.${severity}`)}</span>;
}

/**
 * One finding, drawn the same wherever it appears: the sentence diffox wrote, then how grave, what about and where, the
 * lines it is about with its own lines marked, and the way to its comment. The sentence and the lines are GitHub's,
 * read live; where either is not there the block stands on the rest, and never draws a blank where code would be.
 */
export function FindingBlock({ severity, category, sentence, path, line, excerpt, commentUrl }: {
  severity: Severity; category: string; sentence: string | null; path: string;
  line: number | null; excerpt: Excerpt | null; commentUrl: string | null;
}) {
  const place = line === null ? path : `${path}:${line}`;
  const comment = githubAddress(commentUrl);
  return (
    <div className="finding">
      <h3>{sentence ?? place}</h3>
      <div className="finding-place">
        <SeverityWord severity={severity} />{" "}<span>{categoryOf(category)}</span>
        {sentence !== null && <>{" "}<span className="mono">{place}</span></>}
      </div>
      {excerpt !== null && (
        <ol className="code mono" start={excerpt.start} aria-label={t("finding.lines", { place })}>
          {excerpt.lines.map((text, at) => {
            const number = excerpt.start + at;
            const flagged = number >= excerpt.flagged.from && number <= excerpt.flagged.to;
            return (
              <li key={number} value={number} className={flagged ? "flagged" : undefined}>
                <span className="code-n" aria-hidden="true">{number}</span><code>{text}</code>
              </li>
            );
          })}
        </ol>
      )}
      {comment !== null && (
        <a className="button" href={comment} target="_blank" rel="noreferrer">
          {t("finding.open")}{" "}<span className="sr">{t("menu.newTab")}</span><OutIcon />
        </a>
      )}
    </div>
  );
}
