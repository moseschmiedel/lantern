/** Checks that every internal link, image, and fragment in the built site resolves. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';

const decode = (value) => value.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

/** Returns a list of `page: problem` strings; empty when the site is consistent. */
export function checkLinks(publicDir, base) {
  const basePath = new URL(base).pathname, problems = [], ids = new Map();
  const pages = readdirSync(publicDir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.html'))
    .map((entry) => resolve(entry.parentPath, entry.name));
  const idsOf = (file) => {
    if (!ids.has(file)) ids.set(file, new Set([...readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((match) => decode(match[1]))));
    return ids.get(file);
  };
  for (const file of pages) {
    const html = readFileSync(file, 'utf8'), page = relative(publicDir, file);
    const pageUrl = new URL(basePath + page.replace(/index\.html$/, ''), 'https://site.invalid');
    const duplicates = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]).filter((id, index, all) => all.indexOf(id) !== index);
    if (duplicates.length) problems.push(`${page}: duplicate ids ${[...new Set(duplicates)].join(', ')}`);
    for (const match of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      const raw = decode(match[1]);
      if (/^(?:[a-z]+:)?\/\//i.test(raw) && !raw.startsWith(base)) continue;
      if (/^(?:mailto|data|javascript):/i.test(raw)) continue;
      const url = new URL(raw.startsWith(base) ? new URL(raw).pathname + new URL(raw).hash : raw, pageUrl);
      if (url.origin !== 'https://site.invalid' || !url.pathname.startsWith(basePath)) { problems.push(`${page}: link outside the site base ${raw}`); continue; }
      let target = resolve(publicDir, decodeURIComponent(url.pathname.slice(basePath.length)));
      if (url.pathname.endsWith('/')) target = resolve(target, 'index.html');
      if (!existsSync(target)) { problems.push(`${page}: broken link ${raw}`); continue; }
      const fragment = decodeURIComponent(url.hash.slice(1));
      if (fragment && target.endsWith('.html') && !idsOf(target).has(fragment)) problems.push(`${page}: missing anchor ${raw}`);
    }
  }
  return problems;
}
