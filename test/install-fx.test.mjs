import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// Exercise the standalone release script without requiring fx on CI or touching user settings.
async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "fx install-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = join(root, "profile");
  const installer = join(root, "install-fx.mjs");
  const json = (file, data) => writeFile(join(root, file), JSON.stringify(data));
  await cp(new URL("../src/install-fx.mjs", import.meta.url), installer);
  await mkdir(home);
  await mkdir(join(root, ".claude-plugin"));
  const plugins = ["dev", "git", "memory"].map((name) => ({ name, version: "1.0.0" }));
  await json(".generated-by-plugins-builder", { marketplace: "plugins" });
  await json(".claude-plugin/marketplace.json", { name: "plugins", plugins });
  for (const plugin of plugins) {
    await mkdir(join(root, "fx", plugin.name), { recursive: true });
    await json(`fx/${plugin.name}/mod.json`, plugin);
  }
  for (const name of ["dev", "memory"]) {
    await cp(new URL(`../plugins/${name}/hooks/fx.json`, import.meta.url), join(root, `fx/${name}/hooks/fx.json`));
  }
  const bin = join(root, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "fx"), `#!/bin/sh
if [ "$*" = 'mod list --json' ]; then
  echo "$INSTALLED"
else
  echo "$*"
  if [ "$1 $2" = 'mod add' ] && [ "$3" = "$FAIL_ADD" ]; then exit 1; fi
fi
`, { mode: 0o755 });
  const run = (args = [], mods = [], failAdd = "") => spawnSync(process.execPath, [installer, ...args], {
    cwd: home, encoding: "utf8", env: { HOME: root, FX_HOME: home, PATH: bin, FAIL_ADD: failAdd, INSTALLED: JSON.stringify({ mods }) }
  });
  return { root, run, json, hooks: join(home, "hooks.json") };
}

test("piped bootstrap clones, forwards arguments, fast-forwards and protects local checkouts", async (t) => {
  const { root, hooks } = await fixture(t);
  const data = join(root, "data dir");
  const checkout = join(data, "mywsq/plugins");
  const input = await readFile(new URL("../install-fx.sh", import.meta.url));
  const env = {
    HOME: root, XDG_DATA_HOME: data, FX_HOME: join(root, "profile"),
    PATH: `${join(root, "bin")}:${process.env.PATH}`, INSTALLED: '{"mods":[]}',
    GIT_ALLOW_PROTOCOL: "file", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(root, "gitconfig")
  };
  const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8" }).trim();
  git("config", "--global", `url.file://${root}.insteadOf`, "https://github.com/myWsq/plugins.git");
  git("init", "-q", "-b", "main");
  git("config", "user.email", "fixture@example.test");
  git("config", "user.name", "Fixture");
  git("add", ".generated-by-plugins-builder", ".claude-plugin", "fx", "install-fx.mjs");
  git("commit", "-qm", "first release");
  const run = () => spawnSync("sh", ["-s", "--", "--no-hooks", "dev"], {
    cwd: join(root, "profile"), input, env, encoding: "utf8"
  });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.ok(first.stdout.includes(`mod add ${checkout}/fx/dev --yes`));
  assert.doesNotMatch(first.stdout, /fx\/git|experimental.hooks/);
  await assert.rejects(readFile(hooks), { code: "ENOENT" });
  await writeFile(join(root, "release.txt"), "second release");
  git("add", "release.txt");
  git("commit", "-qm", "second release");
  const update = run();
  assert.equal(update.status, 0, update.stderr);
  assert.equal(git("-C", checkout, "rev-parse", "HEAD"), git("rev-parse", "HEAD"));
  const local = join(checkout, "release.txt");
  await writeFile(local, "local edit");
  const dirty = run();
  assert.notEqual(dirty.status, 0);
  assert.match(dirty.stderr, /Local changes/);
  assert.doesNotMatch(dirty.stdout, /mod add/);
  assert.equal(await readFile(local, "utf8"), "local edit");
  git("-C", checkout, "remote", "set-url", "origin", "https://example.test/other.git");
  const unrelated = run();
  assert.notEqual(unrelated.status, 0);
  assert.match(unrelated.stderr, /Expected a managed/);
});

test("fx installer creates all three dev hook groups on first use", async (t) => {
  const { run, hooks } = await fixture(t);
  const result = run(["dev"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(await readFile(hooks, "utf8")),
    JSON.parse(await readFile(new URL("../plugins/dev/hooks/fx.json", import.meta.url), "utf8")));
});

test("memory can register independently and --no-hooks skips it", async (t) => {
  const { run, hooks } = await fixture(t);
  const skip = run(["--no-hooks", "memory"]);
  assert.equal(skip.status, 0, skip.stderr);
  await assert.rejects(readFile(hooks), { code: "ENOENT" });
  const result = run(["memory"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(await readFile(hooks, "utf8")),
    JSON.parse(await readFile(new URL("../plugins/memory/hooks/fx.json", import.meta.url), "utf8")));
});

test("fx installer migrates a managed source and recovers a failed replacement", async (t) => {
  const { root, run, json } = await fixture(t);
  const path = join(root, "profile/old");
  await mkdir(path);
  await json("profile/old/mod.json", { name: "dev", version: "0.9.0" });
  const old = { name: "dev", on: true, source: join(root, "plugins/dev"), path };
  const args = ["--no-hooks", "dev"];
  const success = run(args, [old]);
  assert.equal(success.status, 0, success.stderr);
  assert.match(success.stdout, /mod remove dev\nmod add .*\/fx\/dev --yes/);
  const failure = run(args, [old], join(root, "fx/dev"));
  assert.equal(failure.status, 1);
  const backup = failure.stdout.match(/mod add (.*\/backup-dev-[^\n]+) --yes/);
  assert.ok(backup, failure.stdout);
  assert.equal(JSON.parse(await readFile(join(backup[1], "mod.json"))).version, "0.9.0");
});

test("fx installer selects mods, updates in place and merges user hooks once without trusting", async (t) => {
  const { root, run, json, hooks } = await fixture(t);
  const custom = { hooks: [{ type: "command", command: "echo custom" }] };
  await json("profile/hooks.json", { claude_settings: true, hooks: { SessionStart: [custom] } });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  for (const name of ["dev", "git"]) assert.ok(first.stdout.includes(`mod add ${root}/fx/${name} --yes`));
  assert.doesNotMatch(first.stdout, /^hook trust/m);
  const saved = await readFile(hooks, "utf8");
  const config = JSON.parse(saved);
  assert.equal(config.claude_settings, true);
  assert.deepEqual(config.hooks.SessionStart[0], custom);
  assert.equal(config.hooks.SessionStart.length, 3);
  const again = run(["dev", "memory"], ["dev", "memory"].map((name) => ({ name, source: join(root, "fx", name), on: true })));
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /mod update dev --yes/);
  assert.doesNotMatch(again.stdout, /mod add|mod remove/);
  assert.equal(await readFile(hooks, "utf8"), saved);
});

test("fx installer refuses unrelated mods before modifying any mod and respects --no-hooks", async (t) => {
  const { run, hooks } = await fixture(t);
  const conflict = run([], [{ name: "git", source: "https://example.test/git", on: true }]);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /unrelated mod git/);
  assert.doesNotMatch(conflict.stdout, /mod add|mod remove|mod update/);
  const selected = run(["dev", "--no-hooks"]);
  assert.equal(selected.status, 0, selected.stderr);
  assert.doesNotMatch(selected.stdout, /experimental.hooks|fx\/git/);
  await assert.rejects(readFile(hooks), { code: "ENOENT" });
});
