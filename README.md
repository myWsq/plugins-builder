# plugins-builder

Engineering source for the personal [plugins](https://github.com/myWsq/plugins) marketplace.
This repository owns the catalog, plugin source, deterministic build, tests, and release workflow.
The sibling `plugins` repository is generated output and must not be edited by hand.

## Commands

```bash
npm ci --ignore-scripts
npm test
npm run build
npm run verify
```

- `npm run build` rebuilds `dist/` from scratch.
- `npm run verify` runs tests and a real catalog build.
- `sh install-fx.sh` installs or updates the **published** marketplace, not local changes. The
  release also ships this [remote installer](docs/fx.md) at its root.
- `npm run install:fx` builds and installs all mods from `dist/fx/` and registers the dev and memory hooks.
  For a subset, use `npm run install:fx -- --no-hooks dev git`. The standalone installer is also
  shipped at the marketplace root; it never grants hook trust.
- `sh install-agy.sh` installs or updates the **published** marketplace in agy. The release ships
  this [remote installer](docs/agy.md) at its root as well.
- `npm run install:agy` builds and installs all plugins from `dist/agy/` with `agy plugin install`.
  For a subset, use `npm run install:agy -- dev git`. The dev and memory plugins run their hooks
  whenever they are enabled in agy.

Publishing to the sibling `plugins` repository happens only in the release workflow. There is no
local sync path: to try a change before releasing, install the plugin from `dist/` directly.

## Source layout

```text
catalog/                  Marketplace and plugin metadata
docs/                     Free-form marketplace documentation
MARKET_README.md           Source for the generated marketplace README
plugins/<name>/skills/    Canonical skill source
plugins/<name>/fragments/ Reusable skill Markdown, inserted by include
plugins/<name>/hooks/     Optional hooks tree, shipped verbatim; hooks/agy.json registers agy hooks
plugins/<name>/agents/    Optional agent definitions, shipped verbatim
src/                      Build and release tooling, including install-fx.mjs and install-agy.mjs
install-fx.sh             fx bootstrap, copied to the marketplace root
install-agy.sh            agy bootstrap, copied to the marketplace root
test/                     Determinism and safety tests
dist/                     Generated marketplace tree
```

Claude Code bundles live at `dist/plugins/<name>/`, experimental fx mods at `dist/fx/<name>/`
and native agy plugins at `dist/agy/<name>/`. The Claude marketplace index remains at
`dist/.claude-plugin/marketplace.json`. The builder derives local fx skill names from the plugin
and skill directories, and the agy plugins carry the Claude Code skill directories.
`BUILD_INFO.json` lists these `namespacedMods` so the release gate fingerprints all three install
trees. External
bundles stay byte-for-byte upstream; when they have skills, the fx copy adds only `mod.json` and
the agy copy only `.antigravity-plugin/plugin.json`. Each agy plugin has that manifest, and the
dev and memory plugins a root `hooks.json` copied from `hooks/agy.json`, where agy reads plugin
hooks; the other hosts' `hooks/hooks.json` and `hooks/fx.json` stay out of it.
See [fx installation and hooks](docs/fx.md) and [agy installation and hooks](docs/agy.md). `MARKET_README.md` and `docs/` are copied verbatim
to the generated marketplace root. They are not duplicated inside installable plugin bundles.

## Reusable skill content

Reusable Markdown lives in flat, kebab-case files under `plugins/<name>/fragments/` and is inserted
into skill Markdown with an include on its own line:

```markdown
<!-- include commit-flow -->
```

Fragment files are source-only and are not copied into the plugin bundle. They must end with a
newline and may not contain other includes; missing, inline, or nested references fail the build.
Non-Markdown files under `skills/` are copied byte-for-byte.

Skill Markdown is shared by every consumer of the bundle. The compiler no longer renders per-target
blocks, and a leftover HTML-comment target marker in a skill or fragment fails the build rather than
shipping. Adding or changing rendered content changes installed plugin payload and therefore
requires a plugin version bump.

## Publishing

Pull requests and `main` pushes run verification only. A `vX.Y.Z` tag runs the release workflow:

1. The tag must equal `v<package.json.version>` and point to a commit on `main`.
2. Tests and a deterministic catalog build must pass.
3. Any changed plugin payload must carry a strictly greater plugin SemVer.
4. The generated tree is synchronized to `myWsq/plugins@main`.
5. The workflow creates the matching GitHub Release.

The target repository is written with a dedicated SSH deploy key. Its public key is a write-enabled
deploy key on `myWsq/plugins`; its private key is stored in the builder's
`MARKETPLACE_REPO_SSH_KEY` Actions secret. See [AGENTS.md](AGENTS.md) for the full source, version,
bootstrap, and failure-handling contract.

## External plugin sources

Plugins may also remain in their owning Git repositories. Register a credential-free repository
URL, plugin subdirectory and immutable commit SHA in an external catalog descriptor. The builder
collects the ready-to-install native plugin directory without running upstream build scripts;
metadata and version come from its original `plugin.json`. Public and private sources are supported.
See [external plugin delivery and authentication](docs/external-plugins.md) for the contract,
GitHub App configuration, update procedure and validation boundaries.

## Skill names

Plugin skills use Claude Code's `/plugin-name:skill-name` namespace. Keep the skill directory and
frontmatter `name` free of a redundant plugin prefix: `dev/skills/explore/` declares `name: explore`
and is invoked as `/dev:explore`. Use qualified names when referring to skills across instructions.
The fx copy uses `dev-explore` for both the directory and frontmatter `name`, invoked as
`$dev-explore`. The compiler rewrites qualified references to known local skills in the expanded
Markdown, including references in supporting files. There are no short-name aliases on fx.
The agy copy keeps the bare directory and frontmatter `name`, because agy namespaces plugin skills
itself: `explore` is invoked as `/dev:explore`, and its references are left unrewritten.
