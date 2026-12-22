import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import text from "../../.github/workflows/ci.yml?raw";

interface Step { uses?: string; run?: string; env?: Record<string, string> }
interface Job { if?: string; needs?: string; permissions?: Record<string, string>; steps: Step[] }
interface Workflow { permissions: Record<string, string>; jobs: Record<string, Job> }

const workflow = parse(text) as Workflow;
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

describe("the CI workflow", () => {
  it("lets one job write, and only for a commit that reached main and passed the checks", () => {
    expect(workflow.permissions).toEqual({ contents: "read" });
    const writers = Object.entries(workflow.jobs).filter(([, job]) => job.permissions !== undefined);
    expect(writers.map(([name]) => name)).toEqual(["publish"]);
    const publish = workflow.jobs.publish!;
    expect(publish.permissions).toEqual({ contents: "write" });
    expect(publish.if).toBe("github.event_name == 'push' && github.ref == 'refs/heads/main'");
    expect(publish.needs).toBe("check");
  });

  it("runs every check on every pull request, and publishes only a build that passed its own", () => {
    const ran = (job: Job) => job.steps.map((step) => step.run).filter((run) => run !== undefined);
    expect(workflow.jobs.check!.if).toBeUndefined();
    expect(ran(workflow.jobs.check!)).toEqual([
      "npm ci", "npm run typecheck", "npm run lint", "npm test", "npm run build", "npm run check:dist",
    ]);
    const published = ran(workflow.jobs.publish!);
    expect(published.slice(0, 3)).toEqual(["npm ci", "npm run build", "npm run check:dist"]);
    expect(published).toHaveLength(4);
    expect(published[3]).toContain('git push --quiet origin "${commit}:refs/heads/builds"');
  });

  it("pins every action to a commit", () => {
    const used = steps.map((step) => step.uses).filter((uses) => uses !== undefined);
    expect(used.length).toBeGreaterThanOrEqual(4);
    for (const uses of used) expect(uses).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
  });

  it("hands a value of the run to a shell through its environment, never written into the script", () => {
    const scripts = steps.map((step) => step.run).filter((run) => run !== undefined);
    expect(scripts.length).toBeGreaterThanOrEqual(8);
    for (const script of scripts) expect(script).not.toContain("${{");
    // the values a script needs are in its environment: the build's source, for the build and for `build.json`
    expect(steps.filter((step) => step.env !== undefined).map((step) => step.env)).toEqual(
      [{ VITE_SOURCE: "${{ github.sha }}" }, { SOURCE: "${{ github.sha }}" }]);
  });
});
