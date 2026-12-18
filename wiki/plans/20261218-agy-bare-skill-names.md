# Plan 20261218-agy-bare-skill-names: agy skills drop the plugin prefix

> Three parts for three readers. The Record says why and stays true after the
> code moves on. The Execution brief is the only part a delegated executor
> receives. Verification is the orchestrator's. At close, `dev:execute-plan`
> appends an Outcome and updates `wiki/plans/README.md`.
>
> Drift check: `git diff --stat 8f5d06f..HEAD -- src/build.mjs plugins/dev/hooks/context.mjs plugins/memory/hooks/memory.mjs plugins/dev/fragments/start-contract.md catalog/plugins docs README.md AGENTS.md test src/check-release.mjs`

## Status

- Priority: P2
- Effort: S
- Risk: LOW
- Depends on: none
- Category: refactor
- Execution: subagent(opus) — departure check answer
- Stop after: implementation — departure check, plain autopilot
- Plan review: none — departure check; the audit was not offered because the orchestrator already runs on the top tier
- Workspace: isolated — planned from the main worktree, moved to `.claude/worktrees/20261218-agy-bare-skill-names` on `dev/20261218-agy-bare-skill-names`
- Planned at: `8f5d06f`, 2026-12-18

## Record

### Requirement

agy namespaces a plugin's skills itself: the slash command for a plugin skill is
`/<plugin>:<skill>` (agy changelog: "Fixed plugin skill slash commands being double-prefixed
(`/<plugin>:<plugin>:<skill>`) when a skill's frontmatter name already includes the plugin
prefix"). The agy bundles shipped since 0.50.0 carry the fx names (`dev-explore`,
`git-commit`), so the user-facing command reads `/dev:dev-explore`. The prefix is redundant
and is removed.

Product conclusions, confirmed by the owner:

- **Form**: in `agy/<name>/skills/`, each local skill's directory and frontmatter `name` are the
  bare skill name (`explore`, `commit`, `manage`), exactly as in the Claude Code bundle. fx keeps
  `dev-explore`. The external gpt-image plugin stays byte-for-byte upstream.
- **Invocation**: an agy user types `/dev:explore …`. Documentation names agy skills in the
  `plugin:skill` form.
- **References inside skill Markdown** keep the source form `dev:explore` on agy; they are not
  rewritten to `dev-explore`.
- **dev hook trigger**: on agy the per-turn workspace/orchestrator refresh fires when the user's
  message names `dev:explore`, `dev:write-plan` or `dev:execute-plan` as a whole word, which
  includes `/dev:explore`. The old `dev-explore` names no longer trigger it. No compatibility
  aliases.
- **Upgrade**: rerunning the installer replaces the recorded copies, so the old `dev-*`
  directories disappear with the next install. Every local plugin gets a version bump.
- **Non-goals**: fx naming, the Claude Code bundle, legacy-name aliases.
- **Observable when done**: `agy plugin validate` accepts each bundle; in a real agy session
  `/dev:explore` opens the skill and the turn carries a `<dev-workspace at="dev:explore">` block.
- **Accepted consequence**: the model-side skill list in agy 1.6.0 is flat and has no namespace.
  An entry reads `<name> (<install path>/plugins/<plugin>/skills/<name>/SKILL.md): <description>`,
  so after this change the model sees `explore`, `review`, `pr`, and only the path shows the plugin.

### Decisions & tradeoffs

- **D1 the agy skill tree is the Claude Code skill tree**: for a local plugin,
  `agy/<name>/skills/` is a byte-for-byte copy of the rendered `plugins/<name>/skills/` (fragments
  expanded, bare directories and `name`, `plugin:skill` references untouched). The fx name
  derivation and reference rewriting serve fx alone. Rejected: bare directories with fx-style
  rewritten references (`dev-explore` in the text) — the text would name skills that exist on
  neither side of agy. This reverses D2 of `wiki/plans/20261217-agy-support.md`, which chose the
  fx names because agy namespaces the model-side list only "if necessary"; the owner now weighs
  the user-side `/<plugin>:<skill>` namespace as sufficient. Based on: `src/build.mjs`
  "agy uses the same namespaced skill names and rewritten references as fx"; Discussion log 1.
