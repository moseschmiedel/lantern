/** Astro content loader: compiles API JSON and loads every page into the store. */
import { pathToFileURL } from 'node:url';
import { resolve, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { config, root, packageDir, generated } from './project.mjs';
import { Documentation } from './content.mjs';

export const apiJson = resolve(generated, 'api.json');
export const redirectsJson = resolve(generated, 'redirects.json');

/** Runs `mojo doc` on the configured package; returns null without an API section. */
export function compileDocumentation() {
  if (!config.api) return null;
  mkdirSync(generated, { recursive: true });
  const output = resolve(generated, 'api.next.json');
  const [command, ...args] = config.mojo;
  const result = spawnSync(command, [...args, 'doc', '-o', output, config.api.package], { cwd: root, encoding: 'utf8' });
  const diagnostic = (result.stdout || '') + (result.stderr || '');
  if (result.error || result.status) throw new Error(`mojo doc failed:\n${diagnostic || result.error}`);
  if (config.api.failOnWarnings && /warning:/i.test(diagnostic)) throw new Error(`mojo doc reported warnings (set api.failOnWarnings: false to allow):\n${diagnostic}`);
  if (diagnostic.trim()) process.stderr.write(diagnostic);
  JSON.parse(readFileSync(output, 'utf8'));
  renameSync(output, apiJson);
  return apiJson;
}

const declarations = () => config.api && existsSync(apiJson) ? JSON.parse(readFileSync(apiJson, 'utf8')).decl : null;

export function docsLoader() {
  return {
    name: 'lantern-pages',
    async load(context) {
      async function refresh(recompile = false) {
        if (recompile) compileDocumentation();
        const docs = new Documentation(declarations()), pages = docs.load(), next = new Set();
        mkdirSync(generated, { recursive: true });
        writeFileSync(redirectsJson, JSON.stringify(docs.redirects, null, 2) + '\n');
        for (const page of pages) {
          next.add(page.id);
          const digest = context.generateDigest({ body: page.body, data: page.data });
          if (context.store.get(page.id)?.digest === digest) continue;
          // A virtual path keeps Starlight's file-based navigation consistent
          // without writing Markdown to disk.
          const filePath = resolve(packageDir, `src/content/docs/${page.id}.md`);
          const data = await context.parseData({ id: page.id, data: page.data, filePath });
          const rendered = await context.renderMarkdown(page.body, { fileURL: pathToFileURL(filePath) });
          context.store.set({ id: page.id, body: page.body, data, digest, rendered, filePath: relative(context.config.root.pathname, filePath) });
        }
        for (const id of context.store.keys()) if (!next.has(id)) context.store.delete(id);
        context.logger.info(`Loaded ${pages.length} pages`);
      }
      await refresh();
      if (!context.watcher) return;
      const directories = [config.content, config.examples, config.api?.package].filter(Boolean).map((path) => resolve(root, path));
      const source = config.api && resolve(root, config.api.package);
      context.watcher.add(directories);
      let pending = Promise.resolve(), timer, needsCompiler = false;
      const onChange = (path) => {
        if (!directories.some((directory) => path.startsWith(directory + '/'))) return;
        needsCompiler ||= Boolean(source && path.startsWith(source + '/') && path.endsWith('.mojo'));
        clearTimeout(timer);
        timer = setTimeout(() => {
          const recompile = needsCompiler;
          needsCompiler = false;
          pending = pending.then(() => refresh(recompile)).catch((error) => context.logger.error(error.stack || error.message));
        }, 100);
      };
      for (const event of ['add', 'change', 'unlink']) context.watcher.on(event, onChange);
    },
  };
}
