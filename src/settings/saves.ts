import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { Api, Tagged } from "../api/client";
import { ApiProblem, Unreachable } from "../api/problem";
import type { AccountSettings, KeyState, RepositorySaved, RepositorySettings, RepositorySettingsList } from "../api/types";
import { useServices } from "../app/services";
import { t } from "../i18n";

/**
 * What the settings screen reads and saves.
 *
 * EACH OF THE THREE READS KEEPS ITS TAG, and a save sends back the tag of what the screen holds, so a save is never made
 * blind over somebody else's. A SAVE'S ANSWER IS WHAT THE SCREEN THEN SHOWS: the server answers what is stored, read back,
 * never what was sent, and the screen draws no change before that answer. SAVES TAKE TURNS (`useSaves`): each one decides
 * what to send from what the one before it left, so two quick changes are two changes and not one overwriting the other.
 */

const repositoriesKey = (installationId: number) => ["settings", installationId, "repositories"] as const;
const accountKey = (installationId: number) => ["settings", installationId, "account"] as const;
const keyKey = (installationId: number) => ["settings", installationId, "key"] as const;

/** Settings are read again each time the screen opens: a tag half a minute old is one a save is more likely to lose on. */
const FRESH = { staleTime: 0 } as const;

export function useRepositorySettings(installationId: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: repositoriesKey(installationId), ...FRESH,
    queryFn: ({ signal }) => api.read<RepositorySettingsList>(`/installations/${installationId}/repositories`, { signal }),
  });
}

export function useAccountSettings(installationId: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: accountKey(installationId), ...FRESH,
    queryFn: ({ signal }) => api.read<AccountSettings>(`/installations/${installationId}/settings`, { signal }),
  });
}

export function useKey(installationId: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: keyKey(installationId), ...FRESH,
    queryFn: ({ signal }) => api.read<KeyState>(`/installations/${installationId}/key`, { signal }),
  });
}

/** What a save needs to reach the server and what the screen holds. */
export interface Desk {
  api: Api;
  client: QueryClient;
  installationId: number;
}

/** What a repository's own settings are saved as: only the names sent change, and `null` puts one back to the account's. */
export type RepositoryChange = Partial<{
  mode: "automatic" | "manual" | null; product: "diffox" | "ultra" | null; code_scan: boolean | null; skip_branches: string[];
}>;

/** The repository as the screen holds it NOW, or nothing when the list is not held (it was never read, or is being
 *  read again). */
export function heldRepository(desk: Desk, repositoryId: number): RepositorySettings | undefined {
  return desk.client.getQueryData<Tagged<RepositorySettingsList>>(repositoriesKey(desk.installationId))
    ?.value.items.find((item) => item.repository.id === repositoryId);
}

/**
 * Saves one repository's settings and puts the server's answer in the list the screen holds. `change` is asked WHEN THE
 * SAVE'S TURN COMES, of the repository as it is held then; a change that answers nothing (there is nothing to do any
 * more) sends nothing.
 */
export async function saveRepository(desk: Desk, repositoryId: number,
                                     change: (held: RepositorySettings) => RepositoryChange | null): Promise<RepositorySaved | null> {
  const key = repositoriesKey(desk.installationId);
  const list = desk.client.getQueryData<Tagged<RepositorySettingsList>>(key);
  const held = list?.value.items.find((item) => item.repository.id === repositoryId);
  if (list === undefined || held === undefined) return null;
  const body = change(held);
  if (body === null) return null;
  const saved = await desk.api.write<RepositorySaved>(
    "PATCH", `/installations/${desk.installationId}/repositories/${repositoryId}/settings`, { body, ifMatch: list.tag });
  desk.client.setQueryData<Tagged<RepositorySettingsList>>(key, (now) => now === undefined ? now : {
    tag: saved.tag,
    value: { ...now.value, items: now.value.items.map((item) => (item.repository.id === repositoryId ? saved.value : item)) },
  });
  return saved.value;
}

/** What the account's own settings are saved as; `null` puts one back to its default. */
export type AccountChange = Partial<{
  product: "ultra" | null; lang: string | null; change_notes: boolean;
  limits: Partial<Record<"daily" | "weekly" | "per_pull_request", number | null>>;
  person_pages: { viewers: string[] };
}>;

/** Saves the account's settings and holds the server's answer. */
export async function saveAccount(desk: Desk, body: AccountChange): Promise<AccountSettings> {
  const key = accountKey(desk.installationId);
  const held = desk.client.getQueryData<Tagged<AccountSettings>>(key);
  const saved = await desk.api.write<AccountSettings>("PATCH", `/installations/${desk.installationId}/settings`,
                                                      { body, ifMatch: held?.tag });
  desk.client.setQueryData<Tagged<AccountSettings>>(key, saved);
  return saved.value;
}

/**
 * Saves who else may open a person's page. `change` is asked WHEN THE SAVE'S TURN COMES, of the logins the screen holds
 * then, so two quick changes are two changes; one that answers nothing (there is nothing to do any more) sends nothing.
 */
