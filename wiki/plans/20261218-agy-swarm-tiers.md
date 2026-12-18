# Plan 20261218-agy-swarm-tiers: dev execution tiers on agy are agy models dispatched through swarm

> Three parts for three readers. The Record says why and stays true after the
> code moves on. The Execution brief is the only part a delegated executor
> receives. Verification is the orchestrator's. At close, `dev:execute-plan`
> appends an Outcome and updates `wiki/plans/README.md`.
>
> Drift check: `git diff --stat f6cde73..HEAD -- plugins/dev test/dev-hooks.test.mjs docs/agy.md docs/dev.md catalog/plugins/dev.json src/build.mjs AGENTS.md`

## Status

- Priority: P2
- Effort: M
- Risk: MED
- Depends on: none
- Category: feature
- Execution: subagent(opus) — departure check
- Stop after: implementation — departure check, plain autopilot
- Plan review: none — departure check; the audit was not offered because the orchestrator already runs on the top tier
- Workspace: isolated — planning started in the main worktree with a clean tree; branch `dev/20261218-agy-swarm-tiers`
- Planned at: `f6cde73`, 2026-12-18

## Record

### Requirement

The dev skills ship to agy with the same text as every other host, and that text names the Claude
tiers `sonnet`, `opus` and `fable`. agy cannot dispatch those names: the previous agy plan
(`wiki/plans/20261217-agy-support.md`) left "mapping Claude model tiers to agy models" out of scope
and covered it with one sentence telling the agent to omit unsupported overrides. On agy the
execution-mode question is therefore a false choice between three options that all run on the same
model, the recommendation treats every agy model as `opus`, and the plan audit can never run.

Once this is done, the dev skills on agy offer agy's own models and really dispatch them. Claude
Code and fx keep their behaviour and their wording.

Product conclusions, confirmed by the owner:

- **Consumer**: whoever runs `dev-explore`, `dev-write-plan` or `dev-execute-plan` in agy.
- **Execution-mode question on agy** offers exactly four options, in this tier order:
  1. Subagent (hydrogen) — mechanical, well-specified implementation; the position `sonnet` holds.
  2. Subagent (neon) — ordinary implementation that needs judgment; the position `opus` holds.
  3. Subagent (carbon) — implementation that needs the top tier; the position `fable` holds.
  4. Self.
  The owner set the order Hydrogen, Neon, Carbon; Carbon is the top tier.
- **Recommendation** follows the existing rule with these tiers: a task tier different from the
  orchestrator's recommends that tier's subagent, the same tier recommends Self, and evident
  concurrency recommends the subagent on that tier. The orchestrator's tier comes from the session
  model's name: Hydrogen, Neon and Carbon each count as their own tier; a Claude session on agy
  counts Sonnet as the hydrogen tier and Opus as the neon tier; any other name counts as neon.
- **Models**: `gemini-4-hydrogen-high`, `gemini-4-neon-high`, `gemini-4-carbon-high`. A model or
  reasoning effort the user names is dispatched as named.
- **Dispatch** uses agy's `swarm` tool, one worker per brief or work package, pinned to the model.
  It is not a swarm collaboration: no narrator, monitor, verifier or channels, and every check
  stays with the orchestrator. After adding the workers the orchestrator ends its turn; a worker's
  post to `@coordinator` wakes it. Revisions go to the same worker on the board. Workers are
  killed once their work is verified.
- **Plan audit** becomes available on agy: offered when the orchestrator is not on Carbon, with a
  Carbon (High) worker as the reviewer; omitted when the orchestrator already runs on Carbon.
- **Failure paths**: a refused or out-of-quota model, or a missing `swarm` tool, sends
  implementation to Self and the report says so. The audit never substitutes another model; it
  follows the existing dispatch-failure rule and stops.
- **Plan files** written on agy record `subagent(hydrogen)`, `subagent(neon)`, `subagent(carbon)`
  or `self`. Across hosts the tiers correspond by position: `sonnet` and `hydrogen`, `opus` and
  `neon`, `fable` and `carbon`.
