# Recorded answers

Each file is one answer of the server's API, written by the server's own API tests as `{status, headers, body}`. They are
what the console's tests read, so a type or a message here is checked against what the server says and not against what
somebody remembered.

THE ACCOUNTS, REPOSITORIES, PEOPLE, TITLES, COMMIT IDS, PATHS AND FINDINGS IN THEM ARE MADE UP. What an answer keeps is
its shape: its fields, its counts and its dates. After recording:
- every token was replaced by a made-up one of the same length and alphabet;
- the signed-in login is `octocat`, and every request id is zeros;
- every other person is `person-1`, `person-2`, … (the same stand-in in every `diary_*` and `repo_*` file), and a bot is
  named as a bot;
- the answers about merged changes were shaped after two real histories of merged pull requests, and every title, commit
  id, path and area name in them was replaced by a made-up one, the same in every file, in the brackets of a title too
  (`feat(zakesopi): …`). A made-up path keeps its length, its extension and the folder names the server's rules read.

`dashboard_7`, `dashboard_30` and `dashboard_90` were recorded on 2026-12-09, the first to answer `by_day` and
`fixed_before_merge_previous`: one account with a month of reviews, installed 75 days before, so the ninety days hold
days that are not on record.

`reviews` and `pull_titles` are the same account's, recorded the same day: the thirty days' reviews, newest first, and
the titles of the first six as a stand-in GitHub gave them (the server reads titles from GitHub as the person reading,
and keeps none).

`home` is another account of the server's own tests: one that has notes (a live key in a repository, and three of the
repository log's attention rules). The people its changes name are numbered on their own here.
`findings_blocking_unchanged`, `finding_sentences` and `finding_lines` are the first account's again: the blocking
findings that merged as they were, and what a stand-in GitHub gave for the first four (a sentence a comment, and one
file).

`pulls_*` and `pulls_summary_*` are the reviewed pull requests' two reads (`…/pulls`, `…/pulls/summary`), recorded on
2026-12-09, the first to answer them in this shape: the first account again, with a pull request for every ending the
server decides and a month of others, ten rows a page. Each list was recorded with one thing asked beside the period,
which its name says: the second page, a tab, a search that finds two (`#15`) and one that finds none, one repository
(`acme/web`), seven days. `pulls_unreadable` and `pulls_summary_unreadable` are the second account's while GitHub
would not say which repositories the member sees.

`findings_30*`, `findings_7` and `findings_summary_*` are the findings list (`…/findings`) and what the findings
screen draws above it (`…/findings/summary`), recorded on 2026-12-10, the first to answer the summary: the same
month-long world as the pull requests', with its findings given categories and reactions. Each list was recorded with
one thing asked beside the period, which its name says: the second page, the blocking class, the unchanged outcome,
the security category, a search that finds one (`pay`) and one that finds none, one repository (`acme/web`), seven
days. The two `*_unreadable` ones are the second account's while GitHub would not say which repositories the member
sees.

`security*` are the security reads (`…/security`, `…/security/problems/{id}`, `…/repositories/{id}/scan-report`),
recorded on 2026-12-10 over the server's own security tests' world, which is the scanners' own output: a tree read by
the secret scanner (a live-format key built at run time), the agent and CI checks, a recorded advisory answer, and two
code findings. `security` is the whole account's; `security_api` one repository's; one a kind (`security_secret`, …);
`security_page_2` a second page of two; `security_problem_*` one problem whole a kind; `security_member` and
`security_unreadable` the second account's. NO SECRET'S VALUE IS IN ANY OF THEM: the server masks what a check stores
before it answers, and the recordings were searched for a full-format key before they were kept.

`diary_timeline_*` are the repository log's read (`…/diary/timeline`, asked with `all=true` and twenty-five rows a
page), recorded on 2026-12-10, the first whose dots say which attention rules their change tripped. The world is the
server's own diary tests': a month and more of merged pull requests in two repositories, a change a review wrote
findings on, and releases. One file a thing asked beside the period: a second page, one kind (`fix`), a search that
finds one (`reviewed`), one repository (`acme/api`), seven days, ninety days. `diary_timeline_unreadable` is the
second account's while GitHub would not say which repositories the member sees.

`review_*` are one review whole (`…/reviews/{id}`) and `review_*_findings` the findings it showed
(`…/reviews/{id}/findings`), recorded on 2026-12-10 over the pull requests' world: a review with a finding merged
unchanged and one changed (`mixed`), one whose findings were changed and one has no word (`fixed`), one with a
critical finding merged as it was (`critical`), one on an open pull request (`open`), one that found nothing
(`clean`), one that ended without running (`stopped`) and one that could not read every file (`partial`).
`review_missing` is the answer to a review that is not there.

