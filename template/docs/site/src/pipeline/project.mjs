/** Project paths, configuration defaults, and small file helpers. */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import userConfig from '../../docs.config.mjs';

export const site = fileURLToPath(new URL('../../', import.meta.url));
export const root = resolve(site, userConfig.root || '../..');
export const generated = resolve(site, '.generated');
export const read = (path) => readFileSync(resolve(root, path), 'utf8');
export const json = (path) => JSON.parse(read(path));

const defaults = {
  description: '',
  content: 'docs/src',
  examples: 'examples',
  mojo: ['pixi', 'run', 'mojo'],
  requireDoctestLabels: false,
  checks: { beforeBuild: [], afterBuild: [] },
};
const apiDefaults = { route: 'api', label: 'API', requireDocs: true, strictLinks: true, failOnWarnings: true, reexports: true };

/** The resolved `docs.config.mjs`. */
export const config = {
  ...defaults,
  ...userConfig,
  checks: { ...defaults.checks, ...userConfig.checks },
  api: userConfig.api ? { ...apiDefaults, ...userConfig.api } : null,
};
if (!config.title || !config.repository || !config.baseUrl) throw new Error('docs.config.mjs requires title, repository, and baseUrl');
if (config.api) {
  config.api.package = config.api.package.replace(/\/$/, '');
  config.api.name ||= config.api.package.split('/').at(-1);
}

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