- **Not in scope**: tiers on fx; agy's `invoke_subagent` aliases; swarm narrator, monitor and
  channels.
- **Observable when done**: in agy the departure check of `dev-explore` shows the four options
  above and no Claude tier name; a small plan run on a subagent tier shows its worker on the
  matching model in `swarm{action:"status"}`, and the orchestrator receives the result and
  verifies it.

### Decisions & tradeoffs

- **D1 Host differences are prose in the shared text**: agy rules are written as "On agy, …"
  sentences in the one rendered copy of each skill. Rejected: per-host rendering or target markers —
  the compiler renders each skill once and a leftover target marker is a build error.
  Based on: `AGENTS.md` ("Skill Markdown is rendered once"), `src/build.mjs:368` (the agy skills
  are a copy of the fx skills).
- **D2 The start contract carries everything agy needs to choose and dispatch a tier**: the tier
  correspondence, the pointer to the swarm dispatch reference, and the audit reviewer's tier are
  stated in `plugins/dev/fragments/start-contract.md`, which all three skills include near the top.
  Other places may point to it but never restate the correspondence. Rejected: stating the
  correspondence in each skill body — three copies drift, and some agy surfaces load only the first
  24000 bytes of a skill body, so a rule placed late may not be read.
  Based on: `docs/agy.md` ("Known limitation"), `plugins/dev/skills/execute-plan/SKILL.md` is
  29961 bytes and `plugins/dev/skills/write-plan/SKILL.md` 26593 bytes at `f6cde73`.
- **D3 Dispatch on agy goes through `swarm`, not `invoke_subagent`**: the worker is added with an
  explicit model id. Rejected: `invoke_subagent` with `flash`, `pro` or `inherit` — its `Model`
  parameter accepts only `inherit`, `flash_lite`, `flash` and `pro`; measured from the subagents'
  transcripts on agy 1.6.0, `flash` ran `gemini-4-hydrogen-tiered-high` and `pro` ran
  `gemini-4-hydrogen-tiered-xhigh` under both a Neon and a Claude Opus session, and `inherit` ran
  the session model. No documented setting remaps the aliases, so they cannot reach Neon or Carbon.
  Based on: Discussion log 2 and 3; a `swarm{action:"add", model}` run in an ordinary session
  pinned workers to `gemini-4-carbon-high` and `claude-sonnet-5-5-medium`, confirmed by
  `swarm{action:"status"}`.
- **D4 The swarm protocol lives in one reference file of `dev:execute-plan`**, and
  `SKILL.md` points to it from "Choose execution mode". Rejected: writing it into `SKILL.md` — the
  file is already past agy's body limit and the protocol concerns one host. The audit's dispatch on
  agy is a short self-contained paragraph in `write-plan/references/plan-audit.md`, because a path
  into another skill's directory differs per host.