`settings_*` are the settings screen's requests, recorded on 2026-12-10 over the server's own settings and key tests'
world: the account the person owns (`acme`, three repositories, one of them the App no longer reaches) and the one
where they are a member (`beta`). THE READS: `settings_repositories*` (`…/repositories`), `settings_account*`
(`…/settings`) and `settings_key_*` (`…/key`), each with its `etag` header where the reader is an owner; `*_member`
are the member's, `*_unreadable` the lists while GitHub would not give them, `*_plain` a server that offers no second
product and no code scan, `settings_key_no_vault` a server that cannot keep a key. THE SAVES are each one change from
what the reader found, named for what was sent: `settings_repository_*` (`PATCH …/repositories/{id}/settings`),
`settings_every_*` (one branch added to each reachable repository in turn), `settings_account_*` (`PATCH …/settings`),
`settings_key_saved` and `settings_key_removed` (`PUT` and `DELETE …/key`). THE REFUSALS are the server's own:
`*_stale` (412, a save over a tag that moved), `*_forbidden` (403, the member),
`settings_repository_github_unavailable` (503), `settings_repository_bad_branch`, `settings_repository_not_offered`
and `settings_account_out_of_range` (400, each naming its field), and the key's (`key_shape`, `key_empty`,
`key_refused`, `key_unreachable`, `key_vault_unavailable`). NO KEY IS IN ANY OF THEM: a key's request body was never
recorded, the answers hold a key's last four characters alone, and the files were searched for a key of the full shape
before they were kept.

`ask_*` are the question box's requests, recorded on 2026-12-10, the first whose list says whether it was cut
(`limited`; `ask_conversations_limit_3` is one that was), over the server's own question tests' world: one person, two
repositories they may ask about (`acme/api`, `acme/web`), and a third only the App sees. THE READS:
`ask_conversations*` (`…/conversations`: seven conversations the one asked in last first, the same cut at three, none
yet, an account that is not on, and the list while GitHub would not give it) and `ask_conversation_*`
(`…/conversations/{id}`: one answered twice, the same with the asker's thumb on it, one whose answer is coming, one
for each reason a question is not answered, one that is not there, and one while GitHub is silent). THE ASKS:
`ask_question_asked` and `ask_question_followed` (`POST …/questions`, each with the conversation as it read just
after, and the first again once its answer was written in), `ask_question_code_scan` (the command to scan), and the
refusals by their code. THE THUMBS: `ask_feedback_*` (`PUT` and `DELETE …/questions/{id}/feedback`). The answers' text
is the tests' own; nothing a model wrote is in them.

`security_writable`, `security_after_*`, `security_rule_check_*`, `security_code_scan_*`, `security_closure_*` and
`security_code_*` are what a reader starts on the security screen, recorded on 2026-12-10 over the server's own
security writes' world (the account stores a key of its own, and its checks were queued an hour before): a rule check
asked for (`202`) and asked again at once (`429`, with how long to wait), a code scan asked for and asked again while
it waits (`created: false`), the screen as it read after each, a code scan's issue before it was closed, the closing's
answer and the screen after it, and the refusals by their code (no key, a repository the code scan is not switched on
for, GitHub silent, an account that is not on).

`home_first_day*` are the opening page's read (`…/home`) on an account's first day, while none of its reviews has
finished, recorded on 2026-12-10 over the server's own opening page tests' world: the owner's account with no key yet
(a key comes first), the same once a key is stored (`_keyed`), once every repository was checked (`_checked`), while
its first review runs (`_running`), while the account is not on (`_account`), the member's account (`_member`, who may
not store the key), and the owner's while GitHub would not give the list (`_unreadable`, where what the list would
have counted is `null`).

`reviews_csv*` and `diary_release_notes_*` are the two things the server itself hands over to take away, recorded on
2026-12-10: the reviews as its own sheet (`…/reviews.csv`, kept here as `text` with the `content-disposition` that
names the file and the `diffox-scope-state` that says how well the reader's repositories were read; `_cut` is the
member's sheet while GitHub's list went on past what was read, and `_unreadable` the refusal while GitHub would not
give it), and the timeline's matches as release notes (`…/diary/release-notes`: thirty days of the whole account, of
one repository, of the fixes alone, and the member's while GitHub was silent). The notes were recorded beside a fresh
recording of the whole repository log, so every person in them has the stand-in they have in the `diary_timeline_*`
files.

`diary_repositories_*` are the repositories screen's own read (`…/diary/repositories`), recorded on 2026-12-10 over
the server's own diary tests' world (shifted to end at the recording's noon; the answer holds counts, names, tags and
dates, and no person): the owner's account over seven, thirty and ninety days; the same thirty days with four more
repositories in sight (`_more`: one never read with one change, one whose only change is the period before's, one with
only a release, and one with nothing, which is counted and not listed); seven days of a read that stopped at its bound
(`_7_cut`, where nobody counted the quiet ones and `quiet` is `null`); the list as GitHub cut it (`_30_scope_cut`);
the member's one repository, never read (`_member`); and the member's while GitHub would not give the list
(`_unreadable`). `dashboard_30_diary` and `security_diary` are the dashboard and the security screen recorded IN THAT
SAME WORLD, so the repositories carry the ids the diary's answers carry and the screen that joins the three joins real
answers: two reviews, each merged with some findings changed and some as they were, and an account security is not on
for. `dashboard_30` and its siblings are another world's (the same two names under other ids), which is what a test of
"the dashboard does not name this repository" reads.

