#!/usr/bin/env node
/**
 * Copies the documentation template into a Mojo project.
 *
 *   node init.mjs PROJECT --title T --repository URL --base-url URL --package src/pkg [--description D]
 *   node init.mjs PROJECT --update
 *
 * A new install copies every template file that does not exist yet. `--update`
 * replaces the generic site files and keeps docs.config.mjs, static assets,
 * authored pages, and the workflow.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const template = resolve(dirname(fileURLToPath(import.meta.url)), 'template');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: 'string' }, description: { type: 'string', default: '' },
    repository: { type: 'string' }, 'base-url': { type: 'string' }, package: { type: 'string' },
    update: { type: 'boolean', default: false }, force: { type: 'boolean', default: false },
  },
});
if (positionals.length !== 1) {
  console.error('usage: node init.mjs PROJECT (--update | --title T --repository URL --base-url URL --package PATH [--description D]) [--force]');
  process.exit(2);
}
const project = resolve(positionals[0]);
const files = readdirSync(template, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
  .map((entry) => relative(template, join(entry.parentPath, entry.name)));
// Files a project owns after the first install.
const owned = (path) => path === 'docs/site/docs.config.mjs' || path.startsWith('docs/site/static/') || path.startsWith('docs/src/') || path.startsWith('.github/');

if (values.update) {
  if (!existsSync(join(project, 'docs/site/docs.config.mjs'))) throw new Error(`${project} has no docs/site/docs.config.mjs; run a new install first`);
  for (const path of files.filter((path) => !owned(path))) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    cpSync(join(template, path), join(project, path));
    console.log(`updated ${path}`);
  }
} else {
  for (const key of ['title', 'repository', 'base-url', 'package']) if (!values[key]) throw new Error(`--${key} is required`);
  const baseUrl = values['base-url'].replace(/\/?$/, '/');
  const replacements = { TITLE: values.title, DESCRIPTION: values.description, REPOSITORY: values.repository.replace(/\/$/, ''), BASE_URL: baseUrl, PACKAGE: values.package.replace(/\/$/, '') };
  for (const path of files) {
    const target = join(project, path);
    if (existsSync(target) && !values.force) { console.log(`kept    ${path}`); continue; }
    mkdirSync(dirname(target), { recursive: true });
    const text = readFileSync(join(template, path));
    const isText = /\.(?:mjs|ts|astro|css|json|md|ya?ml|svg)$|\.gitignore$/.test(path);
    writeFileSync(target, isText ? text.toString('utf8').replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => replacements[key] ?? whole) : text);
    console.log(`created ${path}`);
  }
  console.log(`
Add a docs environment to pixi.toml:

  [feature.docs.dependencies]
  nodejs = ">=22.12,<27"

  [feature.docs.tasks]
  docs-build = "node docs/site/run.mjs build"
  docs-verify = "node docs/site/run.mjs verify"
  docs-serve = "node docs/site/run.mjs serve"

  [environments]
  docs = ["docs"]

Then run \`pixi run docs-serve\`. Enable GitHub Pages from the gh-pages branch.`);
}