- **D5 On agy the skills never discover models before dispatching**: the worker is added with the
  tier's model id directly, and a refusal is handled as a failure path. Rejected: calling
  `swarm{action:"models"}` first — the skill forbids model discovery and probe agents, and the tier
  ids are fixed by this plan.
  Based on: `plugins/dev/skills/execute-plan/SKILL.md` ("never run model discovery or launch probe
  agents from this skill").
- **D6 The agy hook reports the orchestrator model**: on `SessionStart` and on a turn that names
  `dev-explore` or `dev-write-plan`, the agy hook adds a `<dev-orchestrator>` block built from the
  hook input's `modelName`, with `top-tier: yes` when the name contains `carbon` and `no`
  otherwise. It still never emits `<dev-publish>`. This reverses the earlier rule that agy gets no
  orchestrator facts: that rule guarded publication, and the session's model name grants nothing.
  Rejected: leaving the model to the agent's own reading of its context — the audit's availability
  gate needs a deterministic `top-tier` value.
  Based on: `plugins/dev/hooks/context.mjs:230-232`, `test/dev-hooks.test.mjs:471`.
- **D7 The agy model name is accepted as an id or a display name** `(decided while planning)`:
  whether `modelName` is `gemini-4-neon-high` or `Gemini 4 Neon (High)` was not measured, so the
  agy path validates it as one line of at most 200 characters drawn from letters, digits, space,
  and `( ) . _ : / -`, and omits the block for anything else. Rejected: reusing the Claude `MODEL`
  pattern — it rejects spaces and parentheses, so a display name would silently drop the block.
  Based on: `plugins/dev/hooks/context.mjs:7`.
- **D8 Delegation keeps dev's own git worktrees**: workers are added without a `workspace`
  argument, and the brief names the absolute working directory. Rejected: swarm's `share` or
  `branch` workspaces — killing a worker deletes such a workspace, and the merge flow would differ
  from every other host.
- **D9 fx wording is unchanged in meaning**: the two sentences that today cover "fx and agy" for
  tiers and for the audit keep applying to fx alone.

### Discussion log

1. Product form on agy — options: map to agy models (recommended) / collapse to subagent and self
   / reword only / no change. Answer: map to agy models.
2. The owner asked whether the subagent aliases can be configured and why no higher model can be
   chosen. Investigated: the aliases are fixed at Hydrogen and not configurable; only `inherit`
   and the `swarm` tool reach other models.
3. Menu form — options: flash / pro / inherit / self (recommended) / keep the Claude names and map
   at dispatch / pro / inherit / self / switch to swarm dispatch. Answer: switch to swarm dispatch.
   Settled D3.
4. Tier models — options: Hydrogen, Carbon, Neon in rising order (recommended) / follow the
   session's model family / pick from the live list. Answer, in the owner's words: "Hydrogen ->
   Neon -> Carbon". Settled the tier order with Carbon on top.
5. Product confirmation — the summary under Requirement, including `high` effort by default, the
   audit on Carbon, and the positional correspondence across hosts. Answer: confirmed.
6. Departure check — direction approved; execution `subagent(opus)`; plain autopilot.
7. D7 `(decided while planning)`.

### Maintenance notes

- The tier model ids are literal strings in the skill text. When agy renames or retires a model,
  the start contract and the swarm reference change together, and the dev version is bumped.
- Measured on agy 1.6.0 with one account. `post_message`, `read_board` and `swarm_wait` become
  available only on the turn after the first `swarm{action:"add"}`.
- `swarm` is labelled preview and quota heavy by agy.
- A session on agy's Orchestrator model reports a name without a tier word unless agy sends the
  display name; such a session counts as the neon tier.
- Ending the turn and being woken by a worker's post was observed in headless `-p` mode only.

## Execution brief

> Written for `subagent(opus)` at `f6cde73`. Implement the tasks in
> order. Decide only what Your call leaves to you; on anything else that is
> unclear, stop and report.

### Goal

The `dev` plugin's three skills (`plugins/dev/skills/explore`, `write-plan`, `execute-plan`) ship
to three hosts — Claude Code, fx and agy — from one rendered copy of each file. Their text names
the Claude model tiers `sonnet`, `opus` and `fable`, which agy cannot dispatch. Change the text so
that on agy the tiers are agy's models, dispatched through agy's `swarm` tool, and make the agy
hook report the orchestrator's model. Claude Code and fx must behave exactly as before.

Conventions that govern every task:

- Skill text, documentation and code comments are English.
- Host differences are plain sentences beginning "On agy, …" or "On fx, …" in the shared text.
  Never add HTML-comment target markers or any templating; the build rejects them.
- A fragment under `plugins/dev/fragments/` must end with a newline and contain no include
  directive.
- Skill names are written `dev:explore`, `dev:write-plan`, `dev:execute-plan` in the source; the
  build rewrites them for fx and agy.
- Tests are `node:test` files under `test/`; follow the helpers already in
  `test/dev-hooks.test.mjs`.
- The project has no formatter; match the surrounding style.

The agy tiers, used throughout:

| Position | Claude tier | agy tier | agy model id |
| --- | --- | --- | --- |
| mechanical, well-specified | `sonnet` | `hydrogen` | `gemini-4-hydrogen-high` |
| ordinary, needs judgment | `opus` | `neon` | `gemini-4-neon-high` |
| top tier | `fable` | `carbon` | `gemini-4-carbon-high` |

Facts about agy's `swarm` tool, measured on agy 1.6.0, that the text you write must match:

- It is available in an ordinary session; no slash command or skill needs loading.
- `swarm{action:"add", name:"<worker>", model:"<model id>", brief:"<text>"}` starts a worker in its
  own conversation, pinned to that model. Worker names are lowercase, start with a letter or
  digit, use `a-z 0-9 - _`, are at most 24 characters, and cannot be `all`, `coordinator` or start
  with `coordinator-`. A killed name cannot be reused.
- The brief is posted publicly on the swarm's board and is everything the worker receives.
- `post_message`, `read_board` and `swarm_wait` are not available until the turn after the first
  `add`. The orchestrator adds every worker of a dispatch in one turn and ends the turn; a board
  post that names `@coordinator` wakes it.
- `read_board{since:<seq>}` returns the posts; `swarm_wait{since:<seq>}` sleeps until the next one.
- `post_message{text:"@<worker> …"}` wakes that worker with its conversation intact.
- `swarm{action:"status"}` lists each member's model and state (`waiting`, `working`, `stopped`,
  `killed`). `swarm{action:"kill", name}` is permanent.
