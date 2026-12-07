/**
 * Site commands: `build`, `verify`, `render`, and `serve`.
 *
 * - build: project checks, then a strict Astro build into `outDir`.
 * - verify: build, then a rebuild that must be byte-identical.
 * - render: the Astro build without project checks.
 * - serve: Astro's development server with live reload.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const lib = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const astro = resolve(dirname(require.resolve('astro/package.json')), 'bin/astro.mjs');
// The node_modules directory that holds Lantern's dependencies, wherever npm or conda put them.
const starlight = fileURLToPath(import.meta.resolve('@astrojs/starlight'));
const modules = starlight.slice(0, starlight.lastIndexOf('node_modules') + 'node_modules'.length);

/** Points `link` at `target`, replacing whatever was there. */
function symlink(target, link) {
  let current = null;
  try { current = lstatSync(link).isSymbolicLink() ? readlinkSync(link) : 'not a link'; } catch {}
  if (current === target) return;
  if (current) rmSync(link, { recursive: true, force: true });
  symlinkSync(target, link, 'junction');
}

export function run(command, args, options = {}) {
  return new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: options.env || process.env, stdio: ['inherit', 'pipe', 'pipe'] });
    let warned = false;
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => {
      process.stdout.write(data);
      if (options.strict && /\[WARN\]/i.test(data.toString())) warned = true;
    });
    // Stopping Lantern stops the build or server it started.
    const forward = (signal) => child.kill(signal);
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, forward);
    child.on('error', reject);
    child.on('close', (code, signal) => {
      for (const name of ['SIGINT', 'SIGTERM']) process.off(name, forward);
      if (signal) process.exit(1);
    });
    child.on('close', (code) => code || warned ? reject(new Error(`${command} ${args.join(' ')} failed (exit ${code}${warned ? ', warnings' : ''})`)) : accept());
  });
}

function hashes(directories) {
  const result = {};
  for (const directory of directories.filter(existsSync)) {
    for (const file of readdirSync(directory, { withFileTypes: true, recursive: true })) {
      if (!file.isFile()) continue;
      const path = resolve(file.parentPath, file.name);
      result[path] = createHash('sha256').update(readFileSync(path)).digest('hex');
    }
  }
  return JSON.stringify(Object.fromEntries(Object.entries(result).sort()));
}

async function projectChecks(commands, root) {
  for (const command of commands) {
    const [program, ...args] = Array.isArray(command) ? command : ['sh', '-c', command];
    await run(program, args, { cwd: root });
  }
}

export async function main(command) {
  const { cache, config, configFile, generated, outDir, rendered, root } = await import('./project.mjs');
  // Astro runs from the project root and must load the same config.
  process.env.LANTERN_CONFIG = configFile;
  mkdirSync(cache, { recursive: true });
  // Astro compiles only files inside its root, so Lantern and its dependencies
  // appear under the cache through links that module resolution preserves.
  symlink(modules, resolve(cache, 'node_modules'));
  symlink(fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), resolve(cache, 'lantern'));
  // Astro bundles the integrations a root package.json depends on, instead of externalizing them.
  const { dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  writeFileSync(resolve(cache, 'package.json'), `${JSON.stringify({ private: true, type: 'module', dependencies }, null, 2)}\n`);
  // Astro joins --config onto --root.
  const astroArgs = (name) => ['--preserve-symlinks', resolve(cache, 'node_modules', relative(modules, astro)), name, '--root', cache, '--config', relative(cache, resolve(lib, 'site.mjs'))];
  // --ignore-lock keeps the server in the foreground when Astro detects a coding agent.
  if (command === 'serve') return run(process.execPath, [...astroArgs('dev'), '--host', '127.0.0.1', '--ignore-lock'], { cwd: cache });
  const build = async () => {
    rmSync(rendered, { recursive: true, force: true });
    // Astro writes build chunks next to the output only when it is inside the working directory.
    await run(process.execPath, astroArgs('build'), { cwd: cache, strict: true });
    if (outDir !== rendered) {
      rmSync(outDir, { recursive: true, force: true });
      cpSync(rendered, outDir, { recursive: true });
    }
  };
  if (command !== 'render') await projectChecks(config.checks.beforeBuild, root);
  await build();
  if (command !== 'render') await projectChecks(config.checks.afterBuild, root);
  if (command === 'verify') {
    const before = hashes([outDir, generated]);
    await build();
    if (before !== hashes([outDir, generated])) throw new Error('Documentation generation is not reproducible');
    console.log('Verified byte-identical rebuild');
  }
  console.log(`Site written to ${relative(process.cwd(), outDir) || '.'}`);
}
