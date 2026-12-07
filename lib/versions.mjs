/** Release names, deployment prefixes, and the `versions.json` manifest. */

/** A release tag such as `v1.2.0`, `v1.2.0rc1`, or `v1.2.0-beta.2`. */
export const RELEASE = /^v(\d+)\.(\d+)\.(\d+)(?:-?(a|alpha|b|beta|rc)\.?(\d+))?$/;
const PHASE = { a: 0, alpha: 0, b: 1, beta: 1, rc: 2 };

/** Sortable key for a release name, or `null` when it is not one. */
export function releaseKey(name) {
  const match = RELEASE.exec(name);
  if (!match) return null;
  const [, major, minor, patch, phase, number] = match;
  // A final release sorts after every prerelease of the same version.
  return [+major, +minor, +patch, phase ? PHASE[phase] : 3, phase ? +number : 0];
}

const compare = (a, b) => {
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return a[index] - b[index];
  return 0;
};

/** Unique release names, newest first. */
export function releases(names) {
  return [...new Set(names)].filter(releaseKey).sort((a, b) => compare(releaseKey(b), releaseKey(a)));
}

/**
 * Classifies a deployment URL and locates the shared Pages root.
 *
 * `<root>dev/` is development, `<root>v<version>/` a release, and
 * `<root>pr-preview/pr-<n>/` a preview. Any other path is its own root.
 */
export function deployment(url) {
  const path = new URL(url).pathname;
  const release = path.match(/^(.*\/)(v[^/]+)\/$/);
  if (release && releaseKey(release[2])) return { kind: 'Release', root: release[1], label: release[2] };
  const preview = path.match(/^(.*\/)pr-preview\/pr-(\d+)\/$/);
  if (preview) return { kind: 'Preview', root: preview[1], label: `PR #${preview[2]}` };
  const development = path.match(/^(.*\/)dev\/$/);
  return { kind: 'Development', root: development ? development[1] : path, label: 'Development' };
}

/**
 * Describes every version readers can open.
 *
 * @param built Folder names on the Pages branch that hold a site build.
 * @param tags Repository tag names; releases without a build link to GitHub.
 * @param repository GitHub repository URL.
 */
export function buildManifest(built, tags, repository) {
  const sites = releases(built);
  const versions = [];
  if (built.includes('dev')) versions.push({ id: 'dev', label: 'Development', path: 'dev/' });
  sites.forEach((name, index) => versions.push({ id: name, label: name, path: `${name}/`, ...(index === 0 ? { latest: true } : {}) }));
  const source = repository.replace(/\/$/, '');
  for (const name of releases(tags.filter((tag) => !sites.includes(tag)))) versions.push({ id: name, label: name, url: `${source}/tree/${name}` });
  const fallback = sites[0] ?? (built.includes('dev') ? 'dev' : null);
  if (!fallback) throw new Error('The Pages branch has no release or development docs');
  return { default: `${fallback}/`, versions };
}

/** The Pages root page, which opens the default version and keeps the query and fragment. */
export function redirectPage(target, title) {
  const text = (value) => String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${text(title)}</title>`
    + `<link rel="canonical" href="${text(target)}"><meta http-equiv="refresh" content="0; url=${text(target)}">`
    + `<script>location.replace(${JSON.stringify(target)} + location.search + location.hash);</script>`
    + `</head><body><a href="${text(target)}">Open the ${text(title)} documentation</a>.</body></html>\n`;
}
