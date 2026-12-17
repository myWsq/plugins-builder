import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cp, lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const NAMES = ["dev", "git", "arch", "market", "memory", "gpt-image"];

// A fake agy that copies bundles like `agy plugin install` does (into its own plugin directory,
// replacing a plugin of the same name) and lists them like `agy plugin list --json`. The plugin
// name is the bundle directory name, which matches the manifest name in every generated bundle.
const FAKE_AGY = `#!/bin/sh
dir="$HOME/.gemini/config/plugins"
case "$1 $2" in
"plugin list")
  if [ "\${3-}" = --json ]; then
    printf '['
    sep=
    for path in "$dir"/*; do
      [ -d "$path" ] || continue
      name=\${path##*/}
      enabled=true
      if [ -e "$HOME/disabled-$name" ]; then enabled=false; fi
      printf '%s{"name":"%s","enabled":%s,"source":"antigravity","path":"%s"}' "$sep" "$name" "$enabled" "$path"
      sep=,
    done
    printf ']\\n'
  else
    echo "plugin list"
  fi ;;
"plugin install")
  echo "plugin install $3"
  name=\${3##*/}
  [ -n "$name" ] || exit 2
  /bin/mkdir -p "$dir"
  /bin/rm -rf "$dir/$name"
  /bin/cp -R "$3" "$dir/$name" ;;
*)
  echo "unexpected agy $*" >&2
  exit 2 ;;
esac
`;

// Exercise the standalone release script without requiring agy on CI or touching user settings.
async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "agy install-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = join(root, "home");
  const installer = join(root, "install-agy.mjs");
  const json = (file, data) => writeFile(join(root, file), JSON.stringify(data));
  await cp(new URL("../src/install-agy.mjs", import.meta.url), installer);
  await mkdir(home);
  await mkdir(join(root, ".claude-plugin"));
  const plugins = NAMES.map((name) => ({ name, version: "1.0.0" }));
  await json(".generated-by-plugins-builder", { marketplace: "plugins" });
  await json(".claude-plugin/marketplace.json", { name: "plugins", plugins });
  for (const plugin of plugins) {
    await mkdir(join(root, "agy", plugin.name, ".antigravity-plugin"), { recursive: true });
    await json(`agy/${plugin.name}/.antigravity-plugin/plugin.json`, plugin);
    await mkdir(join(root, "agy", plugin.name, "skills", `${plugin.name}-skill`), { recursive: true });
    await writeFile(skill(join(root, "agy", plugin.name), plugin.name), "v1\n");
  }
  const bin = join(root, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "agy"), FAKE_AGY, { mode: 0o755 });
  const run = (args = []) => spawnSync(process.execPath, [installer, ...args], {
    cwd: home, encoding: "utf8", env: { HOME: home, PATH: bin }
  });
  const installed = (name) => join(home, ".gemini/config/plugins", name);
  return { root, home, run, installed, record: join(home, ".local/share/mywsq/agy-plugins.json") };
}

// The one skill file of a plugin, in a bundle directory or in an installed copy.
function skill(plugin, name) {
  return join(plugin, "skills", `${name}-skill`, "SKILL.md");
}

function installs(stdout) {
  return [...stdout.matchAll(/^plugin install (.*)$/gm)].map((match) => match[1]);
}

test("agy installer installs every bundle on first use and records each copy", async (t) => {
  const { root, home, run, installed, record } = await fixture(t);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(installs(result.stdout), NAMES.map((name) => join(root, "agy", name)));
  for (const name of NAMES) assert.equal(await readFile(skill(installed(name), name), "utf8"), "v1\n");
  const saved = JSON.parse(await readFile(record, "utf8"));
  assert.deepEqual(Object.keys(saved).sort(), [...NAMES].sort());
  assert.deepEqual(Object.keys(saved.dev), ["marketplace", "path", "digest"]);
  assert.equal(saved.dev.marketplace, "plugins");
  assert.equal(saved.dev.path, installed("dev"));
  assert.match(result.stdout, /^plugin list\n.*dev and memory plugins run hook scripts.*agy plugin disable <name>/ms);
  // agy's own configuration files are never written.
  for (const file of ["hooks.json", "config.json", "plugins.json"]) {
    await assert.rejects(lstat(join(home, ".gemini/config", file)), { code: "ENOENT" }, file);
  }
});

test("agy installer selects a subset and updates its own copies in place", async (t) => {
  const { root, run, installed, record } = await fixture(t);
  const subset = run(["dev", "memory"]);
  assert.equal(subset.status, 0, subset.stderr);
  assert.deepEqual(installs(subset.stdout), ["dev", "memory"].map((name) => join(root, "agy", name)));
  await assert.rejects(lstat(installed("git")), { code: "ENOENT" });
  const before = JSON.parse(await readFile(record, "utf8"));

  await writeFile(skill(join(root, "agy", "dev"), "dev"), "v2\n");
  await writeFile(join(root, "agy/dev/skills/dev-skill/added.md"), "added\n");
  const update = run(["dev"]);
  assert.equal(update.status, 0, update.stderr);
  assert.deepEqual(installs(update.stdout), [join(root, "agy", "dev")]);
  assert.equal(await readFile(skill(installed("dev"), "dev"), "utf8"), "v2\n");
  assert.equal(await readFile(join(installed("dev"), "skills/dev-skill/added.md"), "utf8"), "added\n");
  const after = JSON.parse(await readFile(record, "utf8"));
  assert.notEqual(after.dev.digest, before.dev.digest);
  assert.deepEqual(after.memory, before.memory);
});

