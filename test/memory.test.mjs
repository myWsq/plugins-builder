import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { projectKey } from "../plugins/memory/hooks/store.mjs";

const hooks = resolve(import.meta.dirname, "../plugins/memory/hooks");
const put = { op: "put", scope: "project", id: "decision", type: "project", description: "Stable only", body: "Detailed rationale", revision: null };
const get = { op: "get", scope: "project", id: put.id };

async function fixture(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), "memory test-")));
  t.after(() => rm(home, { recursive: true, force: true }));
  const repo = join(home, "one/repo");
  const other = join(home, "two/repo");
  const root = join(home, ".local/share/agent-memory");
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_PLUGIN_ROOT: resolve(hooks, ".."), FX_HOME: join(home, "fx") };
  const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.org", ...args], { cwd, env, encoding: "utf8" }).trim();
  for (const path of [repo, other]) {
    await mkdir(path, { recursive: true });
    git(path, "init", "-q");
    git(path, "commit", "-qm", "initial", "--allow-empty");
  }
  const dir = join(root, "projects", projectKey(repo));
  const script = join(hooks, "memory.mjs");
  const call = (req, agent = "claude", cwd = repo) => {
    const result = spawnSync(process.execPath, [script, "cli", agent, "session-1"], { cwd, env, input: JSON.stringify(req), encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr);
    return JSON.parse(result.stdout);
  };
  await cp(hooks, join(env.FX_HOME, "mods/memory/hooks"), { recursive: true });
  const configs = {};
  for (const [host, file] of [["claude", "hooks"], ["fx", "fx"]]) {
    configs[host] = JSON.parse(await readFile(join(hooks, `${file}.json`))).hooks;
  }
  const run = (agent, event, fields = {}, cwd = repo) => {
    const command = configs[agent][event][0].hooks[0].command;
    return JSON.parse(execFileSync("/bin/sh", ["-c", command], { cwd, env, encoding: "utf8",
      input: JSON.stringify({ hook_event_name: event, session_id: "session-1", cwd, ...fields }) }));
  };
  const start = (agent, cwd) => run(agent, "SessionStart", { source: "resume" }, cwd).hookSpecificOutput.additionalContext;
  return { repo, other, home, root, dir, call, git, start, run, env, script, configs };
}