- **D2 the agy dev hook recognises the `dev:<skill>` form only**: a turn "names a dev skill" when
  the user's input contains `dev:explore`, `dev:write-plan` or `dev:execute-plan` as a whole word;
  the first such match in the input decides which skill. `dev-explore` and the other hyphenated
  names match nothing. Rejected: matching both forms — the owner declined legacy aliases.
  Based on: `plugins/dev/hooks/context.mjs` `AGY_SKILL`, `agySkill`; Discussion log 1.
- **D3 the injected `at` value on agy is the qualified name** `(decided while planning)`:
  `<dev-workspace at="dev:explore">` and `<dev-orchestrator at="dev:explore">`, the same strings
  Claude Code injects. Rejected: keeping `at="dev-explore"` — it would name a skill that no
  longer exists on agy. Based on: the Claude Code hook output `<dev-workspace at="dev:write-plan">`.
- **D4 the agy memory startup text is the Claude Code text** `(decided while planning)`: it tells
  the agent to use `/memory:manage`, which is also the agy slash command. Rejected: a third,
  agy-only wording such as `memory:manage` without the slash — no reason to keep a separate
  string. Based on: `plugins/memory/hooks/memory.mjs` `startup`, the `skill` map.
- **D5 minor version bumps for all five local plugins** `(decided while planning)`: dev 0.37.0,
  git 0.7.0, arch 0.7.0, market 0.3.0, memory 0.3.0. Renaming installed skills is a visible
  change for agy users, so it is not a patch. Rejected: bumping only dev and memory — the agy
  tree is part of every local plugin's release fingerprint. Based on: `src/check-release.mjs`
  `inspectMarketplace` (the `agyDigest` in the fingerprint).
- **D6 the release gate is unchanged**: `BUILD_INFO.json` keeps `namespacedMods`, and
  `inspectAgyBundle` keeps digesting the whole agy tree of a local plugin. Based on:
  `src/check-release.mjs` `inspectAgyBundle`.

### Discussion log

1. Product confirmation — options: bare names, `/dev:explore` invocation, hook matches only the
   `dev:explore` form (recommended) / the same but the hook keeps the old `dev-explore` names /
   keep the prefix because the model-side list is flat. Answer: the recommended option. Settled
   D1 and D2 and the accepted consequence above.
2. Departure check — direction as in D1–D2; execution mode options: Subagent (opus)
   (recommended: an ordinary task under a fable orchestrator) / Subagent (sonnet) /
   Subagent (fable) / Self. Answer: Subagent (opus). Plain autopilot; no audit offered.
3. `(decided while planning)` D3, D4, D5.

### Maintenance notes

- Not measured before planning: what agy puts in the hook payload's `lastUserInput` when the
  turn starts with a slash command — the typed text or the expanded skill body. D2's "first
  match decides" is only right for the typed text or for a body whose first qualified name is
  its own. The real-session acceptance checks all three skills; if one reports the wrong `at`,
  the match rule needs revisiting.
- Bare names can collide with loose skills under `~/.gemini/skills` in the model-side list;
  the dev start contract tells the agent to pick the entry from `dev`.
- `wiki/plans/20261217-agy-support.md` stays as written; this plan supersedes its D2.

## Execution brief

> Written for `subagent(opus)` at `8f5d06f`. Implement the tasks in
> order. Decide only what Your call leaves to you; on anything else that is
> unclear, stop and report.

### Goal

This repository compiles plugin source under `plugins/<name>/` into three install trees in
`dist/`: `plugins/<name>/` (Claude Code), `fx/<name>/` and `agy/<name>/`. Today the agy tree
copies the fx skills, whose directories and frontmatter names are `<plugin>-<skill>` and whose
Markdown references are rewritten from `dev:explore` to `dev-explore`. agy namespaces plugin
skills itself (`/<plugin>:<skill>`), so the agy tree must carry the bare Claude Code skills
instead, and everything that tells an agy user or the agy hook about the hyphenated names must
move to the `plugin:skill` form. fx does not change at all.