- `add` refuses a model whose quota is exhausted.
- Without a `workspace` argument a worker shares the orchestrator's working copy.

### Milestone 1: the skills name agy's tiers and dispatch through swarm

Depends on: none

#### T1 · The start contract states agy's tiers, dispatch path and audit reviewer

- Where: `plugins/dev/fragments/start-contract.md` — the first paragraph, the sentences
  "On fx and agy, the execution tiers describe task difficulty, not model IDs: omit unsupported
  model overrides and report the fallback. Do not offer the optional top-tier audit on fx or agy
  unless the required reviewer model is known to be available."
- Change: make those two sentences apply to fx alone, and add the agy rules beside them.
- After: the paragraph says, for agy, all of the following (D2):
  - the execution tiers are `hydrogen`, `neon` and `carbon`, standing in the positions of
    `sonnet`, `opus` and `fable`, with the three model ids from the table above;
  - wherever the skills name a Claude tier — option labels, the recommendation rule, the recorded
    `Execution:` value, the brief-sizing rules — the agy tier in the same position is meant, so
    the question offers Subagent (hydrogen), Subagent (neon), Subagent (carbon) and Self, and the
    answer is recorded as `subagent(hydrogen)`, `subagent(neon)`, `subagent(carbon)` or `self`;
  - a plan whose `Execution:` names the other host's tier is read by position;
  - the orchestrator's tier is read from the session model's name: hydrogen, neon or carbon by
    that word; a Claude Sonnet session counts as hydrogen and a Claude Opus session as neon; any
    other name counts as neon;
  - delegation and the plan audit dispatch a worker through agy's `swarm` tool pinned to the
    tier's model id, following the swarm reference of `dev:execute-plan` (name the file T2
    creates), never the generic subagent's model aliases;
  - the plan audit's reviewer is the `carbon` tier, and an orchestrator already on Carbon gains
    nothing from it.
  The fx rules read as before, with "fx" where "fx and agy" stood. The other sentences of the
  paragraph that cover "fx and agy" — opening the skills by name, host permissions, the host
  model for the orchestrator, leaving the branch unpublished — are unchanged. The file ends with
  a newline.
- Don't: restate the tier table anywhere else in `plugins/dev/` except the reference file of T2,
  which needs the model ids to dispatch (D2).

#### T2 · A swarm dispatch reference exists for `dev:execute-plan`

- Where: new file under `plugins/dev/skills/execute-plan/references/`.
- Change: write the reference the orchestrator follows on agy in place of the "Dispatch",
  "Monitor" and "Revise" mechanics of `references/delegation.md`. The prompt contract of
  `delegation.md` ("Prompt" section) still defines what the worker is told.
