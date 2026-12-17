# Plan 20261217-agy-support: Ship native agy bundles and an installer for all six plugins

> Three parts for three readers. The Record says why and stays true after the
> code moves on. The Execution brief is the only part a delegated executor
> receives. Verification is the orchestrator's. At close, `dev:execute-plan`
> appends an Outcome and updates `wiki/plans/README.md`.
>
> Drift check: `git diff --stat c9c048b..HEAD -- src test plugins catalog docs install-fx.sh package.json README.md MARKET_README.md AGENTS.md`

## Status

- Priority: P2
- Effort: L
- Risk: MED
- Depends on: none
- Category: feature
- Execution: subagent(opus) — departure check
- Stop after: implementation — departure check (plain autopilot)
- Plan review: none — departure check; the audit was not offered because the orchestrator already runs on the top tier
- Workspace: isolated — the session started in the main worktree; work lives in `.claude/worktrees/20261217-agy-support` on `dev/20261217-agy-support`
- Planned at: `c9c048b`, 2026-12-17

## Record

### Requirement

The marketplace serves Claude Code (`plugins/<name>/`) and fx (`fx/<name>/`). The owner now also
works in agy, the Antigravity CLI (checked against 1.5.32), and none of the six plugins is usable
there: `agy plugin validate` rejects every existing bundle as "a Claude Code plugin ... doesn't
load as is", and rejects `.claude-plugin/marketplace.json` because its `source` is a string.

Done means agy is a third supported host, symmetrical to fx.

Product conclusions, confirmed by the owner:

- **Consumer**: the owner working in agy, wanting the same skills as on Claude Code and fx.
- **Form**: the published snapshot gains native agy bundles at `agy/<name>/` and two root files,
  `install-agy.sh` and `install-agy.mjs`. There is no agy-readable marketplace index, no reliance
  on agy's Claude-plugin converter, and no listing in the Antigravity Marketplace.
- **Flow**: `curl -fsSL https://raw.githubusercontent.com/myWsq/plugins/main/install-agy.sh | sh`
  clones or fast-forwards the published repository into the checkout fx already uses
  (`${XDG_DATA_HOME:-$HOME/.local/share}/mywsq/plugins`) and installs the bundles into agy.
  Running it again updates. Plugin names after `sh -s --` select a subset. From a builder checkout,
  `npm run install:agy` builds and installs the unpublished `dist/agy/`.
- **Failure paths**: a checkout with the wrong origin or branch, or with local changes, stops the
  bootstrap. An agy plugin of the same name that does not come from this marketplace stops the
  installer before anything is replaced.
- **Hooks**: dev (working principles and a workspace snapshot at session start; a workspace
  refresh when the user names a dev skill) and memory (shared memory indexes at session start)
  ship inside the plugin and run whenever the plugin is enabled. agy has no separate hook trust
  step, so there is no `--no-hooks`; the opt-out is `agy plugin disable <name>`. The documentation
  says plainly that installing a plugin runs its hook scripts.
- **Skill names**: local plugins use the fx form — `dev-explore`, `git-commit`, `memory-manage`.
  The external gpt-image plugin keeps its upstream names.
- **Scope**: all six plugins (dev, git, arch, market, memory, gpt-image). Not in scope: turning
  Claude agents, commands or MCP configuration into agy equivalents, and mapping Claude model
  tiers to agy models.
- **Observable when done**: every `dist/agy/<name>` passes `agy plugin validate`; after
  installation `agy plugin list` shows six plugins; a new agy session can use `dev-explore` and
  the other skills, and its context contains the dev principles, the workspace snapshot and the
  memory indexes.

### Decisions & tradeoffs

- **D1 agy is a third install tree**: the build emits `agy/<name>/` as a bundle the agy loader
  reads directly. Rejected: making the Claude bundle convertible by `agy plugin install` — hook
  behaviour and host wording would depend on a converter this repository does not control.
  Rejected: an agy-readable marketplace index — a second index format to learn and keep in step,
  for a single consumer. Based on: `agy plugin validate dist/plugins/dev` and
  `agy plugin validate dist/.claude-plugin/marketplace.json` both fail; Discussion log 1.
