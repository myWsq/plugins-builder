# Plan 20261219-agy-helium-tier: agy's bottom execution tier is Helium

> Three parts for three readers. The Record says why and stays true after the
> code moves on. The Execution brief is the only part a delegated executor
> receives. Verification is the orchestrator's. At close, `dev:execute-plan`
> appends an Outcome and updates `wiki/plans/README.md`.
>
> Drift check: `git diff --stat c529db5..HEAD -- plugins/dev docs/dev.md docs/agy.md catalog/plugins/dev.json test/dev-hooks.test.mjs`

## Status

- Priority: P2
- Effort: S
- Risk: LOW
- Depends on: none
- Category: feature
- Execution: subagent(sonnet) — departure check
- Stop after: implementation — departure check, plain autopilot
- Plan review: none — the audit was not offered, the orchestrator already runs on the top tier
- Workspace: isolated — planned from the main worktree, moved to `.claude/worktrees/20261219-agy-helium-tier` on `dev/20261219-agy-helium-tier`
- Planned at: `c529db5`, 2026-12-19

## Record

### Requirement

On 2026-12-18 Google released Gemini Helium as the successor of Gemini 4 Hydrogen: same price
and context window, the same top intelligence score at High with over 40% fewer output tokens,
and positioned as the worker model under Neon or Carbon. The dev skills on agy name three
execution tiers, and the bottom one — the position `sonnet` holds on Claude Code — still names
Hydrogen and dispatches `gemini-4-hydrogen-high`. A session on Helium is also misread: the
orchestrator's tier is taken from the words hydrogen, neon and carbon in the session model's
name, and any other name counts as neon.

Once this is done, for whoever invokes the dev skills on agy:

- The execution tiers are `helium` (`gemini-helium-high`), `neon` (`gemini-4-neon-high`) and
  `carbon` (`gemini-4-carbon-high`), in the positions of `sonnet`, `opus` and `fable`. Neon and
  Carbon are unchanged.
- The execution-mode question offers Subagent (helium), Subagent (neon), Subagent (carbon) and
  Self, and the answer is recorded as `subagent(helium)`, `subagent(neon)`, `subagent(carbon)`
  or `self`.
- The orchestrator's tier is read from the session model's name: helium, neon or carbon by that
  word; a Claude Sonnet session counts as helium and a Claude Opus session as neon; any other
  name counts as neon.
- Hydrogen is no longer known to the skills or the documentation. A session still on a Hydrogen
  model falls under "any other name" and counts as neon, and a plan that recorded
  `subagent(hydrogen)` gets no mapping.
- The failure path is unchanged: a refused model or an exhausted quota falls back to
  self-execution and never to another model.

Scope cut: the dev plugin's skill text, `docs/dev.md`, `docs/agy.md`, one test case, and the dev
plugin version. Historical plans under `wiki/plans/` keep their wording. No builder release tag.

### Decisions & tradeoffs

- **D1 Tier renamed, not only re-pointed**: the tier is called `helium` and dispatches
  `gemini-helium-high`. Rejected: keeping the tier name `hydrogen` and swapping only the model id
  — the name would no longer match the model, and a Helium session would still need its own
  recognition rule. Based on: the answer in the Discussion log (1); `agy models` on agy 1.6.1
  lists `gemini-helium-high`, and a headless run with `--model gemini-helium-high` answered on
  the owner's account.
- **D2 No compatibility with Hydrogen**: the word `hydrogen` and the id `gemini-4-hydrogen-high`
  are removed from the shipped skills and the docs outright; no alias, no recognition of a
  Hydrogen session as the bottom tier, no positional reading of `subagent(hydrogen)`. Rejected:
  recognising Hydrogen as the same tier during a transition — the owner asked for none. Based
  on: the answer in the Discussion log (1).
- **D3 The hook is not changed**: the top-tier test stays the word `carbon`
  (`plugins/dev/hooks/context.mjs:20`), and the model-name pattern (`context.mjs:22`) already
  accepts `gemini-helium-high` and `Gemini Helium (High)`. A test case pins that a Helium session
  is reported and is not top tier. Rejected: teaching the hook the three tier names — the hook
  only reports the model and whether it is the top tier; the skills read the tier from the name.
- **D4 dev goes to 0.38.0**: the shipped skill text changes for every host bundle, so the
  release gate requires a greater version (`AGENTS.md`, "Version and tag contract").

### Discussion log

1. Bottom tier handling — options: rename the tier to `helium` and keep recognising Hydrogen
   (recommended) / keep the name `hydrogen` and swap the id. Answer: "就第一种。", followed by
   "然后不用做什么兼容性处理。" — rename, with no compatibility. Settled D1 and D2.
2. Product confirmation — the tiers, the question's options, the orchestrator rule, the Hydrogen
   session counting as neon, the unchanged failure path, the scope and the acceptance. Answer:
   confirmed.
