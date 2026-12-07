#!/usr/bin/env node
/** Lantern🏮: documentation sites for Mojo projects. */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));

const usage = `Lantern🏮 ${version}: documentation sites for Mojo projects

Usage: lantern-docs <command> [options]

Commands:
  init               Create lantern.config.mjs, starter pages, and the Pages workflow
  build              Run project checks and build the site
  verify             Build twice and require byte-identical output
  render             Build the site without project checks
  serve              Start the development server with live reload
  publish-versions   Publish a release build and refresh versions.json on gh-pages

Options:
  --config PATH      Project config (default: lantern.config.mjs)
  -h, --help         Show this help
  -v, --version      Show the Lantern version

init options:
  --title TEXT --repository URL --base-url URL --package PATH   (required)
  --description TEXT   --force (overwrite existing files)

publish-versions options:
  --build DIR --version TAG   Release site and its tag, such as v1.2.0
  --remote NAME (origin)      --branch NAME (gh-pages)`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    config: { type: 'string' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    title: { type: 'string' }, description: { type: 'string', default: '' }, repository: { type: 'string' },
    'base-url': { type: 'string' }, package: { type: 'string' }, force: { type: 'boolean', default: false },
    build: { type: 'string' }, release: { type: 'string' }, remote: { type: 'string' }, branch: { type: 'string' },
  },
  // `--version TAG` belongs to publish-versions; a bare `--version` prints Lantern's version.
  args: process.argv.slice(2).map((arg, index, all) => arg === '--version' && all[0] === 'publish-versions' && all[index + 1] && !all[index + 1].startsWith('-') ? '--release' : arg),
});
const command = positionals[0];

/** Copies `init/` into the project, filling `{{PLACEHOLDER}}`s and skipping existing files. */
function init() {
  for (const key of ['title', 'repository', 'base-url', 'package']) if (!values[key]) throw new Error(`lantern-docs init requires --${key}`);
  const project = resolve(positionals[1] || '.');
  const template = join(packageDir, 'init');
  const replacements = {
    TITLE: values.title, DESCRIPTION: values.description, REPOSITORY: values.repository.replace(/\/$/, ''),
    BASE_URL: values['base-url'].replace(/\/?$/, '/'), PACKAGE: values.package.replace(/\/$/, ''),
  };
  const files = readdirSync(template, { withFileTypes: true, recursive: true }).filter((entry) => entry.isFile() && entry.name !== '.DS_Store');
  for (const entry of files) {
    const path = relative(template, join(entry.parentPath, entry.name)), target = join(project, path);
    if (existsSync(target) && !values.force) { console.log(`kept    ${path}`); continue; }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(join(template, path), 'utf8').replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => replacements[key] ?? whole));
    console.log(`created ${path}`);
  }
  const gitignore = join(project, '.gitignore');
  if (!existsSync(gitignore) || !/^\/?\.lantern\/?$/m.test(readFileSync(gitignore, 'utf8'))) {
    appendFileSync(gitignore, `${existsSync(gitignore) && !readFileSync(gitignore, 'utf8').endsWith('\n') ? '\n' : ''}.lantern/\n`);
    console.log('added   .lantern/ to .gitignore');
  }
  console.log(`
Add the tree-d channel and a docs environment to pixi.toml:

  [workspace]
  channels = [..., "https://prefix.dev/tree-d"]

  [feature.docs.dependencies]
  lantern-docs = ">=${version.split('.').slice(0, 2).join('.')}"

  [feature.docs.tasks]
  docs-build = "lantern-docs build"
  docs-verify = "lantern-docs verify"
  docs-serve = "lantern-docs serve"

  [environments]
  docs = ["docs"]

Then run \`pixi run docs-serve\`. Enable GitHub Pages from the gh-pages branch.`);
}

try {
  if (values.version && !command) console.log(version);
  else if (values.help || !command) console.log(usage);
  else if (command === 'init') init();
  else {
    if (values.config) process.env.LANTERN_CONFIG = resolve(values.config);
    if (command === 'publish-versions') {
      const { publishVersions } = await import('../lib/publish-versions.mjs');
      await publishVersions({ build: values.build, version: values.release, remote: values.remote, branch: values.branch });
    } else if (['build', 'verify', 'render', 'serve'].includes(command)) {
      const { main } = await import('../lib/commands.mjs');
      await main(command);
    } else {
      console.error(`Unknown command: ${command}\n\n${usage}`);
      process.exit(2);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