export async function saveViewers(desk: Desk, change: (held: string[]) => string[] | null): Promise<AccountSettings | null> {
  const held = desk.client.getQueryData<Tagged<AccountSettings>>(accountKey(desk.installationId))?.value.person_pages;
  if (held === undefined || held === null) return null;
  const viewers = change(held.viewers);
  return viewers === null ? null : saveAccount(desk, { person_pages: { viewers } });
}

/** What the screen holds of the key after a write: the write's answer, and whether the server can keep one as last read. */
function keep(desk: Desk, written: Tagged<KeyState>): void {
  desk.client.setQueryData<Tagged<KeyState>>(keyKey(desk.installationId), (now) => ({
    tag: written.tag, value: { ...written.value, vault_ready: now?.value.vault_ready },
  }));
  // the accounts list says whether each account has a key
  void desk.client.invalidateQueries({ queryKey: ["installations"] });
}

/**
 * Sends a key to be kept. 🔴 THE KEY IS A SECRET SOMEBODY ELSE PAYS FOR: it goes from the field into this one request's
 * body and nowhere else. It is put in no cache the console keeps (a read's, or a mutation's record of what it was
 * given), and the answer holds its last four characters alone.
 */
export async function keepKey(desk: Desk, key: string): Promise<KeyState> {
  const held = desk.client.getQueryData<Tagged<KeyState>>(keyKey(desk.installationId));
  const saved = await desk.api.write<KeyState>("PUT", `/installations/${desk.installationId}/key`,
                                               { body: { key }, ifMatch: held?.tag });
  keep(desk, saved);
  return saved.value;
}

/** Removes the account's key. */
export async function removeKey(desk: Desk): Promise<void> {
  const held = desk.client.getQueryData<Tagged<KeyState>>(keyKey(desk.installationId));
  keep(desk, await desk.api.write<KeyState>("DELETE", `/installations/${desk.installationId}/key`, { ifMatch: held?.tag }));
}

/** The words for a save the server refused, by the code it named. Its English `detail` is for a log and is never shown. */
export function refusalOf(error: unknown): string {
  if (error instanceof Unreachable) return t("settings.refused.unreachable");
  if (!(error instanceof ApiProblem)) return t("settings.refused.any");
  const fields = Array.isArray(error.extra.fields) ? (error.extra.fields as { name?: unknown; code?: unknown }[]) : [];
  const said = (code: string) => fields.some((field) => field.code === code);
  switch (error.code) {
    case "precondition_failed": return t("settings.refused.moved");
    case "forbidden": return t("settings.refused.forbidden");
    case "github_unavailable": return t("settings.refused.github");
    case "not_found": return t("settings.refused.gone");
    case "key_empty": case "key_shape": return t("settings.refused.key.shape");
    case "key_refused": return t("settings.refused.key.refused");
    case "key_unreachable": return t("settings.refused.key.unreachable");
    case "vault_unavailable": return t("settings.refused.key.vault");
    case "key_busy": return t("settings.refused.key.busy");
    case "key_rate_limited": return t("settings.refused.key.limited");
    case "validation_failed":
      if (fields.some((field) => field.name === "person_pages.viewers")) return t(said("too_many") ? "settings.refused.people.most" : "settings.refused.people.login");
      if (said("not_branches")) return t("settings.refused.branch");
      if (said("out_of_range")) return t("settings.refused.range");
      if (said("not_offered")) return t("settings.refused.offered");
      return t("settings.refused.any");
    default: return t("settings.refused.any");
  }
}

/** What the screen says of its saves, in one line at its head. */
export interface Said {
  tone: "idle" | "working" | "saved" | "refused";
  text: string;
}

/**
 * The screen's saves, one at a time in the order they were asked. `run` takes the work of one save, which answers the
 * words to say once it is kept. A SAVE THAT LOST TO SOMEBODY ELSE'S (`412`) reads the settings again, so the screen
 * shows what is stored and the next save carries its tag.
 */
export function useSaves(installationId: number) {
  const { api } = useServices();
  const client = useQueryClient();
  const [said, setSaid] = useState<Said>({ tone: "idle", text: t("settings.said.idle") });
  const turn = useRef<Promise<void>>(Promise.resolve());
  const desk: Desk = { api, client, installationId };
  // ANSWERS WHAT IT SAID, so a card can say it again where it was pressed: the line at the head of the page is out of
  // sight once a card far down the page is being read, and a save nobody sees said is a save that said nothing.
  const run = (work: (desk: Desk) => Promise<string>): Promise<Said> => {
    setSaid({ tone: "working", text: t("settings.said.working") });
    let outcome: Said = { tone: "working", text: t("settings.said.working") };
    turn.current = turn.current.then(async () => {
      try {
        outcome = { tone: "saved", text: await work(desk) };
      } catch (error) {
        if (error instanceof ApiProblem && error.code === "precondition_failed") {
          await client.invalidateQueries({ queryKey: ["settings", installationId] });
        }
        outcome = { tone: "refused", text: refusalOf(error) };
      }
      setSaid(outcome);
    });
    return turn.current.then(() => outcome);
  };
  return { said, run };
}

export type Run = ReturnType<typeof useSaves>["run"];
