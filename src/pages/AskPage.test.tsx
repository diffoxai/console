import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ApiProblem, problemOf, Unreachable } from "../api/problem";
import type { Conversation, ConversationList, Question } from "../api/types";
import { linesOf } from "../ask/Answer";
import { askedAt, askRefusal, failureSaid, RAIL_TALKS, suggestionSaid } from "../ask/asks";
import { language } from "../i18n/language";
import { dayOf } from "../i18n/numbers";
import { tr } from "../i18n/tr";
import { show, TALKS, world } from "../test/console";
import answered from "../test/fixtures/ask_conversation_answered.json";
import thumbed from "../test/fixtures/ask_conversation_answered_thumbed.json";
import failedKeyMissing from "../test/fixtures/ask_conversation_failed_key_missing.json";
import failedNoCredit from "../test/fixtures/ask_conversation_failed_key_no_credit.json";
import failedKeyRefused from "../test/fixtures/ask_conversation_failed_key_refused.json";
import failedOther from "../test/fixtures/ask_conversation_failed_other.json";
import failedUnreadable from "../test/fixtures/ask_conversation_failed_repository_unreadable.json";
import talkMissing from "../test/fixtures/ask_conversation_missing.json";
import pending from "../test/fixtures/ask_conversation_pending.json";
import talkUnreadable from "../test/fixtures/ask_conversation_unreadable.json";
import talks from "../test/fixtures/ask_conversations.json";
import talksThree from "../test/fixtures/ask_conversations_limit_3.json";
import talksNone from "../test/fixtures/ask_conversations_none.json";
import talksNotAllowed from "../test/fixtures/ask_conversations_not_allowed.json";
import talksUnreadable from "../test/fixtures/ask_conversations_unreadable.json";
import thumbDown from "../test/fixtures/ask_feedback_down.json";
import thumbGone from "../test/fixtures/ask_feedback_gone.json";
import thumbUp from "../test/fixtures/ask_feedback_up.json";
import notAllowed from "../test/fixtures/ask_question_account_not_allowed.json";
import answerPending from "../test/fixtures/ask_question_answer_pending.json";
import asked from "../test/fixtures/ask_question_asked.json";
import askedTalk from "../test/fixtures/ask_question_asked_conversation.json";
import askedTalkAnswered from "../test/fixtures/ask_question_asked_conversation_answered.json";
import codeScan from "../test/fixtures/ask_question_code_scan.json";
import questionEmpty from "../test/fixtures/ask_question_empty.json";
import followed from "../test/fixtures/ask_question_followed.json";
import followedTalk from "../test/fixtures/ask_question_followed_conversation.json";
import githubDown from "../test/fixtures/ask_question_github_unavailable.json";
import keyMissing from "../test/fixtures/ask_question_key_missing.json";
import notFound from "../test/fixtures/ask_question_not_found.json";
import rateLimited from "../test/fixtures/ask_question_rate_limited.json";
import tooLong from "../test/fixtures/ask_question_too_long.json";
import { answer, type Asked, type Recorded } from "../test/server";

