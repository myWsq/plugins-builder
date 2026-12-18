import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";
import { fetchExternalPlugin, validateExternalBundle, validateExternalDescriptor } from "./external-plugin.mjs";

const modulePath = fileURLToPath(import.meta.url);
export const defaultProjectRoot = resolve(dirname(modulePath), "..");

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Both hosts consume the same rendered skills; never ship target-specific blocks.
const RETIRED_TARGET_DIRECTIVE_PATTERN = /<!--[\t ]*\/?(?:claude|codex|fx)[\t ]*-->/;
const FRAGMENT_FILE_PATTERN = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
const INCLUDE_DIRECTIVE_PATTERN = /^[\t ]*<!--[\t ]*include[\t ]+([a-z0-9]+(?:-[a-z0-9]+)*)[\t ]*-->[\t ]*$/;
const KNOWN_INCLUDE_DIRECTIVE_PATTERN = /<!--[\t ]*include\b.*-->/;
// agy prefers this native manifest over an upstream .claude-plugin/plugin.json.
const AGY_MANIFEST = join(".antigravity-plugin", "plugin.json");
// Other hosts' hook registrations; agy reports hooks/hooks.json as never loaded.
const FOREIGN_HOOK_FILES = new Set(["hooks.json", "fx.json"]);

function invariant(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function pathExists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

async function readJson(path) {
  let text;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    throw new Error(`Unable to read ${path}: ${error.message}`, { cause: error });
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON in ${path}: ${error.message}`, { cause: error });
  }
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function requireString(value, field) {
  invariant(typeof value === "string" && value.trim() !== "", `${field} must be a non-empty string`);
}

export function validatePluginDescriptor(plugin, expectedName = plugin?.name) {
  invariant(plugin && typeof plugin === "object" && !Array.isArray(plugin), "plugin descriptor must be an object");
  requireString(plugin.name, "plugin.name");
  invariant(NAME_PATTERN.test(plugin.name), `plugin.name must be kebab-case: ${plugin.name}`);
  invariant(plugin.name === expectedName, `plugin descriptor name ${plugin.name} must match catalog name ${expectedName}`);
  requireString(plugin.version, `${plugin.name}.version`);
  invariant(semver.valid(plugin.version) === plugin.version, `${plugin.name}.version must be strict semver`);
  requireString(plugin.description, `${plugin.name}.description`);
  requireString(plugin.author?.name, `${plugin.name}.author.name`);
  requireString(plugin.category, `${plugin.name}.category`);
}

export async function assertPortableTree(root) {
  const rootStat = await lstat(root);
  invariant(rootStat.isDirectory(), `Expected a directory: ${root}`);

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      const stat = await lstat(path);
      const displayPath = relative(root, path);
      invariant(!stat.isSymbolicLink(), `Symlinks are not allowed in plugin source: ${displayPath}`);
      invariant(stat.isDirectory() || stat.isFile(), `Unsupported filesystem entry in plugin source: ${displayPath}`);
      if (stat.isDirectory()) {
        await visit(path);
      }
    }
  }

  await visit(root);
}

export function expandSkillFragments(text, fragments, sourcePath = "Markdown source") {
  const output = [];
  for (const line of text.split(/(?<=\n)/)) {
    const content = line.endsWith("\n")
      ? line.slice(0, line.endsWith("\r\n") ? -2 : -1)
      : line;
    const directive = content.match(INCLUDE_DIRECTIVE_PATTERN);
    if (!directive) {
      invariant(
        !KNOWN_INCLUDE_DIRECTIVE_PATTERN.test(content),
        `Invalid fragment include in ${sourcePath}: includes must occupy their own line and use a kebab-case name`
      );
      output.push(line);
      continue;
    }

    const name = directive[1];
    invariant(fragments.has(name), `Unknown skill fragment ${name} referenced by ${sourcePath}`);
    output.push(fragments.get(name));
  }
  return output.join("");
}

function assertNoRetiredDirectives(text, sourcePath) {
  invariant(
    !RETIRED_TARGET_DIRECTIVE_PATTERN.test(text),
    `Retired target directive in ${sourcePath}: per-target blocks are no longer supported, remove the marker`
  );
}

async function loadSkillFragments(sourceRoot) {
  const fragmentsRoot = join(sourceRoot, "fragments");
  if (!(await pathExists(fragmentsRoot))) return new Map();
  const fragmentsStat = await lstat(fragmentsRoot);
  invariant(fragmentsStat.isDirectory(), `Skill fragments path must be a directory: ${fragmentsRoot}`);
  const fragments = new Map();
  const entries = await readdir(fragmentsRoot, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));

  for (const entry of entries) {
    const match = entry.name.match(FRAGMENT_FILE_PATTERN);
    invariant(
      entry.isFile() && match,
      `Skill fragments must be flat kebab-case Markdown files: ${join(fragmentsRoot, entry.name)}`
    );
    const path = join(fragmentsRoot, entry.name);
    const text = await readFile(path, "utf8");
    invariant(text.endsWith("\n"), `Skill fragment must end with a newline: ${path}`);
    invariant(
      !RETIRED_TARGET_DIRECTIVE_PATTERN.test(text) && !KNOWN_INCLUDE_DIRECTIVE_PATTERN.test(text),
      `Skill fragment must not contain target or include directives: ${path}`
    );
    fragments.set(match[1], text);
  }
  return fragments;
}

async function renderSkillTree(sourceRoot, destinationRoot, fragments) {
  await cp(sourceRoot, destinationRoot, { recursive: true });

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(path);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        const text = await readFile(path, "utf8");
        const sourcePath = join(sourceRoot, relative(destinationRoot, path));
        assertNoRetiredDirectives(text, sourcePath);
        const rendered = expandSkillFragments(text, fragments, sourcePath);
        if (rendered !== text) await writeFile(path, rendered, "utf8");
      }
    }
  }

  await visit(destinationRoot);
}

// Derive fx names from the local skill directories, not arbitrary colon-separated
// text. Only known skill references in rendered Markdown are rewritten.
async function fxSkillNames(projectRoot, localNames) {
  const names = new Map();
  const used = new Set();
  for (const plugin of localNames) {
    const skills = join(projectRoot, "plugins", plugin, "skills");
    for (const entry of await readdir(skills, { withFileTypes: true })) {
      if (!entry.isDirectory() || !(await pathExists(join(skills, entry.name, "SKILL.md")))) continue;
      const name = `${plugin}-${entry.name}`;
      invariant(NAME_PATTERN.test(entry.name), `Invalid skill directory: ${plugin}/${entry.name}`);
      invariant(!used.has(name), `Duplicate fx skill name: ${name}`);
      used.add(name);
      names.set(`${plugin}:${entry.name}`, name);
    }
  }
  return names;
}

async function writeFxSkills(source, destination, plugin, names) {
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const name = names.get(`${plugin}:${entry.name}`);
    const target = join(destination, name ?? entry.name);
    await cp(join(source, entry.name), target, { recursive: true, force: false, errorOnExist: true });
    if (!name) continue;
    for (const file of await readdir(target, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !file.name.toLowerCase().endsWith(".md")) continue;
      const path = join(file.parentPath, file.name);
      const original = await readFile(path, "utf8");
      let text = original;
      if (path === join(target, "SKILL.md")) {
        const header = /^---\r?\n([\s\S]*?)^---[ \t]*\r?$/m.exec(text);
        const field = /^name:[ \t]*(["']?)([a-z0-9-]+)\1[ \t]*$/m;
        invariant(header?.index === 0 && field.exec(header[1])?.[2] === entry.name,
          `Skill frontmatter name must match ${plugin}/${entry.name}`);
        text = header[0].replace(field, `name: ${name}`) + text.slice(header[0].length);
      }
      text = text.replace(/(?<![\w:/-])(\/?)([a-z0-9-]+:[a-z0-9-]+)(?![\w-])/g,
        (match, slash, key) => names.has(key) ? (slash ? "$" : "") + names.get(key) : match);
      if (text !== original) await writeFile(path, text);
    }
  }
}

// fx 0.0.20 rejects unknown keys, oversized fields and non-printable descriptions.
function fxManifest({ name, version, description }) {
  invariant(name.length <= 64, `fx mod name exceeds 64 bytes: ${name}`);
  invariant(version.length <= 64, `${name}: fx mod version exceeds 64 bytes`);
  invariant(Buffer.byteLength(description) <= 512 && !/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(description),
    `${name}: fx mod description must be plain text of at most 512 bytes`);
  return { name, version, description };
}

// agy 1.5.32 silently drops unknown manifest fields, so license and keywords stay out.
function agyManifest({ name, version, description, author, homepage, repository }) {
  return { name, version, description, author, homepage, repository };
}

function pluginManifest(plugin) {
  return {
    name: plugin.name,
    version: plugin.version,
    description: plugin.description,
    author: plugin.author,
    homepage: plugin.homepage,
    repository: plugin.repository,
    license: plugin.license,
    keywords: plugin.keywords
  };
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--out") {
      options.outDir = argv[index + 1];
      invariant(options.outDir, "--out requires a path");
      index += 1;
    } else if (argument === "--source-revision") {
      options.sourceRevision = argv[index + 1];
      invariant(options.sourceRevision, "--source-revision requires a value");
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  return options;
}

export async function build({
  projectRoot = defaultProjectRoot,
  outDir = join(projectRoot, "dist"),
  sourceRevision = process.env.SOURCE_REVISION || "working-tree"
} = {}) {
  projectRoot = resolve(projectRoot);
  outDir = resolve(outDir);
  invariant(outDir !== projectRoot, "Output directory must not be the builder repository root");
  invariant(outDir !== dirname(projectRoot), "Output directory must not be the builder repository parent");
  invariant(!(await pathExists(join(outDir, ".git"))), `Refusing to replace Git repository: ${outDir}`);

  const catalog = await readJson(join(projectRoot, "catalog", "marketplace.json"));
  requireString(catalog.name, "catalog.name");
  invariant(NAME_PATTERN.test(catalog.name), "catalog.name must be kebab-case");
  requireString(catalog.description, "catalog.description");
  requireString(catalog.owner?.name, "catalog.owner.name");
  invariant(Array.isArray(catalog.plugins) && catalog.plugins.length > 0, "catalog.plugins must be non-empty");
  invariant(new Set(catalog.plugins).size === catalog.plugins.length, "catalog.plugins contains duplicate names");

  const removedPlugins = catalog.removed ?? [];
  invariant(Array.isArray(removedPlugins), "catalog.removed must be an array when present");
  invariant(new Set(removedPlugins).size === removedPlugins.length, "catalog.removed contains duplicate names");
  for (const name of removedPlugins) {
    invariant(typeof name === "string" && NAME_PATTERN.test(name), `Invalid catalog.removed plugin name: ${name}`);
    invariant(!catalog.plugins.includes(name), `catalog.removed conflicts with an active plugin: ${name}`);
  }

  const packageJson = await readJson(join(projectRoot, "package.json"));
  const docsRoot = join(projectRoot, "docs");
  const marketReadme = join(projectRoot, "MARKET_README.md");
  invariant(await pathExists(docsRoot), "Marketplace documentation directory docs/ is required");
  invariant(await pathExists(marketReadme), "MARKET_README.md is required");
  await assertPortableTree(docsRoot);
  const plugins = [];
  await mkdir(dirname(outDir), { recursive: true });
  const temporaryDirectory = await mkdtemp(join(dirname(outDir), ".plugins-build-"));
  const temporaryRoot = join(temporaryDirectory, "root");
  const externalRoots = new Map();
  try {
    for (const name of catalog.plugins) {
      invariant(typeof name === "string" && NAME_PATTERN.test(name), `Invalid catalog plugin name: ${name}`);
      const plugin = await readJson(join(projectRoot, "catalog", "plugins", `${name}.json`));
      if (plugin.origin !== undefined) {
        invariant(plugin.name === name, "External descriptor name must match catalog name");
        validateExternalDescriptor(plugin);
        const externalRoot = join(temporaryDirectory, "sources", name);
        await fetchExternalPlugin(plugin, externalRoot);
        await assertPortableTree(externalRoot);
        const manifest = await validateExternalBundle(externalRoot, name);
        const resolved = { ...manifest, category: plugin.category };
        validatePluginDescriptor(resolved, name);
        externalRoots.set(name, externalRoot);
        plugins.push(resolved);
        continue;
      }
      validatePluginDescriptor(plugin, name);
      const sourceRoot = join(projectRoot, "plugins", name);
      await assertPortableTree(sourceRoot);
      invariant(await pathExists(join(sourceRoot, "skills")), `Plugin ${name} must contain skills/`);
      if (await pathExists(join(sourceRoot, "hooks"))) {
        await readJson(join(sourceRoot, "hooks", "hooks.json"));
        for (const host of ["fx", "agy"]) {
          const hostHooks = join(sourceRoot, "hooks", `${host}.json`);
          if (await pathExists(hostHooks)) await readJson(hostHooks);
        }
      }
      plugins.push(plugin);
    }

    await mkdir(temporaryRoot, { recursive: true });
    const entries = [];
    const namespacedMods = catalog.plugins.filter((name) => !externalRoots.has(name));
    const skillNames = await fxSkillNames(projectRoot, namespacedMods);

    for (const plugin of plugins) {
      const sourceRoot = join(projectRoot, "plugins", plugin.name);
      const bundleRoot = join(temporaryRoot, "plugins", plugin.name);
      if (externalRoots.has(plugin.name)) {
        await cp(externalRoots.get(plugin.name), bundleRoot, { recursive: true });
        // Never add files to a pinned upstream bundle. Keep its full runtime layout
        // (including sibling scripts and licenses) in a separate fx install root.
        if (await pathExists(join(bundleRoot, "skills"))) {
          invariant(!(await pathExists(join(bundleRoot, "mod.json"))),
            `${plugin.name}: refusing to overwrite an upstream mod.json`);
          const fxRoot = join(temporaryRoot, "fx", plugin.name);
          await cp(bundleRoot, fxRoot, { recursive: true });
          await writeJson(join(fxRoot, "mod.json"), fxManifest(plugin));
          invariant(!(await pathExists(join(bundleRoot, AGY_MANIFEST))),
            `${plugin.name}: refusing to overwrite an upstream ${AGY_MANIFEST}`);
          const agyRoot = join(temporaryRoot, "agy", plugin.name);
          await cp(bundleRoot, agyRoot, { recursive: true });
          await writeJson(join(agyRoot, AGY_MANIFEST), agyManifest(plugin));
        }
      } else {
        const skillFragments = await loadSkillFragments(sourceRoot);
        const fxRoot = join(temporaryRoot, "fx", plugin.name);
        const agyRoot = join(temporaryRoot, "agy", plugin.name);
        await renderSkillTree(join(sourceRoot, "skills"), join(bundleRoot, "skills"), skillFragments);
        await writeFxSkills(join(bundleRoot, "skills"), join(fxRoot, "skills"), plugin.name, skillNames);
        // agy namespaces plugin skills itself, so it gets the Claude Code skills unchanged.
        await cp(join(bundleRoot, "skills"), join(agyRoot, "skills"), { recursive: true });
        const sourceHooks = join(sourceRoot, "hooks");
        const agyFilter = (source) => !(dirname(source) === sourceHooks && FOREIGN_HOOK_FILES.has(basename(source)));
        for (const root of [bundleRoot, fxRoot, agyRoot]) {
          for (const component of ["hooks", "agents"]) {
            if (await pathExists(join(sourceRoot, component))) {
              await cp(join(sourceRoot, component), join(root, component), {
                recursive: true,
                ...(root === agyRoot ? { filter: agyFilter } : {})
              });
            }
          }
          await cp(join(projectRoot, "LICENSE"), join(root, "LICENSE"));
        }
        // agy loads plugin hooks only from hooks.json at the plugin root.
        if (await pathExists(join(sourceHooks, "agy.json"))) {
          await cp(join(sourceHooks, "agy.json"), join(agyRoot, "hooks.json"));
        }
        await writeJson(join(bundleRoot, ".claude-plugin", "plugin.json"), pluginManifest(plugin));
        await writeJson(join(fxRoot, "mod.json"), fxManifest(plugin));
        await writeJson(join(agyRoot, AGY_MANIFEST), agyManifest(plugin));
      }
      entries.push({
        name: plugin.name,
        source: `./plugins/${plugin.name}`,
        version: plugin.version,
        description: plugin.description,
        author: plugin.author,
        category: plugin.category,
        homepage: plugin.homepage
      });
    }

    await writeJson(join(temporaryRoot, ".claude-plugin", "marketplace.json"), {
      name: catalog.name,
      owner: catalog.owner,
      metadata: {
        description: catalog.description
      },
      plugins: entries
    });
    await cp(docsRoot, join(temporaryRoot, "docs"), { recursive: true });
    await cp(join(projectRoot, "LICENSE"), join(temporaryRoot, "LICENSE"));
    await cp(marketReadme, join(temporaryRoot, "README.md"));
    await cp(new URL("../install-fx.sh", import.meta.url), join(temporaryRoot, "install-fx.sh"));
    await cp(new URL("./install-fx.mjs", import.meta.url), join(temporaryRoot, "install-fx.mjs"));
    await cp(new URL("../install-agy.sh", import.meta.url), join(temporaryRoot, "install-agy.sh"));
    await cp(new URL("./install-agy.mjs", import.meta.url), join(temporaryRoot, "install-agy.mjs"));
    await writeJson(join(temporaryRoot, "BUILD_INFO.json"), {
      schemaVersion: 1,
      builderVersion: packageJson.version,
      namespacedMods,
      sourceRevision
    });
    await writeJson(join(temporaryRoot, ".removed-plugins.json"), removedPlugins);
    await writeJson(join(temporaryRoot, ".generated-by-plugins-builder"), {
      schemaVersion: 1,
      marketplace: catalog.name
    });

    await rm(outDir, { recursive: true, force: true });
    await rename(temporaryRoot, outDir);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }

  return { outDir, catalog, plugins };
}

if (resolve(process.argv[1] || "") === modulePath) {
  const options = parseArgs(process.argv.slice(2));
  const result = await build(options);
  process.stdout.write(`Built ${result.plugins.length} plugin(s) into ${result.outDir}\n`);
}