- After: the file tells an orchestrator on agy how to do each of these, consistent with the facts
  listed under Goal:
  - map the execution mode to the model id, and use a model or effort the user named as named
    (D3);
  - add one worker per brief, work package or group member with `swarm{action:"add"}`, passing
    `name`, `model` and `brief`, and no `workspace` argument (D8); the brief is the full
    delegation prompt plus the absolute working directory to work in and the instruction to post
    one final message that starts `@coordinator [done]` with its report, or `@coordinator` with
    the reason when it stops to report;
  - keep secrets and anything not meant for every worker out of the brief, since the board is
    public to the swarm;
  - add every worker of the dispatch in the same turn, then end the turn and wait to be woken;
    after that read the board with `read_board` and wait for the remaining workers with
    `swarm_wait`;
  - monitor with `swarm{action:"status"}` alongside the repository checks `delegation.md` already
    requires, and never treat the worker's report as proof;
  - send a revision to the same worker with `post_message` naming it, carrying what
    `delegation.md`'s "Revise" section requires; a killed worker is replaced by a new worker under
    a new name with a self-contained brief;
  - kill each worker once its work is verified and, for a concurrent unit, merged;
  - on a refused model, exhausted quota, or a missing `swarm` tool: fall back to self-execution
    and say so in the final report; never add the worker on a different model instead (D5);
  - add no narrator, monitor or verifier worker, create no channels, and do not load agy's swarm
    skill: verification stays with the orchestrator.
  It states that it applies on agy only.
- Don't: tell the orchestrator to call `swarm{action:"models"}` before dispatching (D5).

#### T3 · `dev:execute-plan` points agy at the swarm reference

- Where: `plugins/dev/skills/execute-plan/SKILL.md` — section "Choose execution mode", from
  "Two modes:" to "Record the answer as"; and `references/delegation.md` — section "Dispatch".