const say = (key: keyof typeof tr, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((words, [name, value]) => words.replace(`{${name}}`, String(value)), tr[key] as string);
const box = talks.body.ask;
const [API, WEB] = box.repositories as [{ repository_id: number; full_name: string }, { repository_id: number; full_name: string }];
const field = () => screen.findByRole("textbox", { name: tr["ask.box.label"] });
const sendButton = () => screen.getByRole("button", { name: tr["ask.box.send"] });
const posts = (all: Asked[]) => all.filter((one) => one.method !== "GET");
const reads = (all: Asked[], tail: string) => all.filter((one) => one.method === "GET" && one.path.endsWith(tail));
const idOf = (talk: Recorded) => (talk.body as Conversation).conversation_id;
/** What was asked, in the order the page draws it. */
const bubbles = () => [...document.querySelectorAll(".asked-text")].map((one) => one.textContent);
/** A world that answers `POST …/questions` with `to`, and reads by the end of their path, each answer used in turn. */
function asking(to: Recorded | null, readsBy: Record<string, Recorded[]> = {}) {
  const left = Object.fromEntries(Object.entries(readsBy).map(([key, all]) => [key, [...all]]));
  return world({
    reply: (one) => {
      if (one.method === "POST" && one.path.endsWith("/questions") && to !== null) return to;
      const key = one.method === "GET" ? Object.keys(left).find((tail) => one.path.endsWith(tail)) : undefined;
      if (key === undefined) return undefined;
      const all = left[key] as Recorded[];
      return all.length > 1 ? all.shift() : all[0];
    },
  });
}

describe("a new question", () => {
  it("draws the box on the first repository it may ask about, and the server's suggestions as places to start", async () => {
    const { services, asked: all } = world();
    show("/a/21/ask", services);
    expect(await screen.findByRole("heading", { level: 1, name: tr["ask.title"] })).toBeInTheDocument();
    expect(await field()).toHaveValue("");
    const repo = screen.getByRole("combobox", { name: tr["ask.box.repo"] });
    expect(repo).toHaveValue(String(API.repository_id));
    expect(within(repo).getAllByRole("option").map((one) => one.textContent)).toEqual(box.repositories.map((one) => one.full_name));
    expect(sendButton()).toBeDisabled();
    expect(box.suggestions).toEqual(["what_it_does", "newcomer"]);
    const starts = within(screen.getByRole("region", { name: say("ask.starts", { repo: API.full_name }) }));
    expect(starts.getAllByRole("button").map((one) => one.textContent))
      .toEqual([tr["ask.suggest.what_it_does"], tr["ask.suggest.newcomer"]]);
    // a suggestion writes its question in the box, and sends nothing: the person does
    await userEvent.click(starts.getByRole("button", { name: tr["ask.suggest.newcomer"] }));
    expect(await field()).toHaveValue(tr["ask.suggest.newcomer"]);
    expect(await field()).toHaveFocus();
    expect(sendButton()).toBeEnabled();
    expect(posts(all)).toEqual([]);
  });

  it("names the repository without a picker where there is one to ask about", async () => {
    // THE RECORDED LIST WITH ONE REPOSITORY IN ITS BOX: the recordings' person sees two
    const one = { ...talks, body: { ...talks.body, ask: { ...box, repositories: [API] } } };
    const { services, asked: all } = asking(asked, { "/21/conversations": [one], [`/conversations/${asked.body.conversation_id}`]: [askedTalk] });
    show("/a/21/ask", services);
    await field();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(document.querySelector(".composer-repo")).toHaveTextContent(`${tr["ask.box.repo"]}: ${API.full_name}`);
    await userEvent.type(await field(), "Is it on?{Enter}");
    await waitFor(() => expect(posts(all)).toHaveLength(1));
    expect((posts(all)[0]?.body as { repository_id: number }).repository_id).toBe(API.repository_id);
  });

  it("asks when Enter is pressed, of the repository chosen, and gives way to the conversation where the answer arrives", async () => {
    const tail = `/conversations/${asked.body.conversation_id}`;
    const { services, asked: all } = asking(asked, { [tail]: [askedTalk, askedTalk, askedTalkAnswered] });
    show("/a/21/ask", services);
    await userEvent.type(await field(), "  What does INVITE_ONLY do?{Shift>}{Enter}{/Shift}");
    expect(posts(all)).toEqual([]);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: tr["ask.box.repo"] }), String(WEB.repository_id));
    expect(screen.getByRole("region", { name: say("ask.starts", { repo: WEB.full_name }) })).toBeInTheDocument();
    await userEvent.type(await field(), "And why?  {Enter}");
    // the conversation: the question, and diffox writing
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(tr["ask.pending"]));
    expect(posts(all).map((one) => [one.method, one.path, one.body])).toEqual([["POST", "/api/v1/installations/21/questions", {
      repository_id: WEB.repository_id, text: "What does INVITE_ONLY do?\nAnd why?", lang: language(),
    }]]);
    expect(bubbles()).toEqual(askedTalk.body.questions.map((question) => question.text));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(tr["ask.follow.pending"])).toBeInTheDocument();
    // the side menu's list is read again: it holds a conversation more than it did
    await waitFor(() => expect(reads(all, "/21/conversations")).toHaveLength(2));
    // read again until the answer is there, and then no more
    expect(await screen.findByRole("region", { name: tr["ask.answer.label"] })).toHaveTextContent("No.");
    const read = reads(all, tail).length;
    expect(read).toBe(3);
    await new Promise((done) => setTimeout(done, 120));
    expect(reads(all, tail)).toHaveLength(read);
    expect(screen.queryByRole("status")).toBeNull();
    expect(await screen.findByRole("textbox", { name: tr["ask.box.label"] })).toBeInTheDocument();
    expect(posts(all)).toHaveLength(1);
  });

  it("sends nothing for an empty box, and nothing twice", async () => {
    const { services, asked: all } = asking(asked, { [`/conversations/${asked.body.conversation_id}`]: [askedTalk] });
    show("/a/21/ask", services);
    await userEvent.type(await field(), "   {Enter}");
    expect(posts(all)).toEqual([]);
    expect(sendButton()).toBeDisabled();
    const form = (await field()).closest("form") as HTMLFormElement;
    fireEvent.change(await field(), { target: { value: "once?" } });
    // FROM THE MOMENT IT IS SENT THE BOX IS SHUT UNTIL THE PAGE HAS GIVEN WAY: every state the page passes through is
    // watched, and whenever the button is found open the form is sent again, as a second Enter would
    let opened = 0;
    const watch = new MutationObserver(() => {
      const button = document.querySelector<HTMLButtonElement>("button.send");
      if (button !== null && !button.disabled) {
        opened += 1;
        fireEvent.submit(form);
      }
    });
    fireEvent.submit(form);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true });
    fireEvent.submit(form);
    await screen.findByText(tr["ask.pending"]);
    watch.disconnect();
    expect(opened).toBe(0);
    expect(posts(all)).toHaveLength(1);
  });

  it.each([
    ["too long", tooLong, say("ask.refused.long", { most: tooLong.body.most })],
    ["asked of an account with no key", keyMissing, tr["ask.refused.key"]],
    ["one too many this hour", rateLimited, tr["ask.refused.many"]],
    ["asked of an account that is not on", notAllowed, tr["ask.refused.account"]],
    ["asked while GitHub is silent", githubDown, tr["ask.refused.github"]],
    ["about a repository the person no longer sees", notFound, tr["ask.refused.gone"]],
  ] as const)("says why a question that is %s was not taken, and keeps it in the box", async (_why, refusal, words) => {
    const { services, asked: all } = asking(refusal);
    show("/a/21/ask", services);
    await userEvent.type(await field(), "Is it on?{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(words);
    expect(await field()).toHaveValue("Is it on?");
    expect(sendButton()).toBeEnabled();
    expect(posts(all)).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: tr["ask.title"] })).toBeInTheDocument();
  });

  it("says the server could not be reached when a question got no answer", async () => {
    const { services } = world({ reply: (one) => { if (one.method === "POST") throw new TypeError("Failed to fetch"); return undefined; } });
    show("/a/21/ask", services);
    await userEvent.type(await field(), "Is it on?{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["ask.refused.unreachable"]);
  });

  it("says a code scan was started when what was sent is the command to scan, and stays", async () => {
    const { services } = asking(codeScan);
    show("/a/21/ask", services);
    expect(codeScan.body.kind).toBe("code_scan");
    await userEvent.type(await field(), "Scan the code{Enter}");
    expect(await screen.findByText(tr["ask.scan.started"])).toBeInTheDocument();
    expect(await field()).toHaveValue("");
    expect(screen.getByRole("heading", { level: 1, name: tr["ask.title"] })).toBeInTheDocument();
  });

  it.each([
    ["GitHub did not give the list", talksUnreadable as Recorded, "ask.none.unreadable"],
    ["the account is not on", talksNotAllowed as Recorded, "ask.none.off"],
    // THE RECORDED ANSWER WITH ITS STATE CHANGED: a person GitHub shows no repository, which the recordings' world has none of
    ["GitHub shows the person no repository", { ...talksUnreadable, body: { ...talksUnreadable.body, state: "no_repository" } } as Recorded, "ask.none.no_repository"],
  ] as const)("draws no box where %s, and says why", async (_why, list, words) => {
    const { services } = asking(null, { "/21/conversations": [list] });
    show("/a/21/ask", services);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(tr[words]));
    expect((list.body as ConversationList).ask).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: tr["ask.box.send"] })).toBeNull();
  });
});