- **D2 one naming derivation for both non-Claude hosts**: a local skill is `<plugin>-<skill>` in
  the agy tree, and references to known skills inside the Markdown are rewritten the same way as
  for fx. Rejected: bare names (`explore`, `commit`, `review`) — agy namespaces plugin skills only
  "if necessary", and the owner already has loose skills under `~/.gemini/skills`. The external
  plugin stays byte-for-byte upstream apart from one derived manifest. Based on:
  `src/build.mjs` `fxSkillNames` / `writeFxSkills`; Discussion log 3.
- **D3 hooks speak agy's native contract from the shared scripts**: each plugin's existing hook
  script gains an agy mode selected by an explicit host argument on the command line, never by
  sniffing the payload. The agy hook configuration is a source file of its own, emitted at the
  bundle root, because agy reads hooks only from `<plugin_dir>/hooks.json`. Rejected: separate
  agy scripts — the workspace inspection and the memory recall would fork. Based on:
  `plugins/memory/hooks/memory.mjs` already takes `hook <agent>`; agy's `hooks.md`.
- **D4 dev injection timing on agy**: principles and workspace at `SessionStart`; a workspace
  refresh at `PreInvocation` only for the first model call of a turn and only when the user's
  input names `dev-explore`, `dev-write-plan` or `dev-execute-plan`. No orchestrator block and no
  publish block on agy. Rejected: `SessionStart` only — the snapshot goes stale after a worktree
  switch. Rejected: every turn — a persistent system message and several git calls per turn.
  Known gap: a skill the model starts on its own is not refreshed; the skills already fall back to
  inspecting git themselves. Based on: agy's `PreToolUse` cannot inject context; Discussion log 6.
- **D5 agy inherits the fx host rules through shared wording**: no automatic publishing,
  unsupported model overrides fall back to the host default and are reported, and the top-tier
  plan audit is not offered unless the reviewer model is known to be available. Skill Markdown is
  rendered once for every host, so the sentences that say "on fx" are reworded to cover both
  hosts. Rejected: per-host rendering — the build deliberately removed target blocks. Based on:
  `plugins/dev/fragments/start-contract.md`; AGENTS.md "Skill Markdown is rendered once".
- **D6 installation goes through agy's own lifecycle**: the installer calls
  `agy plugin install <dir>` and replaces an already installed plugin only when it can show that
  plugin came from this marketplace. Rejected as the first choice: registering the checkout in
  `~/.gemini/config/plugins.json` — it edits a user configuration file, such plugins get no
  `PLUGIN_DATA`, and whether `agy plugin list` / `uninstall` manage them is unknown. It remains
  the fallback if the first step of execution shows `agy plugin install` cannot install or update
  a native directory. Based on: Discussion log 5. The exact behaviour of `agy plugin install` on a
  native directory was not measured during planning.
- **D7 the agy tree is versioned payload**: a change visible only in `agy/<name>/` of a local
  plugin requires a strictly greater plugin version, exactly as an fx-only change does. The
  external plugin's agy copy must equal the upstream bundle apart from the derived manifest and
  adds nothing to its fingerprint, because its version is owned upstream. Consequence accepted:
  the first release with an agy tree needs a version bump for all five local plugins, including
  git, arch and market whose Claude bundles do not change. Based on: `src/check-release.mjs`
  `inspectFxMod`.
