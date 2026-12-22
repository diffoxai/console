import type { Api, Handed } from "../api/client";
import { ApiProblem } from "../api/problem";
import type { AttentionRule, ChangeKind, NoteChange, ReleaseNotes } from "../api/types";
import { t } from "../i18n";
import { refOf } from "../repolog/ChangeRows";

/**
 * What a reader takes away: the period's reviews as a sheet, and the period's changes as release notes.
 *
 * BOTH ARE THE SERVER'S OWN, AND THE CONSOLE MAKES NEITHER. The sheet is the file the server writes (`…/reviews.csv`: its
 * columns, its lines, its name), handed over as it came. The notes are the server's grouping (`…/diary/release-notes`:
 * what is new, what was fixed, the rest; no automatic change), which the console only words, in the shape a release's
 * notes are pasted in. So a rule about either is changed in one place, the server. A LIST THAT COULD NOT BE READ IS NOT HANDED OVER AS AN EMPTY ONE: it ends with nothing made, and
 * the screen says why.
 */

/** A list that could not be read: GitHub did not give the repositories, so there is nothing to hand over. */
export class Unread extends Error {}

/** What was made could not be put on the clipboard: the browser refused, as it may where the page is not allowed to. */
export class NotCopied extends Error {}

/** Puts `text` on the clipboard with `copy` (the browser's own where none is given), or says it could not. */
export async function toClipboard(text: string, copy?: (text: string) => Promise<void>): Promise<void> {
  try {
    await (copy ?? ((words: string) => navigator.clipboard.writeText(words)))(text);
  } catch {
    throw new NotCopied();
  }
}

/** The name a sheet is saved under where the server gave none. */
export const SHEET_NAME = "diffox-reviews.csv";

/**
 * The period's reviews as the server's sheet, under the period, the repository and the search the address asks for.
 * THE LIST'S TAB IS NOT SENT: it is the new console's own way of narrowing pull requests, and the sheet is of reviews,
 * which have no such column. A list GitHub did not give is `Unread`.
 */
export async function reviewsSheet(api: Api, installationId: number, asked: { days: number; repository: string; q: string }): Promise<Handed> {
  try {
    return await api.file(`/installations/${installationId}/reviews.csv`, {
      query: { days: asked.days, repository: asked.repository || undefined, q: asked.q || undefined },
    });
  } catch (error) {
    if (error instanceof ApiProblem && error.code === "github_unavailable") throw new Unread();
    throw error;
  }
}

/** The timeline's matches as the server groups them for release notes, under the filters the list is under. */
export async function notesOf(api: Api, installationId: number, asked: {
  days: number; repository: string; kind: "" | ChangeKind; rule: "" | AttentionRule; q: string;
}): Promise<NonNullable<ReleaseNotes["notes"]>> {
  const read = await api.get<ReleaseNotes>(`/installations/${installationId}/diary/release-notes`, {
    query: {
      days: asked.days, repository: asked.repository || undefined, kind: asked.kind || undefined,
      rule: asked.rule || undefined, q: asked.q || undefined,
    },
  });
  if (read.notes === null) throw new Unread();
  return read.notes;
}

/** The sections of release notes, in the server's order. */
export const NOTE_SECTIONS = ["feat", "fix", "rest"] as const;

/** A change as notes of ONE repository name it: `#123`, or the short sha of one that is no pull request. */
export function bareRef(item: Pick<NoteChange, "pr" | "sha">): string {
  return item.pr === null ? item.sha.slice(0, 7) : `#${item.pr}`;
}

/**
 * The notes as text to paste, IN THE SHAPE TODAY'S CONSOLE PASTES (`console_timeline.release_notes`): a heading a
 * section that holds something, each change `- {headline} ({ref})`, the sections a blank line apart. `named` puts the
 * repository's short name in each reference, for notes of every repository, where a bare number says nothing.
 */
export function releaseNotes(notes: NonNullable<ReleaseNotes["notes"]>, named: boolean): string {
  return NOTE_SECTIONS.filter((section) => notes[section].length > 0).map((section) =>
    [`## ${t(`export.notes.section.${section}`)}`, ...notes[section].map((item) => `- ${item.headline} (${named ? refOf(item) : bareRef(item)})`)].join("\n"),
  ).join("\n\n");
}

/** The browser's own download: a link to the text as a file, pressed and let go. */
export function browserSave(name: string, text: string, type: string): void {
  const address = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(address);
}