describe("a conversation", () => {
  const first = answered.body.questions[0] as unknown as Question;
  const tail = `/conversations/${answered.body.conversation_id}`;

  it("draws each question with when it was asked, and the answer as text with the lines it cites", async () => {
    const { services, asked: all } = world();
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    const [one, two] = await screen.findAllByRole("region", { name: tr["ask.answer.label"] }) as [HTMLElement, HTMLElement];
    expect(answered.body.questions).toHaveLength(2);
    // the page is headed by what was asked first, for a reader who hears the page
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(answered.body.questions[0]?.text ?? "");
    expect(bubbles()).toEqual(answered.body.questions.map((question) => question.text));
    for (const question of answered.body.questions) {
      expect(screen.getAllByText(`${answered.body.repository.full_name}, ${askedAt(question.asked_at, dayOf)}`).length).toBeGreaterThan(0);
    }
    expect(one).toHaveTextContent(say("ask.answer.read", { n: first.read.files ?? -1 }));
    // bold, a citation of one line, one of a range, a commit, a list with code in it
    expect(one.querySelector("strong")).toHaveTextContent("No.");
    const links = within(one).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["src/env.ts:2", "src/app.ts:10-12", "1412945"]);
    const sources = first.answer?.sources ?? [];
    expect(links.slice(0, 2).map((link) => link.getAttribute("href"))).toEqual(sources.map((source) => source.url));
    expect(links.every((link) => link.getAttribute("href")?.startsWith("https://github.com/acme/api/"))).toBe(true);
    expect([...one.querySelectorAll(".answer-list li")].map((item) => item.textContent)).toEqual(["one", "two"]);
    expect(one.querySelector(".answer-list code")).toHaveTextContent("two");
    // the lines it quotes, the cited one marked
    const excerpt = first.answer?.excerpt;
    const lines = [...one.querySelectorAll(".code li")];
    expect(lines.map((line) => line.querySelector("code")?.textContent)).toEqual(excerpt?.lines.map((line) => line.text));
    expect(lines.map((line) => line.classList.contains("flagged"))).toEqual(excerpt?.lines.map((line) => line.cited));
    expect(excerpt?.lines.map((line) => line.cited)).toEqual([false, true, false]);
    expect(one).toHaveTextContent(`${excerpt?.path}:${linesOf(excerpt?.start ?? 0, excerpt?.end ?? 0)}`);
    expect(one.querySelector("ul.answer-list")).not.toBeNull();
    expect(one.querySelectorAll(".answer-body p br")).toHaveLength(0);
    expect(screen.queryByText(tr["ask.failed.other"])).toBeNull();
    // the second answer quotes nothing
    expect(two.querySelector(".code")).toBeNull();
    expect(two).toHaveTextContent("Nothing else reads it.");
    // every question has ended: the page reads once, and the next question may be asked of the same repository
    expect(await field()).toHaveAttribute("placeholder", tr["ask.box.follow"]);
    expect(screen.queryByRole("combobox")).toBeNull();
    await new Promise((done) => setTimeout(done, 120));
    expect(reads(all, tail)).toHaveLength(1);
    expect(posts(all)).toEqual([]);
  });

  it("draws what the model wrote as text, never as markup, and links only to GitHub", async () => {
    // THE RECORDED ANSWER WITH ITS WORDS CHANGED: markup where text was, and a citation whose address is not GitHub's
    const [question, ...rest] = answered.body.questions;
    const hostile = {
      ...question,
      read: { searches: null, files: null, changes: null },
      answer: {
        ...question?.answer,
        blocks: [
          { type: "paragraph", lines: [[
            { t: "text", text: "<img src=x onerror=alert(1)><b>bold</b>" },
            { t: "cite", n: 1, path: "src/env.ts", start: 2, end: 2, url: "javascript:alert(1)" },
            { t: "commit", text: "1412945", sha: "1412945", url: "https://example.com/commit/1412945" },
          ], [{ t: "text", text: "a second line" }]] },
          { type: "list", ordered: true, items: [[{ t: "text", text: "first" }], [{ t: "text", text: "then" }]] },
        ],
      },
    };
    const { services } = asking(null, { [tail]: [{ ...answered, body: { ...answered.body, questions: [hostile, ...rest] } }] });
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    const [one] = await screen.findAllByRole("region", { name: tr["ask.answer.label"] }) as [HTMLElement];
    expect(one).toHaveTextContent("<img src=x onerror=alert(1)><b>bold</b>");
    expect(one.querySelector("img, b")).toBeNull();
    expect(one.querySelector(".answer-body")).toHaveTextContent("src/env.ts:2");
    expect(one.querySelector(".answer-body")).toHaveTextContent("1412945");
    expect(within(one).queryAllByRole("link")).toEqual([]);
    // and what no recording holds of an answer's shape: a paragraph's second line under its first, a numbered list,
    // and an answer that counted no file says nothing of how many it read
    expect(one.querySelectorAll(".answer-body p br")).toHaveLength(1);
    expect([...one.querySelectorAll("ol.answer-list li")].map((item) => item.textContent)).toEqual(["first", "then"]);
    expect(one.querySelector("ul.answer-list")).toBeNull();
    expect(one.querySelector(".answer-head")?.textContent).toBe(tr.brand);
  });

  it("asks the next question in the same conversation, and waits for its answer", async () => {
    const mine = `/conversations/${askedTalkAnswered.body.conversation_id}`;
    // THE RECORDED FOLLOW-UP WITH ITS ANSWER WRITTEN IN: the recording stops while the second answer is coming
    const [q0, q1] = followedTalk.body.questions;
    const done = { ...followedTalk, body: { ...followedTalk.body, can_follow_up: true, questions: [q0, { ...q1, state: "answered", answer: q0?.answer }] } };
    const { services, asked: all } = asking(followed, { [mine]: [askedTalkAnswered, followedTalk, done] });
    show(`/a/21/ask/${askedTalkAnswered.body.conversation_id}`, services);
    await userEvent.type(await field(), "And where is it read?{Enter}");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(tr["ask.pending"]));
    expect(posts(all).map((one) => one.body)).toEqual([{
      repository_id: askedTalkAnswered.body.repository.repository_id, text: "And where is it read?", lang: language(),
      conversation_id: askedTalkAnswered.body.conversation_id,
    }]);
    expect(followedTalk.body.questions).toHaveLength(2);
    expect(bubbles()).toEqual(followedTalk.body.questions.map((question) => question.text));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(followedTalk.body.can_follow_up).toBe(false);
    // once it is answered the box is back, and what was asked is not left in it
    expect(await field()).toHaveValue("");
    expect(screen.getAllByRole("region", { name: tr["ask.answer.label"] })).toHaveLength(2);
    expect(posts(all)).toHaveLength(1);
  });

  it("says a question could not be asked while an answer is still coming, and keeps it in the box", async () => {
    const { services } = asking(answerPending);
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    await userEvent.type(await field(), "And then?{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["ask.refused.pending"]);
    expect(await field()).toHaveValue("And then?");
  });

  it.each([
    [failedKeyRefused, "ask.failed.key_refused"], [failedNoCredit, "ask.failed.key_no_credit"],
    [failedKeyMissing, "ask.failed.key_missing"], [failedUnreadable, "ask.failed.repository_unreadable"],
    [failedOther, "ask.failed.other"],
  ] as const)("says why a question was not answered, and asks nothing again (%#)", async (talk, words) => {
    const { services, asked: all } = world();
    show(`/a/21/ask/${talk.body.conversation_id}`, services);
    expect(await screen.findByText(tr[words])).toBeInTheDocument();
    expect(talk.body.questions[0]?.state).toBe("failed");
    expect(screen.queryByRole("region", { name: tr["ask.answer.label"] })).toBeNull();
    expect(screen.queryByRole("group", { name: tr["ask.thumbs"] })).toBeNull();
    await new Promise((done) => setTimeout(done, 80));
    expect(posts(all)).toEqual([]);
    expect(reads(all, `/conversations/${talk.body.conversation_id}`)).toHaveLength(1);
  });

  it("keeps reading while an answer is coming, and offers no box until it is there", async () => {
    const { services, asked: all } = world();
    const { unmount } = show(`/a/21/ask/${pending.body.conversation_id}`, services);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(tr["ask.pending"]));
    expect(pending.body.can_follow_up).toBe(false);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(tr["ask.follow.pending"])).toBeInTheDocument();
    const mine = `/conversations/${pending.body.conversation_id}`;
    await waitFor(() => expect(reads(all, mine).length).toBeGreaterThanOrEqual(3));
    unmount();
    const then = reads(all, mine).length;
    await new Promise((done) => setTimeout(done, 100));
    expect(reads(all, mine)).toHaveLength(then);
    expect(posts(all)).toEqual([]);
  });

  it("says a conversation that may not be followed is closed to new questions, in other words than for a wait", async () => {
    // THE RECORDED CONVERSATION WITH ONE WORD CHANGED: answered, and its account no longer on
    const shut = { ...answered, body: { ...answered.body, can_follow_up: false } };
    const { services } = asking(null, { [tail]: [shut] });
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    expect(await screen.findByText(tr["ask.follow.off"])).toBeInTheDocument();
    expect(screen.queryByText(tr["ask.follow.pending"])).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("puts the asker's thumb on an answer, takes it back, and turns it", async () => {
    const replies = [thumbUp, thumbGone, thumbDown];
    const { services, asked: all } = world({ reply: (one) => (one.method === "GET" ? undefined : replies.shift()) });
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    const [one] = await screen.findAllByRole("group", { name: tr["ask.thumbs"] }) as [HTMLElement];
    const up = within(one).getByRole("button", { name: tr["ask.thumb.up"] });
    const down = within(one).getByRole("button", { name: tr["ask.thumb.down"] });
    expect([up, down].map((button) => button.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
    await userEvent.click(up);
    await waitFor(() => expect(up).toHaveAttribute("aria-pressed", "true"));
    await userEvent.click(up);
    await waitFor(() => expect(up).toHaveAttribute("aria-pressed", "false"));
    await userEvent.click(down);
    await waitFor(() => expect(down).toHaveAttribute("aria-pressed", "true"));
    expect(up).toHaveAttribute("aria-pressed", "false");
    const where = `/api/v1/installations/21/questions/${first.question_id}/feedback`;
    expect(posts(all).map((sent) => [sent.method, sent.path, sent.body])).toEqual([
      ["PUT", where, { value: "up" }], ["DELETE", where, undefined], ["PUT", where, { value: "down" }],
    ]);
    // the other answer's thumbs did not move
    const [, other] = screen.getAllByRole("group", { name: tr["ask.thumbs"] }) as [HTMLElement, HTMLElement];
    expect(within(other).getAllByRole("button").map((button) => button.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  });

  it("draws a thumb the server holds as pressed", async () => {
    const { services } = asking(null, { [tail]: [thumbed] });
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    const [one] = await screen.findAllByRole("group", { name: tr["ask.thumbs"] }) as [HTMLElement];
    expect(thumbed.body.questions[0]?.feedback).toBe("up");
    expect(within(one).getByRole("button", { name: tr["ask.thumb.up"] })).toHaveAttribute("aria-pressed", "true");
    expect(within(one).getByRole("button", { name: tr["ask.thumb.down"] })).toHaveAttribute("aria-pressed", "false");
  });

  it("says a conversation that is not the person's or is not there is missing, and leads to a new question", async () => {
    const { services } = world();
    show("/a/21/ask/999999999", services);
    expect(talkMissing.status).toBe(404);
    expect(await screen.findByRole("heading", { level: 1, name: tr["ask.missing.title"] })).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByRole("link", { name: tr["nav.ask"] })).toHaveAttribute("href", "/a/21/ask");
  });

  it("says a conversation could not be read when GitHub is silent, as a failure and not as a missing one", async () => {
    const { services } = asking(null, { [tail]: [talkUnreadable] });
    show(`/a/21/ask/${answered.body.conversation_id}`, services);
    expect(talkUnreadable.status).toBe(503);
    expect(await screen.findByRole("alert")).toHaveTextContent(tr["load.failed"]);
    expect(screen.queryByRole("heading", { level: 1, name: tr["ask.missing.title"] })).toBeNull();
  });
});

describe("the conversations", () => {
  it("lists every conversation of the person's, the one asked in last first, each leading to itself", async () => {
    const { services } = world();
    show("/a/21/conversations", services);
    const list = within(await screen.findByRole("region", { name: tr["talks.title"] }));
    const rows = list.getAllByRole("link");
    expect(rows).toHaveLength(talks.body.items.length);
    expect(rows.map((row) => row.getAttribute("href"))).toEqual(talks.body.items.map((item) => `/a/21/ask/${item.conversation_id}`));
    const at = talks.body.items.map((item) => item.last_asked_at);
    expect([...at].sort().reverse()).toEqual(at);
    for (const [index, item] of talks.body.items.entries()) {
      const row = rows[index] as HTMLElement;
      expect(row).toHaveTextContent(item.first_question);
      expect(row).toHaveTextContent(`${item.repository.full_name}, ${askedAt(item.last_asked_at, dayOf)}, ${say("talks.questions", { n: item.questions })}`);
      const state = { pending: tr["talks.state.pending"], failed: tr["talks.state.failed"] }[item.state as "pending" | "failed"];
      if (state === undefined) {
        expect(row).not.toHaveTextContent(tr["talks.state.pending"]);
        expect(row).not.toHaveTextContent(tr["talks.state.failed"]);
      } else expect(row).toHaveTextContent(state);
    }
    expect(new Set(talks.body.items.map((item) => item.state))).toEqual(new Set(["answered", "pending", "failed"]));
  });

  it("says nothing was asked yet, and names a question that is no longer kept as that", async () => {
    const none = asking(null, { "/21/conversations": [talksNone] });
    const first = show("/a/21/conversations", none.services);
    expect(await screen.findByText(tr["talks.none"])).toBeInTheDocument();
    first.unmount();
    // THE RECORDED LIST WITH ONE QUESTION FORGOTTEN: questions are kept for a while, and a recording is younger than that
    const [item, ...rest] = talks.body.items;
    const forgotten = asking(null, { "/21/conversations": [{ ...talks, body: { ...talks.body, items: [{ ...item, first_question: null }, ...rest] } }] });
    show("/a/21/conversations", forgotten.services);
    const rows = within(await screen.findByRole("region", { name: tr["talks.title"] })).getAllByRole("link");
    expect(rows[0]).toHaveTextContent(tr["talks.forgotten"]);
    expect(rows[1]).not.toHaveTextContent(tr["talks.forgotten"]);
    // the side menu names it the same way
    const named = within(screen.getByRole("navigation", { name: tr["nav.talks"] })).getAllByRole("link").map((link) => link.textContent);
    expect(named.slice(1, 3)).toEqual([tr["talks.forgotten"], rest[0]?.first_question]);
  });

  it("says how many it lists where the server answered fewer than the person has, and only there", async () => {
    expect(talksThree.body.limited).toBe(true);
    const cut = asking(null, { "/21/conversations": [talksThree] });
    const first = show("/a/21/conversations", cut.services);
    const list = await screen.findByRole("region", { name: tr["talks.title"] });
    expect(within(list).getByRole("status")).toHaveTextContent(say("talks.cut", { n: talksThree.body.items.length }));
    first.unmount();
    // the whole list says nothing of a cut
    expect(talks.body.limited).toBe(false);
    const whole = world();
    const second = show("/a/21/conversations", whole.services);
    expect(within(await screen.findByRole("region", { name: tr["talks.title"] })).queryByRole("status")).toBeNull();
    second.unmount();
    // THE RECORDED LIST WITHOUT THE WORD: a server older than `limited` says nothing, and the page claims nothing for it
    const { limited: _limited, ...older } = talksThree.body;
    const silent = asking(null, { "/21/conversations": [{ ...talksThree, body: older }] });
    show("/a/21/conversations", silent.services);
    expect(within(await screen.findByRole("region", { name: tr["talks.title"] })).queryByRole("status")).toBeNull();
  });

  it("says GitHub did not give the list, and lists nothing as if nothing was asked", async () => {
    const { services } = asking(null, { "/21/conversations": [talksUnreadable] });
    show("/a/21/conversations", services);
    expect(await screen.findByText(tr["ask.none.unreadable"])).toBeInTheDocument();
    expect(screen.queryByText(tr["talks.none"])).toBeNull();
  });
});

describe("the questions in the side menu", () => {
  const menu = () => screen.findByRole("navigation", { name: tr["nav.talks"] });

  it("names the way to a new question, the conversations asked in last, and the way to all of them, on any screen", async () => {
    const { services } = world();
    show("/a/21/reviews", services);
    const links = within(await menu()).getAllByRole("link");
    expect(await menu()).toHaveTextContent(tr["nav.talks.recent"]);
    expect(talks.body.items.length).toBeGreaterThan(RAIL_TALKS);
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [tr["nav.ask"], "/a/21/ask"],
      ...talks.body.items.slice(0, RAIL_TALKS).map((item) => [item.first_question, `/a/21/ask/${item.conversation_id}`]),
      [tr["nav.talks.all"], "/a/21/conversations"],
    ]);
  });

  it("names every conversation where there are few, and only the new question where there is none", async () => {
    const few = asking(null, { "/21/conversations": [talksThree] });
    const first = show("/a/21/reviews", few.services);
    expect(talksThree.body.items.length).toBeLessThan(RAIL_TALKS);
    expect(within(await menu()).getAllByRole("link")).toHaveLength(talksThree.body.items.length + 2);
    first.unmount();
    const none = asking(null, { "/21/conversations": [talksNone] });
    show("/a/21/reviews", none.services);
    expect(within(await menu()).getAllByRole("link").map((link) => link.textContent)).toEqual([tr["nav.ask"]]);
    // nothing is headed "recent" where nothing was asked
    expect(await menu()).not.toHaveTextContent(tr["nav.talks.recent"]);
  });

  it("draws nothing where the person can ask nothing and has asked nothing, and no new question where the account is not on", async () => {
    const silent = asking(null, { "/21/conversations": [talksUnreadable] });
    const first = show("/a/21/reviews", silent.services);
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(reads(silent.asked, "/21/conversations")).toHaveLength(1));
    expect(screen.queryByRole("navigation", { name: tr["nav.talks"] })).toBeNull();
    first.unmount();
    const off = asking(null, { "/21/conversations": [talksNotAllowed] });
    show("/a/21/reviews", off.services);
    const links = within(await menu()).getAllByRole("link").map((link) => link.textContent);
    expect(talksNotAllowed.body.items).toHaveLength(1);
    expect(links).toEqual([talksNotAllowed.body.items[0]?.first_question, tr["nav.talks.all"]]);
  });
});