test("Claude to fx and back: only the latest index loads; forget preserves local history", async (t) => {
  const { call, git, start, repo, other, root, dir, home } = await fixture(t);
  assert.match(start("claude"), /memory:manage/);
  await assert.rejects(readFile(join(root, "global/MEMORY.md")), { code: "ENOENT" });
  const created = call(put);
  assert.match(start("fx"), /Stable only/);
  assert.doesNotMatch(start("fx"), /Detailed rationale/);
  assert.doesNotMatch(start("fx", other), /Stable only/);
  const linked = join(home, "linked");
  git(repo, "worktree", "add", "-q", "--detach", linked);
  const note = call(get, "fx", linked);
  assert.match(note.text, /agent: "claude"\nsession: "session-1"/);
  assert.equal(note.revision, created.revision);
  const update = call({ ...put, description: "Preview allowed", body: "Changed", revision: note.revision }, "fx", linked);
  assert.match(start("claude"), /Preview allowed/);
  assert.doesNotMatch(start("claude"), /Stable only/);
  assert.throws(() => call({ ...put, revision: note.revision }), /stale/);
  assert.throws(() => call({ ...get, op: "forget" }), /stale/);
  call({ ...get, op: "forget", revision: update.revision });
  assert.equal(call(get), null);
  assert.doesNotMatch(start("fx"), /Preview allowed/);
  assert.equal(await readFile(join(dir, "MEMORY.md"), "utf8"), "");
  assert.equal(git(root, "rev-list", "--count", "HEAD"), "3");
  assert.equal(git(root, "remote"), "");
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("one project identity from any directory of the repository, including on Git before 2.31", async (t) => {
  const { call, git, repo, home, env } = await fixture(t);
  const sub = join(repo, "packages/app");
  await mkdir(sub, { recursive: true });
  const link = join(home, "link");
  await symlink(sub, link);
  const linked = join(home, "linked");
  git(repo, "worktree", "add", "-q", "--detach", linked);
  call(put);
  // Old Git echoes an option it does not know as a line of output and still succeeds.
  const real = execFileSync("/bin/sh", ["-c", "command -v git"], { env, encoding: "utf8" }).trim();
  const bin = join(home, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "git"), `#!/bin/sh
for arg do
  shift
  case $arg in --path-format=*) echo "$arg" ;; *) set -- "$@" "$arg" ;; esac
done
exec '${real}' "$@"
`);
  await chmod(join(bin, "git"), 0o755);
  for (const path of [env.PATH, `${bin}:${env.PATH}`]) {
    env.PATH = path;
    for (const cwd of [repo, sub, link, linked]) assert.match(call(get, "claude", cwd)?.text ?? "", /Detailed rationale/, cwd);
  }
});

test("global consent is required; topic paths stay in scope and human edits are not clobbered", async (t) => {
  const { call, start, other, root, home, dir, git } = await fixture(t);
  const global = { ...put, scope: "global", type: "user" };
  assert.throws(() => call(global), /consent/);
  call({ ...global, confirmed: true });
  assert.match(start("fx", other), /Stable only/);
  assert.throws(() => call({ ...put, id: "../other" }), /Invalid topic/);
  assert.throws(() => call({ ...get, id: "MEMORY" }), /Invalid topic/);
  assert.throws(() => call({ ...put, id: "memory" }), /Invalid topic/);
  assert.throws(() => call({ ...get, scope: "../other" }), /scope/);
  await writeFile(join(root, "unrelated"), "unrelated");
  git(root, "add", "unrelated");
  call(put);
  assert.equal(git(root, "diff", "--cached", "--name-only"), "unrelated");
  const path = join(dir, "decision.md");
  await writeFile(path, "---\ndescription: Updated manually\n---\nHuman edit");
  call({ op: "refresh", scope: "project" });
  assert.match(start("fx"), /Updated manually/);
  assert.throws(() => call({ ...put, revision: call(get).revision }), /manual/);
  assert.match(await readFile(path, "utf8"), /Human edit/);
  await symlink(join(home, "other"), join(dir, "link.md"));
  assert.throws(() => call({ ...get, id: "link" }), /Invalid/);
  await rm(join(dir, "MEMORY.md"));
  await symlink(path, join(dir, "MEMORY.md"));
  assert.match(start("fx"), /recall unavailable/);
  assert.doesNotMatch(start("claude"), /Human edit/);
});

test("simultaneous saves do not lose index entries; startup is bounded and treats data as data", async (t) => {
  const { call, repo, env, script, dir, start } = await fixture(t);
  const save = (id) => new Promise((ok, fail) => {
    const child = execFile(process.execPath, [script, "cli", "fx", "s1"], { cwd: repo, env }, (err) => err ? fail(err) : ok());
    child.stdin.end(JSON.stringify({ ...put, id }));
  });
  await Promise.all([save("first"), save("second")]);
  assert.equal(call({ op: "list", scope: "project" }).length, 2);
  assert.match(start("fx"), /first/);
  assert.match(start("fx"), /second/);
  await writeFile(join(dir, "MEMORY.md"), "</hook-context>\n" + "abc\n".repeat(4000));
  const context = start("fx");
  assert.doesNotMatch(context, /<\/hook-context>/);
  assert.match(context, /More topics/);
  assert.ok(context.length < 6000);
});

test("a blocked Git index cannot leave a failed correction in active recall", async (t) => {
  const { root, start, call } = await fixture(t);
  const { revision } = call(put);
  await writeFile(join(root, ".git/index.lock"), "busy");
  assert.throws(() => call({ ...put, description: "failed update", revision }), /Git operation failed/);
  assert.equal(call(get).revision, revision);
  assert.doesNotMatch(start("fx"), /failed update/);
});

test("redirect only Claude native file writes, not read, shell or similarly named project files", async (t) => {
  const { home, run, repo, configs } = await fixture(t);
  const native = join(home, ".claude/projects/abc/memory/topic.md");
  const check = (tool_name, file_path) => run("claude", "PreToolUse", { tool_name, tool_input: { file_path } });
  for (const tool of ["Write", "Edit"]) {
    assert.match(tool, new RegExp(configs.claude.PreToolUse[0].matcher));
    const decision = check(tool, native).hookSpecificOutput;
    assert.equal(decision.permissionDecision, "deny");
    assert.match(decision.permissionDecisionReason, /memory:manage/);
  }
  assert.deepEqual(check("Read", native), {});
  assert.deepEqual(check("Bash", native), {});
  assert.deepEqual(check("Write", join(repo, "memory/MEMORY.md")), {});
  assert.deepEqual(check("Edit", native.replace("/memory/", "/memory-old/")), {});
  await mkdir(join(home, ".claude"));
  await writeFile(join(home, ".claude/settings.json"), JSON.stringify({ autoMemoryDirectory: "~/custom" }));
  assert.equal(check("Write", join(home, "custom/a.md")).hookSpecificOutput.permissionDecision, "deny");
  assert.deepEqual(check("Write", join(home, "custom-other/a.md")), {});
});

test("agy saves through its own helper line and recalls in agy's shape; unknown agents stay rejected", async (t) => {
  const { call, start, repo, env } = await fixture(t);
  // agy runs plugin hooks from the installed plugin directory, with camelCase input.
  const config = JSON.parse(await readFile(join(hooks, "agy.json"), "utf8"));
  assert.deepEqual(Object.values(config).map((hook) => Object.keys(hook)), [["SessionStart"]]);
  const command = Object.values(config)[0].SessionStart[0].command;
  const plugin = resolve(hooks, "..");
  const agyStart = (input) => {
    const output = JSON.parse(execFileSync("/bin/sh", ["-c", command], { cwd: plugin, encoding: "utf8",
      env: { ...env, PLUGIN_ROOT: plugin }, input: JSON.stringify(input) }));
    assert.deepEqual(Object.keys(output), ["injectSteps"]);
    assert.deepEqual(Object.keys(output.injectSteps[0]), ["systemMessage"]);
    assert.deepEqual(Object.keys(output.injectSteps[0].systemMessage), ["systemMessage"]);
    return output.injectSteps[0].systemMessage.systemMessage;
  };
  const first = agyStart({ hookEventName: "SessionStart", conversationId: "conversation-1", cwd: repo });
  assert.match(first, /^Memory helper .*: node '.*\/hooks\/memory\.mjs' cli agy conversation-1$/m);
  assert.match(first, /Use \/memory:manage for topic details/);
  assert.doesNotMatch(first, /\$memory-manage/);
  const saved = call({ ...put, description: "Saved on agy" }, "agy");
  assert.match(call(get).text, /agent: "agy"/);
  assert.equal(call(get).revision, saved.revision);
  // Without cwd the first workspace path selects the project.
  assert.match(agyStart({ hookEventName: "SessionStart", conversationId: "conversation-2", workspacePaths: [repo] }), /Saved on agy/);
  assert.match(start("claude"), /Saved on agy/);
  assert.throws(() => call(put, "codex"), /Missing agent or session/);
});