`repo_*` are what the server answers of ONE repository, for the repository's own screen, recorded on 2026-12-10 in the
same world and the same run as `diary_repositories_*` (so every person in them has the stand-in they have in the
`diary_timeline_*` files): the repository's own row (`_row`, `…/diary/repositories` asked of one repository), the insights'
health, files, people and areas (`…/diary/insights/{view}`), and its timeline where none was recorded before
(`diary_timeline_30_api` is `acme/api`'s thirty days). `acme/api` over thirty and ninety days: no change of it is a
fix, and its weeks differ. `acme/web` over thirty: fixes, a busy lane, and three weeks on record. `repo_member_*` are
the member's `beta/site`, which nobody read: one change, no week on record, no release. `repo_unknown_row_30` is the
server's refusal of a repository the reader's list does not offer (`400`).

`repo_*_summary_30*` and `repo_hot_*` are a repository's notes (`…/diary/summary` asked of one repository), recorded
in the same run: `acme/api`'s and `acme/web`'s, whose notes are all about the paths a change touched; `acme/api`'s
once its one review merged with its findings as they were (`_critical`: three critical findings on one change); and
`acme/hot`'s, a repository the recording itself wrote with the server's own writer and read ninety days back, so that
the two notes about a trend are real answers too: one file changed twelve times and fixed six (`hotspot`), and a
tested share that fell from every code change to one in thirteen (`untested`). `repo_member_summary_30` has no note.

`repo_*_shipped_*` are what shipped of one repository (`…/diary/shipped`), recorded on 2026-12-10 in the same run:
`acme/api`'s thirty and ninety days (one change is half an hour old and no release has carried it), `acme/web`'s
thirty (ten releases, fixes among what each carried), the member's `beta/site`, which shipped nothing (its one change
is no release's), and `repo_docs_shipped_7`, a repository nobody read with four releases the recording wrote by the
server's own writer: the newest is whole, the one before it is not (its stretch begins before the first change the
diary holds), and two carried none of the period's changes. `repo_shipped_no_repository` is the server's refusal of
the read asked of no repository (`400`).

`team_*` and `person_*` are the team screen's two reads and a person's own page, recorded on 2026-12-10 in the diary
tests' world, where the person signed in owns `acme` and is a member of `beta`. THE STAND-INS ARE NUMBERED ANEW HERE:
two more accounts were written for these recordings, so `person-N` in these files is not the `person-N` of the
`repo_*` and `diary_*` files. `team_people_*` is the people view (`…/diary/insights/people`) of every repository over
each period, and `team_hours_*` the hours; `_member` are the member's account's, where two people made a change, the
member's own page opens and the other's does not; `team_people_unreadable` is the member's while GitHub would not give
the list. One account of `acme`'s is known only by a name, and its `page` is `false` for the owner too. `person_7`,
`_30` and `_90` are one account's own page as the owner reads it (work of three kinds, in both repositories);
`person_member_self` the member's own, in a repository nobody read; `person_member_other` the server's refusal of the
member asking for somebody else's page, and `person_missing` of an account nobody is: the same `404`;
`person_unreadable` the member's own page while GitHub was silent.

`settings_people_*` are the account's settings where the server says who else may open a person's page
(`person_pages`), recorded on 2026-12-10 in the settings tests' world. The logins in them are the recording's own
inventions, nobody's. `_none` is the owner's read with nobody named; `_one` and `_two` the answers to naming `mona`,
then `Lisa` beside her (the server answers the list in its own order), and `_two_read` the read after them; `_removed`
the answer to taking `mona` off and `_cleared` to taking the last one off; `_full` the answer to naming as many as the
server keeps (`most`), and `_too_many` its refusal of one more; `_invalid` the refusal of a name that is no GitHub
login; `_stale` the refusal of a save over settings that moved (`412`). `_member` is the read of the other account,
where the person signed in is a member and `person_pages` is `null`, and `_forbidden` the refusal of their save there.

`meta` and `meta_unnamed` are `GET /meta` recorded on 2026-12-17, the first to answer `release`: the first with the
deploy's `release.txt` holding `v0.207`, the second with no file (`null`, as a server built by hand answers).
`settings_key_rate_limited` is the same day's refusal of a key sent past the hour's checks (`429`, with
`retry-after`), recorded in the key tests' world after ten keys Anthropic refused.

`meta` was recorded again on 2026-12-22, the first to answer `site_pages`: the site's own pages the server serves beside
the console. `meta_no_site` is the same day's answer of a server with no site installed and no release named. Neither is
what an older server says: `meta_unnamed` has no `site_pages` at all.
