/** The repository screen's address for a repository of the account, over a period. A repository's name is its
 *  owner and its own name, each a part of the path. */
export function repoAddress(installationId: number, fullName: string, days: number): string {
  return `/a/${installationId}/repos/${fullName.split("/").map(encodeURIComponent).join("/")}?days=${days}`;
}