describe("the words of the question box", () => {
  const recorded = (one: Recorded) => problemOf(answer(one));

  it("words each refusal the server recorded by its code", async () => {
    const said = async (one: Recorded) => askRefusal(await recorded(one));
    const all: [Recorded, string][] = [
      [questionEmpty, tr["ask.refused.empty"]], [tooLong, say("ask.refused.long", { most: tooLong.body.most })],
      [keyMissing, tr["ask.refused.key"]], [rateLimited, tr["ask.refused.many"]], [answerPending, tr["ask.refused.pending"]],
      [notAllowed, tr["ask.refused.account"]], [githubDown, tr["ask.refused.github"]], [notFound, tr["ask.refused.gone"]],
    ];
    for (const [one, words] of all) expect(await said(one)).toBe(words);
    expect(new Set(all.map(([, words]) => words)).size).toBe(all.length - 0);
    expect(askRefusal(new ApiProblem(400, "question_too_long"))).toBe(tr["ask.refused.any"]);
    expect(askRefusal(new ApiProblem(500, "internal_error"))).toBe(tr["ask.refused.any"]);
    expect(askRefusal(new Error("anything"))).toBe(tr["ask.refused.any"]);
    expect(askRefusal(new Unreachable())).toBe(tr["ask.refused.unreachable"]);
  });

  it("offers the server's suggestions it has words for, and never the command to scan", () => {
    expect(["what_changed", "what_it_does", "newcomer"].map(suggestionSaid))
      .toEqual([tr["ask.suggest.what_changed"], tr["ask.suggest.what_it_does"], tr["ask.suggest.newcomer"]]);
    expect([suggestionSaid("scan_code"), suggestionSaid("something_new")]).toEqual([null, null]);
  });

  it("says a failure it has no words for as the plain one, and writes lines and instants one way", () => {
    expect([failureSaid("something_new"), failureSaid(null)]).toEqual([tr["ask.failed.other"], tr["ask.failed.other"]]);
    expect([linesOf(2, 2), linesOf(10, 12)]).toEqual(["2", "10-12"]);
    expect(askedAt("2026-12-09T23:16:30Z", dayOf)).toBe("9 Ara 23:16 UTC");
    expect(TALKS.map(idOf).length).toBe(new Set(TALKS.map(idOf)).size);
  });
});