Write code comments, documentation and skill text in English. There is no formatter; match the
surrounding style (2-space indent, double quotes, ~100-column Markdown wrap in docs).

The three milestones touch disjoint files but are small; treat the plan as one work package and
do them in order.

### Milestone 1: the agy tree carries the Claude Code skills

Depends on: none

#### T1 · `agy/<name>/skills/` is a copy of the rendered Claude Code skills (D1)

- Where: `src/build.mjs` — the lines
  `// agy uses the same namespaced skill names and rewritten references as fx.` and
  `await cp(join(fxRoot, "skills"), join(agyRoot, "skills"), { recursive: true });`
- Change: copy `join(bundleRoot, "skills")` instead, and rewrite the comment to say agy
  namespaces plugin skills itself, so it gets the Claude Code skills unchanged.
- After: for every local plugin, the file tree under `dist/agy/<name>/skills/` is identical to
  `dist/plugins/<name>/skills/`; `dist/fx/` is byte-for-byte what it was before.
- Don't: touch `fxSkillNames`, `writeFxSkills`, `namespacedMods`, or `src/check-release.mjs` (D6).

#### T2 · build tests assert the new agy tree

- Where: `test/build.test.mjs` — the block starting
  `// agy gets the same namespaced directories and rewritten Markdown as fx.`, the two
  assertions on `agy/dev/skills/dev-explore/…` right after it, and
  `const agyOnly = join(nextDir, "agy/dev/skills/dev-explore/SKILL.md");`
- Change: assert that the agy skills tree equals the Claude tree (`claude` in that loop), that
  `agy/dev/skills/explore/sample.md` holds the fixture's unrewritten text and
  `agy/dev/skills/explore/SKILL.md` has `name: explore`; point `agyOnly` at
  `agy/dev/skills/explore/SKILL.md`. Search the file for any other `agy/` path that names a
  prefixed skill directory and update it.
- After: `agy/dev/skills/dev-explore` appears nowhere in the test; the fx assertions are
  unchanged; the release-gate test still proves an agy-only edit needs a version bump.

### Milestone 2: hooks speak the `plugin:skill` form on agy

Depends on: none (independent of Milestone 1)

#### T3 · the agy dev hook matches `dev:<skill>` and reports it as `at` (D2, D3)

- Where: `plugins/dev/hooks/context.mjs` — `const AGY_SKILL = …` with its comment, the comment
  block above `function agySkill(input)`, and in `runAgyHook` the comparison
  `at !== "dev-execute-plan"`.
- Change: make the pattern match `dev:explore`, `dev:write-plan`, `dev:execute-plan` as whole
  words and return the matched qualified name; compare against `"dev:execute-plan"`; update the
  comments that spell the old names.
- After: with `invocationNum` 0 or absent on `PreInvocation`:
  - `"Please use dev:explore for this."` → `<dev-workspace at="dev:explore">…`
  - `"/dev:write-plan then dev:execute-plan"` → `at="dev:write-plan"` (first match wins)
  - `"dev:explorer or dev:execute-plan?"` → `at="dev:execute-plan"`
  - nothing injected for `"dev-explore"`, `"dev-write-plan"`, `"my-dev:explore"`,
    `"dev:explore-other"`, `"dev:explore_x"`, `"dev:explore2"`, `"xdev:explore"`, `"explore"`,
    `"git:commit"`, `""`
  - a turn naming `dev:execute-plan` gets the workspace block and no `<dev-orchestrator>` block;
    `dev:explore` and `dev:write-plan` get both when the model name is valid.
  - `SessionStart` behaviour and the fx and Claude Code paths (`fxSkill`, `skillOf`) are unchanged.
- Don't: keep the hyphenated names as a second alternative (D2).

#### T4 · dev hook tests cover the new names

