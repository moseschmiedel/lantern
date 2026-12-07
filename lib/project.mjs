/** Project paths, configuration defaults, and small file helpers. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';
import * as sidebar from './sidebar.mjs';

/** The installed Lantern package. */
export const packageDir = fileURLToPath(new URL('../', import.meta.url));
/** The project's `lantern.config.mjs`; the CLI sets `LANTERN_CONFIG`. */
export const configFile = resolve(process.env.LANTERN_CONFIG || 'lantern.config.mjs');
if (!existsSync(configFile)) throw new Error(`No Lantern config at ${configFile}; run \`lantern-docs init\` or pass --config`);
const exported = (await import(/* @vite-ignore */ pathToFileURL(configFile).href)).default;
// A config may be a function so it can use the sidebar helpers without importing Lantern.
const userConfig = typeof exported === 'function' ? exported(sidebar) : exported;

export const root = resolve(dirname(configFile), userConfig.root || '.');
/** Lantern's working files: Astro state, `mojo doc` output, and caches. */
export const cache = resolve(root, userConfig.cacheDir || '.lantern');
export const generated = resolve(cache, 'generated');
export const read = (path) => readFileSync(resolve(root, path), 'utf8');
export const json = (path) => JSON.parse(read(path));

const defaults = {
  description: '',
  content: 'docs/src',
  static: 'docs/static',
  outDir: '.lantern/site',
  examples: 'examples',
  mojo: ['pixi', 'run', 'mojo'],
  requireDoctestLabels: false,
  checks: { beforeBuild: [], afterBuild: [] },
};
const apiDefaults = { route: 'api', label: 'API', requireDocs: true, strictLinks: true, failOnWarnings: true, reexports: true };

/** The resolved project configuration. */
export const config = {
  ...defaults,
  ...userConfig,
  checks: { ...defaults.checks, ...userConfig.checks },
  api: userConfig.api ? { ...apiDefaults, ...userConfig.api } : null,
};
if (!config.title || !config.repository || !config.baseUrl) throw new Error(`${configFile} requires title, repository, and baseUrl`);
if (config.api) {
  config.api.package = config.api.package.replace(/\/$/, '');
  config.api.name ||= config.api.package.split('/').at(-1);
}

/** Where `build` leaves the site. */
export const outDir = resolve(root, config.outDir);
/** Where Astro renders it: inside the cache, so prerender chunks resolve Lantern's modules. */
export const rendered = resolve(cache, 'site');

/** Deployment URL; `DOCS_BASE_URL` overrides it for previews and releases. */
export const base = process.env.DOCS_BASE_URL || config.baseUrl;
export const version = typeof config.version === 'function' ? config.version({ read, root }) : (config.version || '');
export const revision = (() => {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return 'HEAD'; }
})();
/** Link to a repository file pinned to the checked-out revision. */
export const repoUrl = (path, line) => `${config.repository.replace(/\/$/, '')}/blob/${revision}/${path}${line ? `#L${line}` : ''}`;

export function write(path, text) {
  const target = resolve(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}
export function files(directory, extension) {
  return readdirSync(resolve(root, directory), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => resolve(entry.parentPath, entry.name)).sort();
}
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[char]);
