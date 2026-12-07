/**
 * Publishes release docs once and refreshes the version index on the Pages branch.
 *
 * With `build`, copies the rendered site to `<version>/` unless that folder
 * exists; releases are never overwritten. Every run rewrites `versions.json`
 * and the root `index.html`, which opens the newest release, or `dev/` before
 * the first release. Pushes retry on top of concurrent deployments.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildManifest, redirectPage, releaseKey } from './versions.mjs';

/**
 * @param options.build Rendered release site, if publishing a release.
 * @param options.version Release tag, such as `v1.2.0`; required with `build`.
 * @param options.remote Remote holding the Pages branch.
 * @param options.branch Pages branch name.
 */
export async function publishVersions({ build, version, remote = 'origin', branch = 'gh-pages' } = {}) {
  if (!build !== !version) throw new Error('--build and --version must be used together');
  if (version && !releaseKey(version)) throw new Error(`Unsupported release tag: ${version}`);
  const { config, root } = await import('./project.mjs');
  build &&= resolve(build);
  const git = (args, cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const bot = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];

  /** Adds the release once and rewrites the root files; returns whether the release was added. */
  function updatePages(pages, tags) {
    let added = false;
    if (build && !existsSync(join(pages, version))) {
      cpSync(build, join(pages, version), { recursive: true });
      added = true;
    }
    const built = readdirSync(pages, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(pages, entry.name, 'index.html'))).map((entry) => entry.name);
    const manifest = buildManifest(built, tags, config.repository);
    writeFileSync(join(pages, '.nojekyll'), '');
    writeFileSync(join(pages, 'versions.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    writeFileSync(join(pages, 'index.html'), redirectPage(manifest.default, config.title));
    return added;
  }

  const tags = git(['ls-remote', '--tags', '--refs', remote]).split('\n').filter(Boolean).map((line) => line.split('refs/tags/')[1]);
  const tracking = `refs/docs-versions/${branch}`;
  const fetch = () => git(['fetch', '--depth=1', remote, `+refs/heads/${branch}:${tracking}`]);
  const directory = mkdtempSync(join(tmpdir(), 'docs-versions-'));
  const pages = join(directory, 'pages');
  /** Commits and pushes the update, rebuilding it on the new branch head after a rejected push. */
  function publish() {
    for (let attempt = 0; attempt < 10; attempt++) {
      const added = updatePages(pages, tags);
      git(['add', '-A'], pages);
      if (!git(['status', '--porcelain'], pages).trim()) return 'Pages version index is current';
      const subject = added ? `Publish docs for ${version}` : 'Update docs version index';
      git([...bot, 'commit', '-m', subject], pages);
      const head = git(['rev-parse', 'HEAD'], pages).trim();
      if (spawnSync('git', ['push', remote, `${head}:refs/heads/${branch}`], { cwd: pages, stdio: 'inherit' }).status === 0) return subject;
      fetch();
      git(['reset', '--hard', tracking], pages);
      git(['clean', '-fdx'], pages);
    }
    throw new Error(`Could not update ${branch} after 10 attempts`);
  }

  fetch();
  git(['worktree', 'add', '--detach', pages, tracking]);
  try {
    console.log(publish());
  } finally {
    git(['worktree', 'remove', '--force', pages]);
    rmSync(directory, { recursive: true, force: true });
  }
}