- **D8 a dev skill is "named" by a whole-word match anywhere in the user's input** `(decided
  while planning)`: fx requires a leading `$name`, but how agy users type a skill is not fixed, so
  the match is the bare name bounded by characters that cannot continue a skill name. Rejected:
  a leading-sigil match — it would silently never fire if agy's invocation syntax differs.

### Discussion log

1. Product form — options: native agy bundles plus an installer (recommended) / native bundles
   plus an agy-readable marketplace index / rely on agy's Claude converter. Answer: native bundles
   plus an installer. Settled D1.
2. Scope — options: all six with dev and memory hooks (recommended) / all six without hooks / dev,
   git and memory only. Answer: all six with hooks.
3. Skill naming — options: the fx form `dev-explore` (recommended) / bare names. Answer: the fx
   form. Settled D2.
4. Product confirmation — the summary above, with "keep `--no-hooks`" and "adjust something"
   offered as alternatives. Answer: confirmed as summarized.
5. Registration mechanism — options: `agy plugin install <dir>` (recommended) / write
   `~/.gemini/config/plugins.json`. Answer: `agy plugin install`. The owner was told neither had
   been measured and that the other is the fallback. Settled D6.
6. Workspace refresh on agy — options: turn start when the input names a dev skill (recommended)
   / session start only / every turn start. Answer: turn start when a dev skill is named.
   Settled D4.
7. Departure check — direction approved; execution `subagent(opus)`; plain autopilot. The owner
   was told verification installs into the real `~/.gemini`.
8. D8 `(decided while planning)`.

### Maintenance notes

- agy hooks fail open: a wrong output shape is logged and injects nothing. A passing unit test
  does not prove a hook works; only a real session does.
- agy silently drops unknown top-level `plugin.json` fields, so a typo there is invisible.
- The agy documentation used for this plan ships with the CLI under
  `~/.gemini/antigravity-cli/builtin/skills/` (`agy-customizations/docs/*.md`, `plugin/SKILL.md`).
  Re-read it when the tested agy version changes.

## Execution brief

> Written for `subagent(opus)` at `c9c048b`. Implement the tasks in
> order. Decide only what Your call leaves to you; on anything else that is
> unclear, stop and report.

### Goal

This repository builds a personal plugin marketplace. `npm run build` (`src/build.mjs`) turns
`catalog/` and `plugins/<name>/` into `dist/`, with one Claude Code bundle per plugin at
`dist/plugins/<name>/` and one fx bundle at `dist/fx/<name>/`. `src/install-fx.mjs` and
`install-fx.sh` install the fx bundles. `src/check-release.mjs` is the release gate that refuses
changed payload without a version bump.

Add agy — the Antigravity CLI, binary `agy`, version 1.5.32 on this machine — as a third host:
a native bundle per plugin at `dist/agy/<name>/`, an installer, hook support for the dev and
memory plugins, host wording in the dev skills, release-gate coverage, tests and documentation.
Follow the fx implementation as the model for structure, naming, error style and tests.

agy's native plugin format, from the documentation that ships with the CLI (read it before you
start: `~/.gemini/antigravity-cli/builtin/skills/agy-customizations/docs/plugins.md`, `hooks.md`,
`skills.md`, `json_configs.md`, and `~/.gemini/antigravity-cli/builtin/skills/plugin/SKILL.md`):

- A plugin is a directory with a manifest `plugin.json` (at the root, or under
  `.antigravity-plugin/`), `skills/<skill>/SKILL.md`, and an optional `hooks.json` **at the plugin
  root**. Known manifest fields: `name`, `description`, `version`, `author`, `homepage`,
  `repository`, `logo`, `suggestedPrompts`, `displayName`, `disabled`. Any other top-level field
  is silently dropped.
- `hooks.json` is an object keyed by hook name; each value maps events to handlers.
  `SessionStart` and `PreInvocation` take a flat list of `{ "type": "command", "command": ...,
  "timeout": ... }`. Commands run with the plugin directory as working directory and receive
  `PLUGIN_ROOT`.
- Hook input is JSON on stdin with camelCase keys: `hookEventName`, `cwd`, `workspacePaths`,
  `conversationId`, `modelName`, `lastUserInput`, and for `PreInvocation` `invocationNum`.
  `PreInvocation` fires before every model call; `invocationNum` is `0` for the first call of a
  turn.
- Hook output for both events is exactly
  `{"injectSteps":[{"systemMessage":{"systemMessage":"<text>"}}]}`, or `{}` to inject nothing.
  The output is parsed strictly: one unknown key discards the whole output without an error.

Repository rules that apply to every task: skills, documentation and code comments are written in
English; no symlinks in source or output; no machine-specific absolute paths in output; tests use
`node --test` and live in `test/`. There is no formatter. Delete any one-off helper script you
write once it has served its purpose. In shell commands never delete with a pattern like
`rm -rf "$VAR"/*`; remove only a path returned by `mktemp`, after checking the variable is
non-empty.

The milestones depend on each other in order; do not treat them as independent.

### Milestone 1: The behaviour of `agy plugin install` is known

Depends on: none

#### T1 · The installer's mechanism is chosen on measured behaviour

- Where: no repository file; a scratch plugin directory created with `mktemp -d`.
- Change: build a minimal native plugin (a `plugin.json` with a unique name such as
  `mywsq-install-probe` and one trivial skill) and measure, with `agy plugin install <dir>`,
  `agy plugin list --json`, a second install after changing the skill, and
  `agy plugin uninstall`: whether install copies or references the directory; where it puts it;
  what `list --json` reports per plugin (name, path, version, enabled state, any origin field);
  whether installing again over an existing plugin updates it, fails or duplicates; whether
  `plugin.json` at the root and under `.antigravity-plugin/` are both accepted; and whether the
  installed plugin keeps any record of its source directory.
- After: the probe plugin is uninstalled and the scratch directory removed; nothing else under
  `~/.gemini` changed, in particular `~/.gemini/config/hooks.json` (it holds unrelated user
  hooks). You know which mechanism Milestone 5 uses: `agy plugin install <dir>` when it can
  install and update a native directory (D6); otherwise an entry in
  `~/.gemini/config/plugins.json` pointing at the `agy/` directory of the checkout, with
  `include_only` for a subset. State the measured facts and the choice in your final report.
- Don't: test with a real plugin name from this marketplace, or leave the probe installed.

### Milestone 2: The build emits a native agy bundle per plugin and the gate versions it

Depends on: Milestone 1

#### T2 · `dist/agy/<name>/` exists for every plugin that has skills

- Where: `src/build.mjs` — the loop `for (const plugin of plugins)` inside `build`, the helpers
  `fxSkillNames`, `writeFxSkills`, `fxManifest`, and the lines copying `install-fx.sh` and
  `install-fx.mjs`.
- Change: emit an agy tree next to the fx tree.
- After:
  - Local plugin: `agy/<name>/` holds `skills/` with exactly the directory names and Markdown the
    fx tree gets (D2 — same `<plugin>-<skill>` names, same reference rewriting, frontmatter
    `name` rewritten), the `hooks/` and `agents/` directories when the source has them, `LICENSE`,
    and a manifest with `name`, `version`, `description`, `author`, `homepage`, `repository` and
    no other field. When the source has `hooks/agy.json`, its content is also written as
    `hooks.json` at the bundle root; a plugin without that file gets no root `hooks.json`.
  - External plugin with `skills/`: `agy/<name>/` is a copy of the upstream bundle plus only the
    derived manifest. The build fails rather than overwrite a manifest the upstream bundle
    already ships at the path you write to.
  - `hooks/agy.json`, when present, is parsed during source validation like `hooks/fx.json`, so
    invalid JSON fails the build before `dist/` is replaced.
  - `install-agy.sh` and `install-agy.mjs` (Milestone 5) are copied to the output root.
  - The Claude bundle and the fx bundle are byte-for-byte what they were, apart from the new
    `hooks/agy.json` file that the verbatim `hooks/` copy carries.
  - Tests in `test/build.test.mjs`: the agy tree of a local plugin has the namespaced skill names
    and rewritten references; root `hooks.json` equals the source `hooks/agy.json` and is absent
    for a plugin without one; the manifest has exactly the six fields; the external plugin's agy
    copy differs from the upstream bundle only by the manifest; the build is still deterministic.
- Don't: add `license` or `keywords` to the agy manifest — agy drops unknown fields silently, and
  `agy plugin validate --strict` must stay clean.

#### T3 · The release gate fingerprints the agy tree

- Where: `src/check-release.mjs` — `inspectFxMod` and `inspectMarketplace`.
- Change: treat `agy/<name>/` the way the fx tree is treated (D7).
- After:
  - For a local (namespaced) plugin, the digest of `agy/<name>/` is part of the plugin's
    fingerprint whenever the snapshot contains it. A change only inside `agy/<name>/` with an
    unchanged version fails the gate.
  - For the external plugin, the agy copy must equal the upstream bundle apart from the derived
    manifest, the manifest must agree with the plugin manifest on `name`, `version` and
    `description`, and the copy contributes nothing to the fingerprint.
  - A candidate that is required to have an fx bundle for a plugin is equally required to have an
    agy bundle; a published baseline without any `agy/` directory is still readable.
  - Tests in `test/build.test.mjs` beside the existing fx gate tests: an agy-only change needs a
    bump; a tampered external agy copy is rejected; a manifest that disagrees is rejected; a
    baseline without `agy/` compared with a candidate that has it requires a bump for local
    plugins and none for the external one.

### Milestone 3: dev and memory hooks work on agy

Depends on: Milestone 2

#### T4 · The dev hook injects principles and workspace facts in agy's shape

- Where: `plugins/dev/hooks/context.mjs` — `runHook`, `skillOf`, `inject`; new file
  `plugins/dev/hooks/agy.json`.
- Change: add an agy mode chosen by an explicit host argument on the hook command line (D3), and
  the agy hook configuration that passes it.
- After:
  - `SessionStart` on agy returns one `systemMessage` step whose text is the `<dev-principles>`
    block followed by `<dev-workspace at="session-start">`, the same text Claude Code gets for
    those two blocks. The working directory comes from `cwd`, falling back to the first entry of
    `workspacePaths`.
  - `PreInvocation` on agy returns a step with only a `<dev-workspace at="<skill>">` block —
    including the `pending` line, as on every non-session-start snapshot — when `invocationNum`
    is `0` and `lastUserInput` contains `dev-explore`, `dev-write-plan` or `dev-execute-plan` as
    a whole word, meaning not preceded or followed by a letter, digit, `_` or `-` (D4, D8). When
    several are named, use the first one in the text. Every other `PreInvocation` returns `{}`.
  - No `<dev-orchestrator>` and no `<dev-publish>` block is ever produced on agy (D4).
  - The output never contains a key other than `injectSteps` / `systemMessage`; malformed input
    yields `{}` and exit code 0, as today.
  - Behaviour for Claude Code and fx is unchanged, and their existing tests pass unmodified.
  - `agy.json` registers `SessionStart` and `PreInvocation` under one hook name, with the command
    resolving the script inside the installed plugin, not the session's working directory.
  - Tests in `test/dev-hooks.test.mjs`: the session-start shape and content; the three named
    skills; `invocationNum` 1 with a named skill injects nothing; `dev-explorer` and
    `my-dev-explore` inject nothing; no orchestrator or publish block from a linked worktree; the
    CLI path end to end with the host argument; `agy.json` parses and names only the two events.
- Don't: detect agy from the shape of the payload (D3).

#### T5 · The memory hook and helper accept agy

- Where: `plugins/memory/hooks/memory.mjs` — `startup`, `hook`; `plugins/memory/hooks/store.mjs`
  — the line `if (!["claude", "fx"].includes(agent) ...`; new file
  `plugins/memory/hooks/agy.json`.
- Change: make `agy` a third agent.
- After:
  - `hook agy` on `SessionStart` returns the same instruction lines and indexes as the other
    hosts, wrapped in agy's `injectSteps` shape, with the session id taken from `conversationId`,
    the directory from `cwd` or the first `workspacePaths` entry, and the helper line reading
    `... cli agy <session>`.
  - The line that names the manage skill refers to it by its agy name, `memory-manage`.
  - `cli agy <session>` requests are accepted and recorded with `agent: agy`.
  - The Claude-only redirect of native memory writes stays Claude-only.
  - `agy.json` registers `SessionStart` only.
  - Tests in `test/memory.test.mjs`: a topic saved through `cli agy` is recalled by a later
    `hook agy` start in agy's shape and by a Claude start; an unknown agent is still rejected.

### Milestone 4: The dev skills state their host rules for agy

Depends on: Milestone 3

#### T6 · Every rule the dev skills state for fx also names agy

- Where: `plugins/dev/fragments/start-contract.md` — the paragraph beginning "On fx, open";
  `plugins/dev/skills/write-plan/SKILL.md` — "On fx, if the top-tier reviewer is not known";
  `plugins/dev/skills/explore/SKILL.md` — "On fx, omit the audit"; and every other sentence under
  `plugins/dev/` that conditions a rule on fx (search for `fx`).
- Change: reword so each such rule holds on both hosts (D5).
- After: on agy the skills are opened by their `dev-explore` style names; the orchestrator is the
  current host model, not a Claude transcript; execution tiers describe difficulty, unsupported
  model overrides are omitted and the fallback reported; the top-tier audit is not offered unless
  the reviewer model is known to be available; the branch stays unpublished unless the user
  separately asks. What the text tells Claude Code to do is unchanged. The fx-specific mechanics
  (the toolbox) stay attributed to fx only.
- Don't: add target markers or any per-host block — the build rejects them.

### Milestone 5: An installer puts the bundles into agy

Depends on: Milestone 4

#### T7 · `install-agy.mjs` installs, updates and refuses safely

- Where: new `src/install-agy.mjs` (shipped at the output root like `src/install-fx.mjs`);
  `package.json` `scripts`.
- Change: write the installer on the mechanism chosen in T1, and add
  `"install:agy": "npm run build && node dist/install-agy.mjs"`.
- After:
  - With no arguments it installs every bundle under `agy/` listed in
    `.claude-plugin/marketplace.json`; plugin names as arguments select a subset; an unknown name
    fails listing the valid ones; `--help` prints usage. There is no `--no-hooks`.
  - It refuses, before changing anything, when agy already has a plugin of a selected name that
    it cannot show came from this marketplace, or one that is disabled; the message names the
    plugin and tells the user what to inspect (D6).
  - A plugin installed by an earlier run is updated to the current bundle.
  - It verifies each bundle's manifest name and version against the marketplace index before
    installing, as the fx installer does.
  - It never writes `~/.gemini/config/hooks.json` or `~/.gemini/config/config.json`. If T1 chose
    the `plugins.json` fallback, it edits only its own entry in `~/.gemini/config/plugins.json`,
    atomically, and refuses a file that is not a regular JSON object file.
  - It ends by showing `agy plugin list` and one line saying the dev and memory plugins run hook
    scripts while enabled and that `agy plugin disable <name>` turns one off.
  - It needs no package installation and no network.
  - Tests in a new `test/install-agy.test.mjs`, using a fake `agy` executable on `PATH` and a
    temporary `HOME` in the manner of `test/install-fx.test.mjs`: a first install of all six; a
    subset; an update in place; the refusal leaves every plugin untouched; an unknown name.

#### T8 · `install-agy.sh` bootstraps the published checkout

- Where: new `install-agy.sh` at the repository root, beside `install-fx.sh`.
- Change: the same bootstrap as `install-fx.sh` for agy.
- After: requires `git`, `node` 22+ and `agy` on `PATH`; uses the same repository URL, the same
  checkout directory and the same refusals as `install-fx.sh` (symlink, wrong origin or branch,
  local changes, not fast-forwardable); then runs `install-agy.mjs` from the checkout with the
  arguments it received. A test in `test/install-agy.test.mjs` covers clone, argument forwarding,
  fast-forward and the dirty-checkout refusal.
- Don't: change `install-fx.sh` behaviour. Sharing code between the two scripts is not required;
  each must work when piped alone through `sh`.

### Milestone 6: Documentation and versions match what ships

Depends on: Milestone 5

#### T9 · agy is documented and every changed plugin has a greater version

- Where: new `docs/agy.md`; `MARKET_README.md` — after the section `## fx (experimental)`;
  `README.md` — "Commands" and "Source layout"; `AGENTS.md` — "Source and generated boundaries",
  "Generated layout", the version contract paragraph that describes what the gate compares, and
  "Commands"; `docs/memory.md`; `docs/dev.md` if it describes hosts;
  `catalog/plugins/{dev,memory,git,arch,market}.json`.
- Change: document the new host and bump versions.
- After:
  - `docs/agy.md` states the tested agy version, the one-line install and the subset form, the
    local `npm run install:agy`, the table of plugins and their skill names, that dev and memory
    run hook scripts whenever enabled and how to disable a plugin, what each hook injects and
    when, update and removal, and the known gap that a dev skill the model starts on its own gets
    no refreshed snapshot.
  - `MARKET_README.md` has a short agy section with the install command and a link to
    `docs/agy.md`; the memory line names agy as a third host.
  - `README.md` and `AGENTS.md` describe `dist/agy/`, `hooks/agy.json`, the installer files, and
    that the gate fingerprints the agy tree.
  - `docs/memory.md` covers agy setup and the `memory-manage` name.
  - Versions: `dev` 0.35.0, `memory` 0.2.0, `git` 0.6.2, `arch` 0.6.2, `market` 0.2.2.
- Don't: bump `package.json` or create a tag — a release is the owner's separate step. Don't
  touch `catalog/plugins/gpt-image.json`.

### Your call

- Where the agy manifest lives (bundle root or `.antigravity-plugin/`), provided T1 showed agy
  accepts it and the external bundle is never overwritten.
- Whether the agy bundle also carries `hooks/hooks.json` and `hooks/fx.json`; the scripts and
  `principles.md` must be there.
- How the installer shows that an installed plugin came from this marketplace.
- The hook names used as keys in `agy.json`, the argument syntax that selects agy mode, and
  whether the command uses a relative path or `PLUGIN_ROOT`.
- Internal structure, helper names, and whether fx and agy share build helpers.
- Wording of documentation and of the reworded skill sentences, within the stated constraints.

### Landmines

- `test/build.test.mjs` asserts on the exact file set of `dist/`; new root files and the `agy/`
  tree must be added to those expectations, not worked around.
- The `hooks/` directory is copied verbatim into every bundle, so `hooks/agy.json` changes the
  Claude and fx payload of dev and memory too — which the version bumps in T9 already cover.

### Scope

In scope:
- `src/build.mjs`, `src/check-release.mjs`, `src/install-agy.mjs`
- `install-agy.sh`, `package.json` (scripts only)
- `plugins/dev/hooks/context.mjs`, `plugins/dev/hooks/agy.json`
- `plugins/memory/hooks/memory.mjs`, `plugins/memory/hooks/store.mjs`, `plugins/memory/hooks/agy.json`
- `plugins/dev/fragments/`, `plugins/dev/skills/` (host wording only)
- `plugins/memory/skills/` only if a sentence there names the hosts
- `test/build.test.mjs`, `test/dev-hooks.test.mjs`, `test/memory.test.mjs`, `test/install-agy.test.mjs`
- `docs/agy.md`, `docs/memory.md`, `docs/dev.md`, `MARKET_README.md`, `README.md`, `AGENTS.md`
- `catalog/plugins/dev.json`, `memory.json`, `git.json`, `arch.json`, `market.json`

Out of scope:
- `src/install-fx.mjs`, `install-fx.sh`, `plugins/*/hooks/fx.json`, `plugins/*/hooks/hooks.json` — fx and Claude behaviour must not change
- `catalog/plugins/gpt-image.json`, `src/external-plugin.mjs` — the external plugin is pinned upstream
- `catalog/marketplace.json`, `src/sync-release.mjs`, `.github/workflows/` — no new plugin, no release change
- `package.json` version, tags, anything in the `myWsq/plugins` repository
- Converting Claude agents, commands or MCP configuration for agy

### Stop and report if

- A task's anchor is missing, or the code there differs from what the task describes.
- A task needs a file outside the in-scope list.
- Two tasks contradict each other, or a task contradicts the code it changes.
- T1 shows that neither `agy plugin install <dir>` nor a `plugins.json` entry can load a native
  bundle, or that agy rejects the `<plugin>-<skill>` skill names.
- agy's shipped documentation contradicts the hook contract described under Goal.
- Making the external plugin loadable by agy would require changing a file inside its bundle.

## Verification

### Milestone validations

- Milestone 1: no command; the executor's report states the measured `agy plugin install`
  behaviour and the chosen mechanism, and `agy plugin list` shows no probe plugin.
- Milestone 2: `node --test test/build.test.mjs` -> exit 0
- Milestone 3: `node --test test/dev-hooks.test.mjs test/memory.test.mjs` -> exit 0
- Milestone 4: `npm run build` -> exit 0 (a leftover target marker fails the build); then read
  `dist/agy/dev/skills/dev-explore/SKILL.md` for the start contract naming agy
- Milestone 5: `node --test test/install-agy.test.mjs test/install-fx.test.mjs` -> exit 0
- Milestone 6: `npm run verify` -> exit 0

### Commands

| Purpose | Command | Expected result |
| --- | --- | --- |
| Tests and real build | `npm run verify` | exit 0 |
| Release gate against the published snapshot | fresh `git clone --depth 1 https://github.com/myWsq/plugins.git` into a `mktemp -d` path, then `npm run check:release -- --current <clone> --next dist` | exit 0; fails if any of the five local versions was not bumped |
| agy loader check (acceptance) | `agy plugin validate --strict dist/agy/<name>` for each of dev, git, arch, market, memory, gpt-image (write the names inline in the loop; the shell is zsh) | exit 0 for all six |
| Local install (acceptance) | `npm run install:agy` then `agy plugin list` | six plugins listed, all enabled; `~/.gemini/config/hooks.json` unchanged (compare a checksum taken before) |
| Second run (acceptance) | `npm run install:agy` again | exit 0, still six plugins, no duplicates |
| Real session (acceptance) | from this repository: `agy -p "Quote verbatim the dev-workspace block and the first line inside dev-principles from your context, then list the skills whose names start with dev-, git- or memory-."` | the reply shows a `kind:` line, the principles heading, and the namespaced skill names |
| Memory in a real session (acceptance) | `agy -p "What shared memory topics were listed at session start for this project?"` | the reply names topics from the project index |
| Named-skill refresh (acceptance) | `agy -p "dev-explore: report the pending count from the newest dev-workspace block in your context"` | the reply cites a block with a `pending:` line |

### Done criteria

- [ ] All listed commands pass.
- [ ] Every task's `After` state holds.
- [ ] `dist/agy/` holds six bundles; the five local ones use `<plugin>-<skill>` names.
- [ ] `git diff c9c048b -- src/install-fx.mjs install-fx.sh plugins/dev/hooks/fx.json plugins/dev/hooks/hooks.json plugins/memory/hooks/fx.json plugins/memory/hooks/hooks.json` is empty.
- [ ] The pre-existing tests in `test/dev-hooks.test.mjs`, `test/memory.test.mjs` and `test/install-fx.test.mjs` pass without having been edited, apart from additions.
- [ ] Required tests exist and assert meaningful behavior.
- [ ] Implementation follows every entry in Decisions & tradeoffs.
- [ ] No out-of-scope files changed.
- [ ] No one-off probe plugin, scratch directory or helper script is left behind.
- [ ] The Outcome is appended and `wiki/plans/README.md` status is updated.

### Merge and deploy

- CI runs `npm test` and the build only. It has no `agy` binary, so the loader check, the install
  and the real-session checks were run locally; the pull request should say on which agy version.
- Merging publishes nothing. Publication is a separate step by the owner: `npm version minor`,
  then `git push origin main --follow-tags`. The release gate will require the five bumped local
  versions; `gpt-image` needs none.
- After the release, `curl -fsSL https://raw.githubusercontent.com/myWsq/plugins/main/install-agy.sh | sh`
  becomes valid; until then only `npm run install:agy` works.
- Rollback for a user: `agy plugin uninstall <name>` per plugin. The acceptance run leaves the six
  plugins installed in the owner's agy from `dist/agy/` of this worktree; reinstall from the
  published checkout after the release, or uninstall them, once the worktree is removed.

## Outcome

- Status: APPROVE — 2026-12-17
- Mode: subagent(opus), one work package, one docs-only revision round
- Commits: `9c60daf..a918191`
- Deviations:
  - `agy plugin validate --strict` fails for the dev bundle only (two warnings: the bodies of
    `dev-execute-plan` and `dev-write-plan` exceed agy's 24000-byte skill body limit). Accepted:
    in real agy 1.5.32 CLI sessions the agent read `SKILL.md` as a file and received the full
    text; shortening the skills was outside the plan's scope. Recorded in `docs/agy.md`.
  - The dev hook treats a missing `invocationNum` as `0`, because agy's JSON encoding may omit
    zero values. A real session with several tool calls in one turn got exactly one refresh block.
  - `catalog/plugins/memory.json` description now names agy as a host.
  - The agy bundle drops `hooks/hooks.json` and `hooks/fx.json`: agy's strict validation reports a
    Claude-format `hooks/hooks.json` as never loaded.
- Measured (T1): `agy plugin install <dir>` copies the bundle to
  `~/.gemini/config/plugins/<manifest name>/`, replaces any existing plugin of that name, and
  keeps no source record; the installer therefore records path and digest of its own copies in
  `${XDG_DATA_HOME:-~/.local/share}/mywsq/agy-plugins.json`.
- Follow-ups:
  - Decide whether to move sections of `dev-execute-plan` and `dev-write-plan` into `references/`
    so both fit agy's 24000-byte limit on every loading surface.
  - `docs/external-plugins.md` still mentions only the fx copy of an external plugin.
