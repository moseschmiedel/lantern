/** Astro integration: compiler JSON, version metadata, redirects, and link checks. */
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { base, config, escapeHtml, version } from './project.mjs';
import { compileDocumentation, redirectsJson } from './loader.mjs';
import { checkLinks } from './check-links.mjs';

/** Writes a redirect page for every front-matter alias. */
export function writeRedirects(publicDir, redirects) {
  for (const [route, target] of Object.entries(redirects)) {
    const path = resolve(publicDir, route, 'index.html');
    if (existsSync(path)) throw new Error(`Redirect ${route} would replace an existing page`);
    mkdirSync(dirname(path), { recursive: true });
    const destination = escapeHtml(new URL(target, base).href);
    writeFileSync(path, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page moved</title><link rel="canonical" href="${destination}"><meta http-equiv="refresh" content="0; url=${destination}"></head><body><a href="${destination}">Continue to the current page</a>.</body></html>\n`);
  }
  if (existsSync(resolve(publicDir, '404/index.html'))) copyFileSync(resolve(publicDir, '404/index.html'), resolve(publicDir, '404.html'));
}

export function mojoDocumentation() {
  return {
    name: 'mojo-documentation',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        compileDocumentation();
        updateConfig({ vite: { plugins: [{
          name: 'mojo-docs-project-metadata',
          resolveId(id) { if (id === 'virtual:mojo-docs/project') return '\0mojo-docs-project'; },
          load(id) { if (id === '\0mojo-docs-project') return `export const version = ${JSON.stringify(version)}; export const versionLabel = ${JSON.stringify(config.versionLabel || '')};`; },
        }] } });
      },
      'astro:build:done': ({ dir }) => {
        const publicDir = fileURLToPath(dir);
        writeRedirects(publicDir, existsSync(redirectsJson) ? JSON.parse(readFileSync(redirectsJson, 'utf8')) : {});
        const problems = checkLinks(publicDir, base);
        if (problems.length) throw new Error(`Site link check failed:\n${problems.join('\n')}`);
      },
    },
  };
}
