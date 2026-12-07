/** Astro integration: compiler JSON, deployment metadata, redirects, and link checks. */
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { base, config, escapeHtml, packageDir } from './project.mjs';
import { deployment } from './versions.mjs';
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

/** Adds the files every GitHub Pages build needs when the project does not provide them. */
export function writeDefaults(publicDir) {
  writeFileSync(resolve(publicDir, '.nojekyll'), '');
  if (!config.favicon && !existsSync(resolve(publicDir, 'favicon.svg'))) copyFileSync(resolve(packageDir, 'src/favicon.svg'), resolve(publicDir, 'favicon.svg'));
}

export function lanternIntegration() {
  return {
    name: 'lantern',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        compileDocumentation();
        updateConfig({ vite: { plugins: [{
          name: 'lantern-project-metadata',
          resolveId(id) { if (id === 'virtual:lantern/project') return '\0lantern-project'; },
          load(id) { if (id === '\0lantern-project') return `export const site = ${JSON.stringify({ ...deployment(base), base: new URL(base).pathname })};`; },
        }] } });
      },
      'astro:build:done': ({ dir }) => {
        const publicDir = fileURLToPath(dir);
        writeDefaults(publicDir);
        writeRedirects(publicDir, existsSync(redirectsJson) ? JSON.parse(readFileSync(redirectsJson, 'utf8')) : {});
        const problems = checkLinks(publicDir, base);
        if (problems.length) throw new Error(`Site link check failed:\n${problems.join('\n')}`);
      },
    },
  };
}
