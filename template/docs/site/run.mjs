/**
 * Documentation commands: `build`, `verify`, `render`, and `serve`.
 *
 * - build: project checks, then a strict Astro build into `public/`.
 * - verify: build, pipeline tests, and a byte-identical rebuild.
 * - render: Astro build without project checks.
 * - serve: Astro's development server with live reload.
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const site = fileURLToPath(new URL('.', import.meta.url));
const astro = resolve(site, 'node_modules/astro/bin/astro.mjs');

export function run(command, args, options = {}) {
  return new Promise((accept, reject) => {
    const child = spawn(command, args, { cwd: options.cwd || site, env: options.env || process.env, stdio: ['inherit', 'pipe', 'pipe'] });
    let warned = false;
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => {
      process.stdout.write(data);
      if (options.strict && /\[WARN\]/i.test(data.toString())) warned = true;
    });
    child.on('error', reject);
    child.on('close', (code) => code || warned ? reject(new Error(`${command} ${args.join(' ')} failed (exit ${code}${warned ? ', warnings' : ''})`)) : accept());
  });
}

function hashes() {
  const result = {};
  for (const directory of ['public', '.generated']) {
    for (const file of readdirSync(resolve(site, directory), { withFileTypes: true, recursive: true })) {
      if (!file.isFile()) continue;
      const path = resolve(file.parentPath, file.name);
      result[relative(site, path)] = createHash('sha256').update(readFileSync(path)).digest('hex');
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

export async function main(command = 'build') {
  if (!['build', 'verify', 'render', 'serve'].includes(command)) throw new Error(`Unknown docs command: ${command}`);
  await run('npm', [existsSync(resolve(site, 'package-lock.json')) ? 'ci' : 'install', '--no-audit', '--no-fund']);
  const { config, root } = await import('./src/pipeline/project.mjs');
  if (command === 'serve') return run(process.execPath, [astro, 'dev', '--host', '127.0.0.1']);
  const build = async (renderOnly) => {
    rmSync(resolve(site, 'public'), { recursive: true, force: true });
    await run(process.execPath, [astro, 'build'], { strict: true, env: { ...process.env, DOCS_RENDER_ONLY: renderOnly ? '1' : '0' } });
  };
  if (command !== 'render') await projectChecks(config.checks.beforeBuild, root);
  await build(command === 'render');
  if (command !== 'render') await projectChecks(config.checks.afterBuild, root);
  if (command === 'verify') {
    await run(process.execPath, ['--test', 'test/']);
    const before = hashes();
    await build(true);
    if (before !== hashes()) throw new Error('Documentation generation is not reproducible');
    console.log('Verified byte-identical rebuild');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv[2]).catch((error) => { console.error(error.message); process.exit(1); });
}