- Where: `test/dev-hooks.test.mjs` — every agy test from
  `test("agy refreshes workspace facts when the first call of a turn names a dev skill"` to the
  end of the agy cases (they use `agyTurn(…)` / `agyRun(…)` with `dev-explore` style input and
  `at="dev-explore"` style expectations).
- Change: move inputs and expectations to the qualified names, and encode T3's `After` list,
  including the hyphenated names in the "injects nothing" list (replace the `"dev:explore"`
  entry that sits there today).
- After: no agy test passes a hyphenated dev skill name expecting a match; the fx tests
  (`$dev-explore`, `toolbox` opens) are untouched.

#### T5 · the agy memory startup text names `/memory:manage` (D4)

- Where: `plugins/memory/hooks/memory.mjs` — in `startup`,
  `const skill = { fx: "$memory-manage", agy: "memory-manage" }[agent] ?? "/memory:manage";`
- Change: remove the `agy` entry so agy falls through to `/memory:manage`.
- After: the agy startup text contains `Use /memory:manage for topic details`; fx still gets
  `$memory-manage`.
- Where (test): `test/memory.test.mjs` — `assert.match(first, /Use memory-manage for topic details/);`
  and the `doesNotMatch` line after it. Assert the new text and that `$memory-manage` is absent.

### Milestone 3: skill text, documentation and versions

Depends on: none (independent of Milestones 1 and 2)

#### T6 · the start contract describes agy's bare names

- Where: `plugins/dev/fragments/start-contract.md` — the first sentence, "On fx and agy, open
  `dev:explore`, `dev:write-plan`, and `dev:execute-plan` by their full names, not a Claude slash
  command: on fx through the toolbox, on agy as the skills of those names."