test("agy installer refuses unrelated, changed or disabled plugins before touching any plugin", async (t) => {
  const { root, home, run, installed, record } = await fixture(t);
  assert.equal(run(["dev", "memory"]).status, 0);
  const saved = await readFile(record, "utf8");
  await writeFile(skill(join(root, "agy", "dev"), "dev"), "v2\n");
  const expectUntouched = async (result, message) => {
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.deepEqual(installs(result.stdout), []);
    assert.equal(await readFile(skill(installed("dev"), "dev"), "utf8"), "v1\n");
    assert.equal(await readFile(record, "utf8"), saved);
  };

  // A plugin of the same name that this installer never recorded.
  await mkdir(join(installed("git"), "skills"), { recursive: true });
  await writeFile(join(installed("git"), "mine.txt"), "mine\n");
  await expectUntouched(run(), /Not replacing plugin git: .*Inspect that directory and agy plugin list/);
  assert.equal(await readFile(join(installed("git"), "mine.txt"), "utf8"), "mine\n");
  await rm(installed("git"), { recursive: true });

  // A recorded copy edited after installation.
  await writeFile(join(installed("memory"), "local.txt"), "local\n");
  await expectUntouched(run(), /Not replacing plugin memory: /);
  await rm(join(installed("memory"), "local.txt"));

  // A recorded copy the user disabled.
  await writeFile(join(home, "disabled-memory"), "");
  await expectUntouched(run(), /Not replacing disabled plugin memory\. .*agy plugin enable memory/);
  await rm(join(home, "disabled-memory"));

  // A record that is not a JSON object file.
  await rm(record);
  await mkdir(record);
  assert.equal(run(["dev"]).status, 1);
  await rm(record, { recursive: true });
  await writeFile(record, saved);

  const result = run(["dev"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(await readFile(skill(installed("dev"), "dev"), "utf8"), "v2\n");
});

test("agy installer rejects unknown names, options and mismatched manifests", async (t) => {
  const { root, run, installed } = await fixture(t);
  const unknown = run(["dev", "nope"]);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, new RegExp(`Unknown plugin nope\\. Choose: ${NAMES.join(", ")}`));
  assert.deepEqual(installs(unknown.stdout), []);
  const option = run(["--no-hooks"]);
  assert.equal(option.status, 1);
  assert.match(option.stderr, /--no-hooks/);
  const help = run(["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^Usage: node install-agy\.mjs \[plugin \.\.\.\]/);
  await writeFile(join(root, "agy/git/.antigravity-plugin/plugin.json"), JSON.stringify({ name: "git", version: "0.9.0" }));
  const mismatch = run();
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /Invalid plugin manifest: git/);
  assert.deepEqual(installs(mismatch.stdout), []);
  await assert.rejects(lstat(installed("dev")), { code: "ENOENT" });
});

test("piped agy bootstrap clones, forwards arguments, fast-forwards and protects local checkouts", async (t) => {
  const { root, home } = await fixture(t);
  const data = join(root, "data dir");
  const checkout = join(data, "mywsq/plugins");
  const input = await readFile(new URL("../install-agy.sh", import.meta.url));
  const env = {
    HOME: home, XDG_DATA_HOME: data, PATH: `${join(root, "bin")}:${process.env.PATH}`,
    GIT_ALLOW_PROTOCOL: "file", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(root, "gitconfig")
  };
  const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8" }).trim();
  git("config", "--global", `url.file://${root}.insteadOf`, "https://github.com/myWsq/plugins.git");
  git("init", "-q", "-b", "main");
  git("config", "user.email", "fixture@example.test");
  git("config", "user.name", "Fixture");
  git("add", ".generated-by-plugins-builder", ".claude-plugin", "agy", "install-agy.mjs");
  git("commit", "-qm", "first release");
  const run = () => spawnSync("sh", ["-s", "--", "dev"], { cwd: home, input, env, encoding: "utf8" });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(installs(first.stdout), [`${checkout}/agy/dev`]);
  // The install record lives beside the checkout, never inside it.
  await lstat(join(data, "mywsq/agy-plugins.json"));
  await writeFile(join(root, "release.txt"), "second release");
  git("add", "release.txt");
  git("commit", "-qm", "second release");
  const update = run();
  assert.equal(update.status, 0, update.stderr);
  assert.equal(git("-C", checkout, "rev-parse", "HEAD"), git("rev-parse", "HEAD"));
  assert.deepEqual(installs(update.stdout), [`${checkout}/agy/dev`]);
  const local = join(checkout, "release.txt");
  await writeFile(local, "local edit");
  const dirty = run();
  assert.notEqual(dirty.status, 0);
  assert.match(dirty.stderr, /agy installation failed: Local changes/);
  assert.deepEqual(installs(dirty.stdout), []);
  assert.equal(await readFile(local, "utf8"), "local edit");
  git("-C", checkout, "checkout", "--", "release.txt");
  git("-C", checkout, "remote", "set-url", "origin", "https://example.test/other.git");
  const unrelated = run();
  assert.notEqual(unrelated.status, 0);
  assert.match(unrelated.stderr, /Expected a managed/);
});