- Change: add the agy rule to the section without rewording the Claude definitions.
- After:
  - "Choose execution mode" says that on agy subagent delegation dispatches a `swarm` worker on
    the agy tier per the reference of T2, that the start contract defines the agy tiers, and that
    this worker is the one executor type permitted on agy — the sentence "Never dispatch any other
    agent type for implementation" keeps holding for every other agent type;
  - the sentence about a tier alias the host does not support ("dispatched to the generic subagent
    without the override") is marked as not applying on agy, where the failure path of the
    reference applies;
  - the new text sits before the line beginning "Record the answer as", so it falls within the
    first 24000 bytes of the file (D4);
  - `delegation.md`'s "Dispatch" section opens by sending an orchestrator on agy to the reference
    of T2 for dispatch, monitoring and revision.
  Every existing sentence about `sonnet`, `opus` and `fable` stays word for word.
- Don't: add the tier names or model ids here (D2).

#### T4 · The audit and the departure check apply on agy

- Where: `plugins/dev/skills/write-plan/SKILL.md` — step "### 5. Plan audit", the sentence
  beginning "On fx and agy, if the top-tier reviewer is not known to be available";
  `plugins/dev/skills/write-plan/references/plan-audit.md` — the paragraphs before "## The brief";
  `plugins/dev/skills/explore/SKILL.md` — step 7 item 3, the sentence "On fx and agy, omit the
  audit unless the required reviewer model is known to be available."
- Change: narrow the two "On fx and agy" sentences to fx, and add how the audit runs on agy.
- After:
  - `write-plan/SKILL.md` step 5: the fx sentence applies to fx; on agy the audit is dispatched as
    `plan-audit.md` describes, and a refused dispatch falls under step 5.4. The skip on
    `top-tier: yes` already covers an orchestrator on Carbon; say so in a clause where the text
    says "the audit dispatches the top Claude tier".
  - `plan-audit.md`: a paragraph, self-contained (D4), saying that on agy the reviewer is a
    `swarm` worker added with `model` `gemini-4-carbon-high` and the audit brief as its `brief`,
    told to change nothing and to post one final message starting `@coordinator [done]` with its
    findings; the orchestrator ends its turn after the add, reads the answer from the board, sends
    a reconcile call to the same worker by `post_message`, and kills the worker afterwards. A
    refused add is a dispatch failure; never run the audit on another model.
  - `explore/SKILL.md` step 7 item 3: the fx sentence applies to fx; on agy the audit is offered
    under the same availability gates, with the `swarm` tool in the place of the subagent tool.
  The step 5.4 text "the host has no subagent tool" also names the refused agy dispatch.
- Don't: change the rule for when the audit is recommended; only availability on agy changes.

### Milestone 2: the agy hook reports the orchestrator model

Depends on: none. Milestone 1 and Milestone 2 touch disjoint files and are independent.

#### T5 · agy gets a `<dev-orchestrator>` block

- Where: `plugins/dev/hooks/context.mjs` — `runAgyHook`, the comment above `agySkill`
  ("Like fx, a name is not proof of plugin identity, so agy never gets orchestrator or publish
  facts."), and the constant `TOP_TIER`.
- Change: build the orchestrator block on agy from `input.modelName`.
- After:
  - on `SessionStart`, and on a `PreInvocation` turn that names `dev-explore` or
    `dev-write-plan`, the injected text ends with
    `<dev-orchestrator at="<at>">\nmodel: <modelName>\ntop-tier: yes|no\n</dev-orchestrator>`,
    separated from the workspace block by a blank line, in the same shape the Claude path emits;
  - `top-tier` is `yes` when the name contains `carbon`, case-insensitive, and `no` otherwise
    (D6);
  - a turn that names `dev-execute-plan` gets no orchestrator block, as on Claude Code;
  - `modelName` is used only when it is a string of 1 to 200 characters consisting of letters,
    digits, spaces and `( ) . _ : / -`; otherwise the block is omitted and the rest of the output
    is unchanged (D7);
  - agy output never contains `<dev-publish>`;
  - the Claude and fx paths produce byte-identical output to before;
  - the comment states the new rule.
- Don't: read a transcript on agy, and do not reuse the `MODEL` pattern for `modelName` — it
  rejects display names (D7).

#### T6 · Tests cover the agy orchestrator block

- Where: `test/dev-hooks.test.mjs` — the test "agy never reports the orchestrator or publication
  facts, even from a linked worktree", and the `agyRun` helper, whose default `modelName` is
  `"fable"`.
- Change: replace that test's orchestrator assertion and add cases; update any existing agy test
  whose exact-text expectation now gains the block.
- After: tests assert, as input → expected:
  - `SessionStart` with `modelName: "gemini-4-carbon-high"` → block with that model and
    `top-tier: yes`;
  - `SessionStart` with `modelName: "Gemini 4 Neon (High)"` → block with that model and
    `top-tier: no`;
  - a turn naming `dev-explore`, and one naming `dev-write-plan` → block present with
    `at="dev-explore"` / `at="dev-write-plan"`;
  - a turn naming `dev-execute-plan` → no orchestrator block;
  - `modelName` containing a newline or `</dev-orchestrator>`, a non-string, or a missing one →
    no orchestrator block, workspace block still present;
  - from a linked worktree, no agy output contains `dev-publish`, and no `gh` call is made.

### Milestone 3: documentation and version

Depends on: Milestone 1 and Milestone 2.

#### T7 · The docs describe the agy tiers and the dev version is bumped

- Where: `docs/agy.md` — the first line ("Tested with agy (the Antigravity CLI) 1.5.32") and the
  paragraph beginning "The dev hooks never report the orchestrator model"; `docs/dev.md` — the
  mode table under the execution-mode description and the paragraph beginning "The
  execution-mode question therefore has exactly four answers"; `catalog/plugins/dev.json` —
  `"version": "0.35.0"`.
- Change: bring the docs in line with Milestones 1 and 2 and bump the version.
- After:
  - `docs/agy.md` says the swarm dispatch was measured on agy 1.6.0; lists, under the hooks, that
    the dev hook also reports the session model as `<dev-orchestrator>` at session start and when
    `dev-explore` or `dev-write-plan` is named, and still never reports whether a pull request can
    be opened; and states that on agy the dev skills offer the `hydrogen`, `neon` and `carbon`
    tiers with their model ids, dispatch them as `swarm` workers, and offer the plan audit with a
    Carbon reviewer unless the orchestrator already runs on Carbon. The sentence about describing
    tiers by difficulty is gone. It notes that `swarm` is a preview feature that uses quota.
  - `docs/dev.md` states the agy tiers and the positional correspondence once, next to the
    existing description of the four answers, and that on agy delegation runs as a `swarm` worker.
    The Claude description stays.
  - `catalog/plugins/dev.json` version is `0.36.0`.
- Don't: change `package.json`'s version or `docs/fx.md`.

### Your call

- The reference file's name (kebab-case, `.md`) and its section layout.
- The wording of every sentence, within the stated content.
- How the agy model validation and the tier check are written in `context.mjs`, and whether they
  share code with the existing path, as long as the Claude and fx output does not change.
- Worker naming advice in the reference, within the name rules listed under Goal.
- How the tests are grouped.

### Landmines

- `src/build.mjs` rewrites `plugin:skill` tokens in skill text for fx and agy. Write tool calls
  such as `swarm{action:"add"}` in backticks and avoid bare `word:word` tokens made only of
  lowercase letters, digits and hyphens outside code that is meant to be rewritten; check the
  built agy copy reads as intended.
- Several agy tests in `test/dev-hooks.test.mjs` compare the injected text exactly and call
  `agyRun`, whose default `modelName` now produces a block.

### Scope

In scope:
- `plugins/dev/fragments/start-contract.md`
- `plugins/dev/skills/execute-plan/SKILL.md`
- `plugins/dev/skills/execute-plan/references/delegation.md`
- `plugins/dev/skills/execute-plan/references/<new swarm reference>.md`
- `plugins/dev/skills/write-plan/SKILL.md`
- `plugins/dev/skills/write-plan/references/plan-audit.md`
- `plugins/dev/skills/explore/SKILL.md`
- `plugins/dev/hooks/context.mjs`
- `test/dev-hooks.test.mjs`
- `test/build.test.mjs` — only if an assertion there fails because of the changed text
- `docs/agy.md`, `docs/dev.md`
- `catalog/plugins/dev.json`

Out of scope:
- `plugins/dev/hooks/agy.json`, `hooks.json`, `fx.json` — the hook registrations do not change.
- `src/` — the compiler and installers do not change.
- `docs/fx.md`, `MARKET_README.md`, `AGENTS.md`, `package.json`.
- The brief-sizing rules in `write-plan/SKILL.md` step 4 and every sentence that names `sonnet`,
  `opus` or `fable` — they stay as written; the start contract maps them for agy.
- Other plugins.

### Stop and report if

- A task's anchor is missing, or the code there differs from what the task describes.
- A task needs a file outside the in-scope list.
- Two tasks contradict each other, or a task contradicts the code it changes.
- Keeping the Claude or fx hook output byte-identical is not possible with the change T5 asks for.
- The build rejects the new text and the fix would need a change under `src/`.

## Verification

### Milestone validations

- Milestone 1: `npm run build` -> exit 0; `head -c 24000 dist/agy/dev/skills/dev-execute-plan/SKILL.md | grep -c swarm` -> at least 1; `grep -c hydrogen dist/agy/dev/skills/dev-explore/SKILL.md dist/agy/dev/skills/dev-write-plan/SKILL.md dist/agy/dev/skills/dev-execute-plan/SKILL.md` -> at least 1 each; `grep -rn "On fx and agy, the execution tiers" plugins/dev` -> no match
- Milestone 2: `node --test test/dev-hooks.test.mjs` -> exit 0; `printf '%s' '{"hookEventName":"SessionStart","cwd":"'"$PWD"'","modelName":"Gemini 4 Carbon (High)"}' | node plugins/dev/hooks/context.mjs agy` -> output contains `top-tier: yes`
- Milestone 3: `npm run verify` -> exit 0; `grep -c '"version": "0.36.0"' catalog/plugins/dev.json` -> 1

### Commands

| Purpose | Command | Expected result |
| --- | --- | --- |
| Tests and build | `npm run verify` | exit 0 |
| Release gate against the published snapshot | `git clone --depth 1 https://github.com/myWsq/plugins.git <fresh mktemp dir>` then `npm run check:release -- --current <that dir> --next dist` | exit 0 |
| Install into agy (acceptance) | `npm run install:agy -- dev` | exit 0, `dev` listed at 0.36.0 |
| Menu on agy (acceptance) | In a scratch git repository, one headless agy run that asks `dev-explore` for a trivial change and to print the execution-mode options of its departure check and any `<dev-orchestrator>` block it received | four options: hydrogen, neon, carbon, Self; no `sonnet`, `opus` or `fable`; a block with the session model |
| Dispatch on agy (acceptance) | In the same scratch repository, one headless agy run that executes a one-task plan with `Execution: subagent(hydrogen)` and prints `swarm{action:"status"}` | a worker on `gemini-4-hydrogen-high`; its commit is in the repository; the orchestrator reports verification |

The acceptance runs write into the real `~/.gemini` and spend agy quota. The account's Gemini
pool was at 5% on 2026-12-18 and resets on 2026-12-23: run each acceptance command once, and if a
run is refused for quota, record it as not run with the reason rather than retrying. The dispatch
run also answers two questions the plan could not: whether a worker sharing the working copy can
commit in the directory its brief names, and what form `modelName` takes.

### Done criteria

- [ ] All listed commands pass, or an acceptance command is recorded as not run with its reason.
- [ ] Every task's `After` state holds.
- [ ] The tier correspondence appears in `plugins/dev/` only in the start contract and the swarm reference.
- [ ] `git diff f6cde73 -- plugins/dev` removes no sentence that names `sonnet`, `opus` or `fable`.
- [ ] The Claude and fx cases in `test/dev-hooks.test.mjs` are unchanged and pass.
- [ ] Required tests exist and assert meaningful behavior.
- [ ] Implementation follows every entry in Decisions & tradeoffs.
- [ ] No out-of-scope files changed.
- [ ] The Outcome is appended and `wiki/plans/README.md` status is updated.

### Merge and deploy

- The dev plugin goes to 0.36.0; the fingerprint covers the Claude, fx and agy trees, and all
  three change because the shared text changes.
- Publishing needs a builder release after merge: `npm version minor` on `main`, then
  `git push origin main --follow-tags`. That is the owner's step.
- agy users pick the change up by rerunning the agy installer.

## Outcome

- Status: APPROVE — 2026-12-18
- Mode: subagent(opus), one work package, no revision round
- Commits: `0b156cb..7ee3676`
- Deviations: none. Under Your call the executor named the reference `swarm-dispatch.md`, removed the `agyRun` helper's default `modelName` instead of editing the existing exact-text expectations, and defined a worker that has posted its final message and is `waiting` or `stopped` as exited.
- Acceptance: both agy runs passed on agy 1.6.0 with dev 0.36.0 installed from this branch, in a scratch repository on a Neon (High) session. The departure check of `dev-explore` offered Subagent (hydrogen), Subagent (neon), Subagent (carbon) and Self, with no Claude tier name, and offered the plan audit because the block said `top-tier: no`. A one-task plan recorded as `subagent(hydrogen)` was dispatched with `swarm{action:"add"}`; `swarm{action:"status"}` showed the worker on `gemini-4-hydrogen-high`, its commit landed in the checkout, and the orchestrator was woken, verified, closed the plan and killed the worker. The hook input's `modelName` is an id (`gemini-4-neon-high`).
- Follow-ups: still unmeasured — a worker committing inside a sibling git worktree (the acceptance run used the shared checkout itself), and waking the orchestrator in an interactive session (both runs were headless). The swarm reference does not say what happens to workers already added when a later `add` of the same concurrent dispatch is refused.