- Change: keep the fx half as is. For agy, say that the skills are the `dev` plugin's `explore`,
  `write-plan` and `execute-plan` (slash commands `/dev:explore`, `/dev:write-plan`,
  `/dev:execute-plan`), listed by their bare names. Keep the next sentence ("If names collide,
  select the entry from `dev`.") unchanged.
- After: one sentence, still valid when the fx compiler rewrites `dev:explore` to `dev-explore`
  in the fx copy — so write the bare agy names as plain words (`explore`), never in a form the fx
  rewrite would alter into something false, and spell the agy slash commands so that the fx copy
  still reads sensibly. The fx rewrite turns `/dev:explore` into `$dev-explore`; if the agy slash
  commands cannot be named without the fx copy becoming wrong, name only the bare skills and the
  `dev` plugin.
- Don't: add per-host markers or a second fragment; the fragment must end with a newline.

#### T7 · documentation names agy skills in the `plugin:skill` form

- Where and change:
  - `docs/agy.md` — the `| Plugin | Skills |` table: list bare names per plugin (`explore`,
    `write-plan`, `execute-plan`; `commit`, `push`, `pr`, `clean`; `web`, `server`, `monorepo`;
    `onboard`; `manage`, `review`; gpt-image row unchanged). Replace the paragraph starting "The
    skills carry the same names and text as the fx mods." with: the skills carry the same names
    and text as the Claude Code plugins; agy namespaces them by plugin, so invoke one as
    `/<plugin>:<skill>`, for example `/dev:explore how does the build work?`. Keep the rest of
    that paragraph (gpt-image runtime; no conversion of agents, commands, MCP).
  - `docs/agy.md` — "## Hooks" bullets and the "Known limitation" paragraph: every
    `dev-explore`, `dev-write-plan`, `dev-execute-plan` becomes `dev:explore`, `dev:write-plan`,
    `dev:execute-plan`, including inside `<dev-workspace at="…">`.
  - `docs/dev.md` — "For agy, see [plugin installation and hooks](agy.md), and name `dev-explore`,
    `dev-write-plan`, or `dev-execute-plan` in your message." → invoke `/dev:explore`,
    `/dev:write-plan`, or `/dev:execute-plan`.
  - `docs/memory.md` — "In agy the skills are `memory-manage` and `memory-review`; name one in your
    message." → `/memory:manage` and `/memory:review`. If the intent table in that file has an agy
    column with hyphenated names, update it the same way.
  - `README.md` — "and the agy plugins carry the same skill directories" (they now carry the
    Claude Code skill directories), and the "## Skill names" section: add that the agy copy keeps
    the bare directory and `name` and is invoked as `/dev:explore`, with references left unrewritten.
  - `AGENTS.md` — "native agy plugin for every plugin with skills, using the fx skill names" (now:
    using the Claude Code skill names), and in the layout diagram `skills/<name>-<skill>/` under
    `agy/<name>/` → `skills/<skill>/`.
- After: searching `docs/agy.md`, `docs/dev.md`, `docs/memory.md`, `README.md`, `AGENTS.md` for a
  hyphenated local skill name in an agy context finds nothing; every fx mention (`$dev-explore`)
  is untouched.
- Don't: edit `MARKET_README.md`, `docs/fx.md`, or anything under `wiki/plans/`.

#### T8 · every local plugin is bumped (D5)

- Where: `catalog/plugins/dev.json`, `git.json`, `arch.json`, `market.json`, `memory.json` — `"version"`
- Change: dev `0.36.0` → `0.37.0`, git `0.6.2` → `0.7.0`, arch `0.6.2` → `0.7.0`, market `0.2.2` →
  `0.3.0`, memory `0.2.0` → `0.3.0`.
- Don't: change `package.json` or `catalog/plugins/gpt-image.json`; do not create a tag.

### Your call

- The exact regular expression and its boundary characters in T3, as long as the `After` list holds.
- Wording of comments, the start-contract sentence (within T6's constraints) and the docs.
- How the tests are restructured, as long as each listed input → expected is asserted.

### Landmines

- The fx compiler rewrites every qualified reference to a known local skill in skill Markdown and
  fragments (`dev:explore` → `dev-explore`, `/dev:explore` → `$dev-explore`); see `writeFxSkills` in
  `src/build.mjs`. Text added to `plugins/dev/fragments/start-contract.md` ships to fx through that
  rewrite, and `test/build.test.mjs` asserts that no fx `SKILL.md` contains `dev:explore`.

### Scope

In scope:
- `src/build.mjs`
- `plugins/dev/hooks/context.mjs`
- `plugins/memory/hooks/memory.mjs`
- `plugins/dev/fragments/start-contract.md`
- `catalog/plugins/dev.json`, `git.json`, `arch.json`, `market.json`, `memory.json`
- `docs/agy.md`, `docs/dev.md`, `docs/memory.md`, `README.md`, `AGENTS.md`
- `test/build.test.mjs`, `test/dev-hooks.test.mjs`, `test/memory.test.mjs`

Out of scope:
- `dist/` — generated; do not commit it
- `src/check-release.mjs`, `src/install-agy.mjs`, `install-agy.sh` — unaffected by skill names
- fx names, `$dev-explore` mentions, `plugins/*/hooks/fx.json`, `docs/fx.md`
- `test/install-agy.test.mjs` — its `skills/dev-skill` fixture is an arbitrary name, not a prefixed skill
- `wiki/plans/20261217-agy-support.md` and other past plans — historical records
- `package.json` version and release tags

### Stop and report if

- A task's anchor is missing, or the code there differs from what the task describes.
- A task needs a file outside the in-scope list.
- Two tasks contradict each other, or a task contradicts the code it changes.
- The start-contract sentence cannot be made true for both the fx copy and the agy copy.
- A skill's Markdown, other than the start contract, tells agy users a hyphenated skill name.

## Verification

### Milestone validations

- Milestone 1: `node --test test/build.test.mjs` -> exit 0
- Milestone 2: `node --test test/dev-hooks.test.mjs test/memory.test.mjs` -> exit 0
- Milestone 3: `npm run verify` -> exit 0, then `diff -r dist/plugins/dev/skills dist/agy/dev/skills` -> no output

### Commands

| Purpose | Command | Expected result |
| --- | --- | --- |
| Install deps | `npm ci --ignore-scripts` | exit 0 |
| Tests + build | `npm run verify` | exit 0 |
| agy tree equals Claude tree | `diff -r dist/plugins/<name>/skills dist/agy/<name>/skills` for dev, git, arch, market, memory | no output |
| fx tree unchanged | build `8f5d06f` and this branch into two `mktemp -d` directories with `node src/build.mjs --out <dir>/dist`, then `diff -r` the two `fx/` trees | only `mod.json` versions and the start-contract sentence differ |
| Release gate | `git clone --depth 1 https://github.com/myWsq/plugins.git <mktemp dir>`; `npm run check:release -- --current <dir> --next dist` | exit 0 |
| agy validate (acceptance) | `\agy plugin validate dist/agy/<name>` for the five local plugins | passes; dev may still warn about the 24000-byte body limit |
| Real session (acceptance) | `npm run install:agy`, then from this repository `\agy --print-timeout 180s -p="/dev:execute-plan Do not start any work. Quote verbatim every dev-workspace and dev-orchestrator block in your context, then list the skills installed under plugins/dev."`; repeat with `/dev:explore` and `/dev:write-plan` | each reply shows `<dev-workspace at="dev:<that skill>">`; the skills are `explore`, `write-plan`, `execute-plan`; the `/dev:execute-plan` turn has no `at="dev:execute-plan"` orchestrator block |

`npm run install:agy` replaces the five local plugins installed in agy on this machine; that is
the intended upgrade path. In `agy`, `-p` takes the next token as its prompt, so attach the
prompt with `-p="…"`.

### Done criteria

- [ ] All listed commands pass.
- [ ] Every task's `After` state holds.
- [ ] `dist/agy/<name>/skills/` has no `<name>-` prefixed directory for any local plugin, and no rewritten `dev-explore` style reference.
- [ ] The fx tree differs from the baseline only by version numbers and the start-contract sentence.
- [ ] In a real agy session each of the three dev slash commands yields the matching `at` value; if one does not, the cause is diagnosed from the hook payload before closing.
- [ ] Required tests exist and assert meaningful behavior.
- [ ] Implementation follows every entry in Decisions & tradeoffs.
- [ ] No out-of-scope files changed.
- [ ] The Outcome is appended and `wiki/plans/README.md` status is updated.

### Merge and deploy

- Publishing needs a builder release after merge (`npm version minor`, push with tags); it is not
  part of this plan.
- After the release, agy users rerun the install command; skill names change from
  `dev-explore` to `/dev:explore`, with no alias for the old names.

## Outcome

- Status: APPROVE — 2026-12-18
- Mode: subagent(opus), one work package, no revision round
- Commits: `54a8ae5..d6eb8ed`
- Deviations: T6 — the start-contract sentence now opens "On fx, open …" instead of "On fx and agy, open …", because the shared clause "not a Claude slash command" would contradict agy's slash invocation; the agy slash commands are written `/dev:<skill>` so the fx rewrite leaves them alone. Accepted: the fx copy reads correctly.
- Follow-ups: in agy 1.6.0 a slash invocation loads the skill body truncated at the 24000-byte limit (`/dev:write-plan` lost 9012 bytes, `/dev:execute-plan` 12956), so the "Known limitation" paragraph in `docs/agy.md`, which says CLI sessions received the full text, understates it; shortening those two skill bodies or telling the agent to read `SKILL.md` as a file is separate work. The hook pattern also matches after a leading `:` (`x:dev:explore`); harmless, left as is. The measured `lastUserInput` behaviour: each of `/dev:explore`, `/dev:write-plan`, `/dev:execute-plan` produced its own `at` value in a real session.
- Addendum, 2026-12-18 (after the pull request was opened, at the owner's request): both follow-ups were handled on the same branch. The start contract now tells the agent on agy to read `SKILL.md` in full when the loaded text ends with a `<truncated … bytes>` marker; a real `/dev:execute-plan` session then quoted the Outcome template from beyond the cut. `docs/agy.md` describes the measured behaviour. The hook pattern no longer matches after a leading `:`.
