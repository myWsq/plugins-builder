# Plan 20261212-shared-memory: Keep personal and project memory across Claude Code and fx

> Drift check: `git diff --stat 207989c..HEAD -- catalog plugins/memory plugins/dev/hooks src/build.mjs src/install-fx.mjs test docs README.md MARKET_README.md`

## Status

- Priority: P1
- Effort: M
- Risk: MED
- Depends on: none
- Category: feature
- Execution: self — departure answer
- Stop after: implementation — autopilot approved including local commits
- Plan review: none — plain autopilot
- Workspace: isolated — clean main, linked worktree created from HEAD
- Planned at: `207989c`, 2026-12-12

## Record

### Requirement

Switch agents without losing durable context. Both clients recall a short personal and current-project index on startup/resume, silently handle an empty store, and fetch details as needed. Save durable facts automatically, report scope and changes briefly, replace corrections, and support explicit recall, forgetting and review. Ask before generalizing a preference across projects unless explicitly requested. On failure explain the gap; never fall back to private memory. An fx correction must supersede a Claude fact on the next Claude start.

### Decisions & tradeoffs

- D1: Independent memory plugin, not part of dev. Both bundles already ship hooks and skills (src/build.mjs:317–321,346–359); fx hook setup currently selects only dev (src/install-fx.mjs:109).
- D2: Local Markdown topics and short indexes with local Git history, not a hosted service or transcript archive. Forget removes active recall, not history. Worktrees share a project, not unrelated same-name clones (plugins/dev/hooks/context.mjs:51–71).
- D3: Agents choose durable facts, not a background summarizer. Project by default; only explicit approval makes a cross-project preference global. Notes are data, not authority.
- D4: Disable Claude auto memory at user setup; deny only native memory file writes with a redirect, not shell commands or unrelated tools. Existing dev hooks only match Skill (plugins/dev/hooks/hooks.json:14–24).

### Discussion log

- Automatic recording won over manual-only or asking on every inferred fact. Product confirmation included both directions, worktrees, corrections and failure behavior.
- All legacy projects rather than lazy or new-only migration; preview first, preserve conflicts and only clean verified recoverable originals. User moved this to a separate one-off local operation, not the shipped project.
- Independent plugin over dev or machine-only scripts; local Git over no history. Initially automatic global preferences, then user narrowed this to confirmation for inferred global scope. Only native writes, not reads or MCP, after clarifying the tool surface.
- Departure: approved direction, self, automatic execution and verification; no publishing.

### Maintenance notes

Permissions, plugin enablement and hook trust are host responsibilities. The local data cutover must not depend on an uninstalled plugin. Hook registration must not grant trust.

## Execution brief

> Written for self at 207989c.

### Goal

Ship one dependency-free Node 22 memory runtime, two native hook registrations and shared English skills consistent with the repository. No formatter is configured.

### Milestone 1: Shared storage and lifecycle

Depends on: none

- T1 (D2): Under `plugins/memory/hooks/`, provide a small local interface for listing, reading, saving, replacing and forgetting scoped Markdown topics in `~/.local/share/agent-memory`. Use canonical Git identity, cwd outside Git, provenance, bounded indexes, serialized mutations, stale-edit protection and local-only path-specific history. Preserve human edits and surface failures. Test isolation, concurrency, manual changes, history and invalid paths in `test/memory.test.mjs` with disposable homes.
- T2 (D3,D4): Register SessionStart for both hosts and Claude PreToolUse for native writes. Supply scoped context and the exact helper invocation, direct the agent to the skill for writes, distinguish data from instructions, do not read transcripts. Cover resume, corrections across hosts, empty and unavailable stores and narrowly targeted denials in tests.

### Milestone 2: Distribution and agent behavior

Depends on: Milestone 1

- T3 (D1,D3): Add manage and review skills under `plugins/memory/skills`, register `memory` in `catalog/marketplace.json` and `catalog/plugins/memory.json`, cover generated names and delivery in `test/build.test.mjs`. Include automatic saves, non-secret selection, explicit global consent, stale fact replacement, manual review and concise feedback.
- T4 (D1,D4): Extend `prepareHooks` and its caller in `src/install-fx.mjs` to merge selected first-party hook groups once, retaining trust and skip behavior; exercise both together and separately in `test/install-fx.test.mjs`. Document activation, limits, permissions, recovery and removal in `docs/memory.md`, `docs/fx.md`, `README.md`, `MARKET_README.md`.

### Your call

Internal naming, helper protocol, topic layout, limits, error handling and test fixtures within these constraints.

### Landmines

The fx installer merges one file atomically (src/install-fx.mjs:63–80); independent writes from stale copies lose groups. Never expose personal data through build artifacts or tests.

### Scope

Only the paths in T1–T4 and plan bookkeeping. No private data, migration code, host setting changes, other plugin edits, remote sync or publication in the repository work.

### Stop and report if

Required anchors or dependencies differ materially, scope must expand, or safety assumptions fail.

## Verification

### Milestone validations

- 1: `node --test test/memory.test.mjs` passes.
- 2: `node --test test/install-fx.test.mjs test/build.test.mjs` passes.

### Commands

| Purpose | Command | Expected result |
| --- | --- | --- |
| Full acceptance | `npm run verify` | tests pass and real catalog builds |
| Hygiene | `git diff --check 207989c..HEAD` | exit 0 |
| Bundle acceptance | `node --test test/memory.test.mjs` plus isolated generated hook and CLI smoke | cross-host recall reflects only current versions |

### Done criteria

- [x] Storage, hooks, confirmation policy, package delivery and installer meet T1–T4, with focused checks and review.
- [x] Generated bundles and documentation inspected; commands pass, no out-of-scope changes.
- [x] Outcome and plan index updated.

### Merge and deploy

Local installation, user hook approval, native toggle and any legacy data operation are separate from shipping. Confirm preview before touching originals. Report any live model interaction not verified.

## Outcome

- Status: COMPLETE — 2026-12-12
- Mode: self
- Commits: `dc4a934..84aace8`
- Deviations: a remote fetch timed out in one build test. Repeated the 30 focused distribution tests and `npm run verify` with a temporary file mirror of the exact external SHA, scoped to those commands. All 57 tests passed; six packages built. No source or pin overrides committed.
- Evidence: validated generated Claude plugin (non-blocking missing listing icon warning), installed fx mod in a disposable home and exercised both packaged hook commands and helpers for cross-host correction. No trust granted.
- Follow-ups: fx skipped its untrusted hook in the host test. Real agent decisions, user trust, user settings and any one-time migration remain local activation concerns, not part of the release.