3. Departure check — direction as above; execution mode options Subagent (sonnet, recommended:
   a mechanical change below the orchestrator's tier) / opus / fable / Self; autopilot without a
   plan audit, since the orchestrator is the top tier. Answer: Subagent (sonnet).
4. `(decided while planning)` The hook stays untouched and gains one test case (D3); the comment
   in `context.mjs` that cites `Gemini 4 Neon (High)` as a display-name example stays, since the
   hook is out of scope and the example is only illustrative.

### Maintenance notes

- agy's display names dropped the generation number (`Gemini Neon (High)`), while the Neon and
  Carbon ids keep it (`gemini-4-neon-high`). A future id rename of those two is a separate
  change at the same four sites.
- Google announced no shutdown date for Hydrogen; nothing here depends on it remaining.
- A `swarm` worker pinned to `gemini-helium-high` was not measured before planning; the
  acceptance run is the first proof.

## Execution brief

> Written for `subagent(sonnet)` at `c529db5`. Implement the tasks in
> order. Decide only what Your call leaves to you; on anything else that is
> unclear, stop and report.

### Goal

The dev plugin's skills describe three execution tiers for the agy host. The bottom tier is
being renamed from `hydrogen` (model id `gemini-4-hydrogen-high`) to `helium` (model id
`gemini-helium-high`), because Google replaced the Hydrogen model with Helium. This is a literal
text replacement at a fixed list of sites, plus one test case and a version bump. The other two
tiers, `neon` (`gemini-4-neon-high`) and `carbon` (`gemini-4-carbon-high`), keep their names and
ids exactly — note the new id has no `4` in it while the other two keep theirs.

Write everything in English. Do not reflow or re-wrap surrounding text beyond what the
replacement needs. The project has no formatter to run.

### Milestone 1: skills and docs name Helium

Depends on: none

#### T1 · The start contract names the helium tier

- Where: `plugins/dev/fragments/start-contract.md` — the long first paragraph, from the sentence
  starting "On agy, the execution tiers are `hydrogen`" through the sentence ending "any other
  name counts as neon."
- Change: replace `gemini-4-hydrogen-high` with `gemini-helium-high`, then every remaining
  `hydrogen` with `helium` (seven words in total, one of them inside the id).
- After: those sentences read, exactly:
  "On agy, the execution tiers are `helium` (`gemini-helium-high`), `neon` (`gemini-4-neon-high`) and `carbon` (`gemini-4-carbon-high`), standing in the positions of `sonnet`, `opus` and `fable`"
  … "The execution-mode question therefore offers Subagent (helium), Subagent (neon), Subagent (carbon) and Self, and the answer is recorded as `subagent(helium)`, `subagent(neon)`, `subagent(carbon)` or `self`"
  … "On agy, read the orchestrator's tier from the session model's name: helium, neon or carbon by that word; a Claude Sonnet session counts as helium and a Claude Opus session as neon; any other name counts as neon."
  The file contains no `hydrogen`.
- Don't: add a sentence saying Hydrogen counts as helium, or that `subagent(hydrogen)` maps to anything (D2).

#### T2 · The swarm dispatch reference maps helium to its model id

- Where: `plugins/dev/skills/execute-plan/references/swarm-dispatch.md` — the table under
  "## Model", and the paragraph below it starting "A recorded Claude tier is read by position".
- Change: replace the table row for the bottom tier, and the tier name in the paragraph.
- After: the row reads ``| `subagent(helium)` | `gemini-helium-high` |`` and the paragraph says
  "`subagent(sonnet)` is `subagent(helium)`". The file contains no `hydrogen`.
- Don't: add a row or a sentence for `subagent(hydrogen)` (D2).

#### T3 · `docs/dev.md` names the helium tier

- Where: `docs/dev.md` — the paragraph starting "On agy, the three tiers are agy's models".
- Change: replace `gemini-4-hydrogen-high` with `gemini-helium-high`, then both remaining
  `hydrogen` with `helium`.
- After: it reads "`helium` (`gemini-helium-high`) for `sonnet`" and "The four answers there are
  `subagent(helium)`, `subagent(neon)`, `subagent(carbon)`, and `self`". The file contains no
  `hydrogen`.

#### T4 · `docs/agy.md` names the helium tier

- Where: `docs/agy.md` — the paragraph starting "On agy the dev skills offer the execution tiers".
- Change: replace "`hydrogen` (`gemini-4-hydrogen-high`)" with "`helium` (`gemini-helium-high`)".
- After: the file contains no `hydrogen`; the paragraph is otherwise unchanged, and its lines
  stay within the file's existing wrap width (re-wrap that paragraph only if a line would pass it).

### Milestone 2: version and test

Depends on: none (independent of Milestone 1, but too small to run separately)

#### T5 · A Helium session is reported and is not top tier

- Where: `test/dev-hooks.test.mjs` — the test named
  "agy reports the session model as the orchestrator at session start, tiered by carbon", the
  array of `[modelName, tier]` pairs.
- Change: add two pairs to that array: `["gemini-helium-high", "no"]` and
  `["Gemini Helium (High)", "no"]`.
- After: the test runs the same assertions for the two new names and passes without any change
  to `plugins/dev/hooks/`.
- Don't: edit `plugins/dev/hooks/context.mjs` (D3). If the new cases fail, stop and report.

#### T6 · dev is version 0.38.0

- Where: `catalog/plugins/dev.json` — `"version": "0.37.0"`.
- Change: set it to `"0.38.0"`.
- After: no other field of the file changes.

### Your call

- Line wrapping inside the one paragraph of `docs/agy.md` that T4 touches.
- Where in the array the two pairs of T5 sit.

### Scope

In scope:
- `plugins/dev/fragments/start-contract.md`
- `plugins/dev/skills/execute-plan/references/swarm-dispatch.md`
- `docs/dev.md`
- `docs/agy.md`
- `test/dev-hooks.test.mjs`
- `catalog/plugins/dev.json`

Out of scope:
- `wiki/plans/**` — historical plans keep the word hydrogen; the orchestrator maintains the plan files.
- `plugins/dev/hooks/**` — the hook's top-tier rule and its comments do not change (D3).
- `gemini-4-neon-high` and `gemini-4-carbon-high` anywhere — unchanged ids; do not drop their `4`.
- `plugins/dev/skills/write-plan/**` — it names only the carbon tier.
- `package.json` version, tags, `dist/` — release work is not part of this.

### Stop and report if

- A task's anchor is missing, or the code there differs from what the task describes.
- A task needs a file outside the in-scope list.
- Two tasks contradict each other, or a task contradicts the code it changes.
- The word `hydrogen` appears in an in-scope file at a place no task names.

## Verification

### Milestone validations

- Milestone 1: `grep -rniI hydrogen plugins docs catalog src test MARKET_README.md` -> no output
- Milestone 2: `node --test test/dev-hooks.test.mjs` -> exit 0; `grep -n '"version"' catalog/plugins/dev.json` -> `0.38.0`

### Commands

| Purpose | Command | Expected result |
| --- | --- | --- |
| Tests and build | `npm run verify` | exit 0 |
| Built bundles | `grep -rliI hydrogen dist` | no output |
| Built bundles | `grep -rlI "gemini-helium-high" dist/plugins/dev dist/agy/dev dist/fx/dev` | lists the explore, write-plan and execute-plan skills and `swarm-dispatch.md` in each bundle |
| Truncation window | `head -c 24000 dist/agy/dev/skills/execute-plan/SKILL.md \| grep -c helium` | at least 1 (the bare skill directory name; adjust the path to what the build emits) |
| Menu on agy (acceptance) | Install `dist/agy/dev` with `npm run install:agy -- dev`; in a scratch git repository, one headless agy run that asks `/dev:explore` for a trivial change and to print the execution-mode options of its departure check | the options are Subagent (helium), Subagent (neon), Subagent (carbon), Self |
| Dispatch on agy (acceptance) | In the same scratch repository, one headless agy run that executes a one-task plan with `Execution: subagent(helium)` and prints `swarm{action:"status"}` | a worker on `gemini-helium-high` |

Headless agy: `agy` is a shell alias; in print mode pass the prompt as `-p='…'` and put
`--model` elsewhere on the command line.

### Done criteria

- [ ] All listed commands pass.
- [ ] Every task's `After` state holds.
- [ ] No shipped skill, doc or built bundle contains `hydrogen`; `wiki/plans/` history is untouched.
- [ ] The diff touches no sentence other than the ones the tasks name, and adds no Hydrogen alias or mapping (D2).
- [ ] `plugins/dev/hooks/` is unchanged (D3).
- [ ] No out-of-scope files changed.
- [ ] The Outcome is appended and `wiki/plans/README.md` status is updated.

### Merge and deploy

- The change reaches users only with a builder release: after merging, `npm version` and
  `git push origin main --follow-tags` publish dev 0.38.0. That is the owner's step, not part of
  this plan.
- The local agy installation keeps dev 0.37.0 until `npm run install:agy -- dev` is run from
  `main`; the acceptance runs install the branch's build.

## Outcome

- Status: APPROVE — 2026-12-19
- Mode: subagent(sonnet), one work package, no revision round
- Commits: `5812f90..aa9590f`
- Deviations: none. Under Your call the executor left the `docs/agy.md` paragraph unwrapped (the new text is shorter) and appended the two test pairs at the end of the array.
- Acceptance: on agy 1.6.1 with dev 0.38.0 installed from this branch, in a scratch repository on a Neon (High) session. The departure check of `/dev:explore` offered Subagent (helium), Subagent (neon), Subagent (carbon) and Self. A one-task plan recorded as `subagent(helium)` was dispatched with `swarm{action:"add"}`, and `swarm{action:"status"}` showed the worker on `gemini-helium-high` (`Gemini Helium (High)`). The worker did not finish: the headless `-p` process exited when the orchestrator ended its turn after the `add`, and the worker was cancelled with it (`stopped`, no final post, no commit). The same run completed on agy 1.6.0 the day before, so the end-to-end path under Helium is confirmed only up to the pinned dispatch.
- Follow-ups: a headless (`-p`) `dev:execute-plan` run on agy 1.6.1 loses its swarm workers when the turn ends after `add` — check whether interactive sessions are affected and whether the swarm reference needs a headless path. Publishing needs a builder release from `main`.
