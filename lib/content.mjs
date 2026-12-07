/** Turns authored pages and compiler JSON into Starlight page entries. */
import { existsSync, realpathSync } from 'node:fs';
import { resolve, relative, extname } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { parse as parseYaml } from 'yaml';
import { config, root, base, read, files, escapeHtml, repoUrl, version, revision } from './project.mjs';
import { buildReference, packageTree, routeFor, groups } from './api.mjs';
import { formatDeclaration } from './declaration-layout.mjs';

/** A fence longer than any backtick run inside `code`. */
const fence = (code, lang = 'mojo') => {
  const marker = '`'.repeat(Math.max(3, ...(code.match(/^`+/gm) || []).map((run) => run.length + 1)));
  return '\n' + marker + lang + '-render\n' + code.trim() + '\n' + marker + '\n';
};
const declaration = (code) => '\n<div class="api-declaration">\n' + fence(code) + '\n</div>\n';
const codeText = (text) => escapeHtml(text).replace(/[\\`*_\[\]()]/g, (char) => `&#${char.charCodeAt(0)};`);

/** Reads page metadata and preserves the Markdown after the closing fence. */
export function parsePage(text, path) {
  const frontMatter = /^\uFEFF?(---|\+\+\+)[ \t]*\r?\n([\s\S]*?)(?<=\n)\1[ \t]*(?:\r?\n|$)/.exec(text);
  if (!frontMatter) throw new Error(`${path} must start with YAML front matter enclosed by --- lines`);
  const [header, fence, source] = frontMatter;
  let data;
  try {
    data = fence === '---' ? parseYaml(source) : parseToml(source);
  } catch (error) {
    throw new Error(`Invalid front matter in ${path}: ${error.message}`, { cause: error });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`Front matter in ${path} must contain a mapping`);
  }
  return { data, body: text.slice(header.length) };
}

/** Applies `transform` to Markdown outside fenced blocks, code spans, and `<code>`. */
export function transformProse(text, transform) {
  return text.split(/(^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\2[^\n]*$|`[^`\n]+`|<code\b[^>]*>[\s\S]*?<\/code>)/m)
    .map((part, index) => index % 3 === 2 ? '' : index % 3 === 1 ? part : transform(part)).join('');
}

/** Named `# region NAME` … `# endregion NAME` excerpts of a source file. */
export function regions(source) {
  const result = {}, active = [], lines = source.split(/\r?\n/);
  lines.forEach((line, index) => {
    const marker = line.match(/^\s*# (end)?region ([\w-]+)\s*$/);
    if (!marker) return;
    const [, end, name] = marker;
    if (end) {
      if (active.at(-1)?.name !== name) throw new Error(`Unbalanced example region: ${name}`);
      const start = active.pop().start, excerpt = lines.slice(start, index).filter((line) => !/^\s*# (?:end)?region [\w-]+\s*$/.test(line));
      const indent = Math.min(...excerpt.filter((line) => line.trim()).map((line) => line.match(/^\s*/)[0].length));
      result[name] = excerpt.map((line) => line.slice(indent)).join('\n').trim();
      if (!result[name]) throw new Error(`Empty example region: ${name}`);
    } else {
      if (Object.hasOwn(result, name) || active.some((entry) => entry.name === name)) throw new Error(`Duplicate example region: ${name}`);
      active.push({ name, start: index + 1 });
    }
  });
  if (active.length) throw new Error(`Unclosed example region: ${active.at(-1).name}`);
  return result;
}

/**
 * Rewrites top-level Mojo fences: drops doctest attributes and `hide=true`
 * blocks. Fences nested in a longer fence are left as written.
 */
export function extractMojo(text, owner) {
  const lines = text.split('\n'), output = [];
  for (let index = 0; index < lines.length; index++) {
    const open = lines[index].match(/^(`{3,}|~{3,})(.*)$/);
    if (!open) { output.push(lines[index]); continue; }
    const marker = open[1], info = open[2].trim();
    let end = index + 1;
    while (end < lines.length && !(lines[end].startsWith(marker[0].repeat(marker.length)) && !lines[end].slice(marker.length).trim() && lines[end].match(/^(`+|~+)/)[0].length >= marker.length)) end++;
    const body = lines.slice(index + 1, end);
    const mojo = /^mojo(?=$|[\s{])/.test(info);
    if (mojo) {
      if (config.requireDoctestLabels && !/doctest="[\w-]+"/.test(info)) throw new Error(`Mojo listing without a doctest label in ${owner}`);
      if (!/\bhide=true\b/.test(info)) output.push(marker + 'mojo', ...body, marker);
    } else output.push(...lines.slice(index, end + 1));
    index = end;
  }
  return output.join('\n');
}

const words = (text) => (text.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || []).map((word) => word.replace(/(["'])(.*?)\1/g, '$2'));

export class Documentation {
  constructor(decl = null) {
    this.decl = decl;
    this.pages = new Map();
    this.redirects = {};
    if (!decl) return;
    this.api = buildReference(decl);
    this.tree = packageTree(decl);
    this.types = new Map(); this.compilerTypes = new Map(); this.expandedAliases = new Map();
    for (const [name, symbol] of Object.entries(this.api.symbols)) if (['struct', 'trait', 'alias'].includes(symbol.kind)) this.types.set(name, symbol.target);
    for (const module of this.tree.modules) for (const group of ['structs', 'traits', 'aliases']) for (const item of module.node[group] || []) {
      const qualified = [...module.path, item.name].join('.');
      this.compilerTypes.set('/' + [decl.name, ...module.path, item.name].join('/').toLowerCase(), this.api.symbols[qualified].target);
      // The compiler expands some public aliases; index the expansion so it links back.
      if (group === 'aliases' && /^[A-Z]/.test(item.name) && /^\w+(?:\.\w+)*\[[\s\S]+\]$/.test(item.value || '')) {
        const key = item.value.replace(/\s/g, '');
        this.expandedAliases.set(key, this.expandedAliases.has(key) ? null : this.api.symbols[qualified].target);
      }
    }
  }
  /** Candidate symbol keys for `name` seen inside `context` (a dotted path). */
  candidates(name, context) {
    const parts = context ? context.split('.') : [];
    const result = [];
    for (let end = parts.length; end >= 0; end--) result.push([...parts.slice(0, end), name].join('.'));
    return result;
  }
  typeAnnotation(value, context) {
    const expression = value.type, compilerPath = (value.path || '').replace(/\/$/, '').toLowerCase();
    const compilerTarget = this.compilerTypes.get(compilerPath), compilerName = compilerPath.split('/').at(-1).replace(/^#/, '');
    const link = (text, target) => `<a href="${escapeHtml(base + target)}">${codeText(text)}</a>`;
    let output = '', end = 0;
    const pattern = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/g;
    for (const match of expression.matchAll(pattern)) {
      if (match.index < end) continue;
      const name = match[0];
      output += codeText(expression.slice(end, match.index));
      let expansionEnd = match.index + name.length;
      if (!/^["']/.test(name) && expression[expansionEnd] === '[') {
        let depth = 0;
        for (let index = expansionEnd; index < expression.length; index++) {
          if (expression[index] === '[') depth++;
          if (expression[index] === ']' && --depth === 0) { expansionEnd = index + 1; break; }
        }
        const target = this.expandedAliases.get(expression.slice(match.index, expansionEnd).replace(/\s/g, ''));
        if (target) { output += link(expression.slice(match.index, expansionEnd), target); end = expansionEnd; continue; }
      }
      const lookup = /^Self(?:\.|$)/.test(name) ? context + name.slice(4) : name;
      let target = this.candidates(lookup.replace(new RegExp(`^${this.decl.name}\\.`), ''), context).map((key) => this.types.get(key)).find(Boolean);
      if (compilerTarget && name.split('.').at(-1).toLowerCase() === compilerName) target = compilerTarget;
      output += !/^["']/.test(name) && target ? link(name, target) : codeText(name);
      end = match.index + name.length;
    }
    return '<code class="api-type">' + output + codeText(expression.slice(end)) + '</code>';
  }
  /** Resolves a symbol name to its route, or throws (returns null when not strict). */
  link(symbol, context = '', strict = true) {
    symbol = symbol.replace(new RegExp(`^${this.decl?.name}\\.`), '');
    if (this.api && symbol.startsWith('.')) {
      const dots = symbol.match(/^\.+/)[0].length, parts = context.split('.');
      symbol = [...parts.slice(0, Math.max(0, parts.length - dots + 1)), symbol.slice(dots)].filter(Boolean).join('.');
    }
    const found = this.api && this.candidates(symbol, context).find((key) => this.api.symbols[key]);
    if (found) return this.api.symbols[found].target;
    if (strict) throw new Error(`Unknown API symbol ${symbol}${context ? ` in ${context}` : ''}`);
    return null;
  }
  /** Links `[Symbol]` and `[Symbol label]` references in docstring prose. */
  prose(text, context = '') {
    return text.replace(/(?<![!`\w\]])\[([.\w]+)(?:[ \t]+([^\]\n]+))?\](?![(`\[:])/g, (whole, symbol, label) => {
      const target = this.link(symbol, context, config.api.strictLinks);
      return target ? `[${label || symbol.replace(/^\.+/, '')}](${base}${target})` : whole;
    });
  }
  shortcodes(text, owner) {
    return text.replace(/{{<\s*(.*?)\s*>}}/g, (whole, content) => {
      if (content.startsWith('/*')) return whole.replace('/*', '').replace('*/', '');
      const [kind, ...args] = words(content);
      if (kind === 'api') return `[\`${args[1] || args[0].split('.').at(-1)}\`](${base}${this.link(args[0])})`;
      if (kind === 'repo') return `[${args[1] || args[0]}](${repoUrl(args[0])})`;
      if (kind === 'version') return version;
      if (kind === 'revision') return revision.slice(0, 12);
      if (kind !== 'example') throw new Error(`Unknown shortcode in ${owner}: ${kind}`);
      const attrs = Object.fromEntries(args.map((arg) => { const at = arg.indexOf('='); return [arg.slice(0, at), arg.slice(at + 1)]; }));
      const directory = resolve(root, config.examples), path = resolve(directory, attrs.file);
      if (!existsSync(path) || !realpathSync(path).startsWith(realpathSync(directory) + '/')) throw new Error(`Missing example in ${owner}: ${attrs.file}`);
      const source = read(path), lang = attrs.lang || extname(path).slice(1);
      if (attrs.region) {
        const excerpt = regions(source)[attrs.region];
        if (excerpt === undefined) throw new Error(`Missing example region in ${owner}: ${attrs.file}:${attrs.region}`);
        return fence(excerpt, lang);
      }
      const code = fence(source.replace(/^\s*# (?:end)?region .*\n/gm, ''), lang);
      if (attrs.full === 'inline') return code;
      const link = `[Source: \`${attrs.file}\`](${repoUrl(relative(root, path))})`;
      return '<details><summary>Complete program</summary>\n\n' + link + '\n' + code + '\n</details>\n';
    });
  }
  page(route, title, body, { weight = 0, hidden = false, source, label, description } = {}) {
    body = transformProse(body, (prose) => prose.replace(/\]\(([^\s)]+)\)/g, (whole, href) => {
      if (/^(?:[a-z]+:|#)/.test(href)) return whole;
      const url = new URL(href.replace(/^\//, ''), href.startsWith('/') ? base : base + (route ? route + '/' : ''));
      url.pathname = url.pathname.replace(/\.md$/, '').replace(/\/_index$/, '/');
      if (!extname(url.pathname) && !url.pathname.endsWith('/')) url.pathname += '/';
      return `](${url.href})`;
    }));
    body = transformProse(body, (prose) => prose.replace(/!\[[^\]]*\]\([^\s)]+\.svg\)/g, (image) => '\n<div class="diagram">\n\n' + image + '\n\n</div>\n')).replace(/^(`{3,})(\w+)-render$/gm, '$1$2');
    const id = route || 'index';
    if (this.pages.has(id)) throw new Error(`Two pages share the route ${id}/`);
    this.pages.set(id, { id, body, data: { title, slug: route, ...(description ? { description } : {}), sidebar: { order: weight, hidden, ...(label ? { label, attrs: { 'data-group-overview': '' } } : {}) }, ...(source ? { source } : {}) } });
  }
  authored() {
    const directory = resolve(root, config.content);
    if (!existsSync(directory)) return;
    for (const path of files(config.content, '.md')) {
      const owner = relative(directory, path).replace(/\.md$/, '');
      const { data, body: markdown } = parsePage(read(path), relative(root, path));
      if (data.draft) continue;
      if (typeof data.title !== 'string' || !data.title.trim()) throw new Error(`${relative(root, path)} requires a non-empty title`);
      const route = owner.replace(/(?:^|\/)_?index$/, '').replace(/\/$/, '');
      const body = this.shortcodes(extractMojo(markdown, owner), owner);
      for (const alias of data.aliases || []) this.redirects[alias.replace(/^\/|\/$/g, '') + '/'] = route + '/';
      this.page(route, data.title, body, { weight: data.weight || 0, hidden: data.sidebar?.hidden || false, description: data.description, label: data.sidebar?.label });
    }
  }
  /** Fails on missing docstrings only when the configuration requires them. */
  requireDocs(item, name) {
    if (config.api.requireDocs && !item.summary && !item.overloads?.some((overload) => overload.summary)) throw new Error(`Missing declaration documentation: ${name}`);
  }
  declaration(item) {
    let exact = item.signature || '';
    if (item.kind === 'alias' && item.value !== 'fn_literal') exact = `comptime ${item.name}` + (item.type ? ': ' + item.type : '') + ' = ' + (item.value || '');
    if (!exact) return '';
    const readable = exact.replace(/\s+where \(eq .*$/, '').replace(/: (\w+)\[[a-z_]\w*\.\w+[^\[\]]*\]/g, ': $1');
    let formatted;
    try { formatted = formatDeclaration(readable); } catch { formatted = readable; }
    let text = declaration(formatted);
    if (exact !== formatted && exact.replace(/\s+/g, ' ') !== formatted.replace(/\s+/g, ' ')) text += '\n<details class="api-exact"><summary>Exact declaration</summary>\n' + declaration(exact) + '\n</details>\n';
    return text;
  }
  values(values, context) {
    return values.map((value) => '- <strong class="api-name">' + escapeHtml(value.name) + '</strong>'
      + (value.type ? ' (' + this.typeAnnotation(value, context) + ')' : '')
      + (value.description || value.summary ? ': ' + (value.summary || '') + (value.description ? ' ' + value.description : '') : '') + '\n').join('');
  }
  traits(item) {
    return '<p class="api-traits">' + item.parentTraits.map((trait) => '<code>' + escapeHtml(trait.name) + '</code>').join(' ') + '</p>\n';
  }
  /** Declaration box, prose, and labelled argument lists for one declaration. */
  contract(item, context, owner, { sections = false } = {}) {
    const label = (name) => sections ? `\n## ${name}\n\n` : `\n<p class="api-label">${name}:</p>\n\n`;
    let text = this.declaration(item) + '\n' + (item.summary || '') + '\n\n' + (item.description || '') + '\n';
    if (item.deprecated) text = `\n:::caution[Deprecated]\n${item.deprecated}\n:::\n` + text;
    for (const [key, name] of [['parameters', 'Parameters'], ['fields', 'Fields'], ['args', 'Args']]) {
      // The receiver is already visible in the declaration.
      const values = (item[key] || []).filter((value) => key !== 'args' || value.name !== 'self' || value.description);
      if (values.length) text += label(name) + this.values(values, context);
    }
    if (sections && item.parentTraits?.length) text += label('Implemented traits') + this.traits(item);
    for (const [key, name] of [['returns', 'Returns'], ['raisesDoc', 'Raises'], ['constraints', 'Constraints']]) {
      let value = item[key];
      if (value && typeof value === 'object' && key === 'returns' && !value.doc) continue;
      if (value && typeof value === 'object') {
        const annotation = value.type && (value.type !== 'None' || value.doc) ? this.typeAnnotation(value, context) : '';
        value = annotation + (annotation && value.doc ? ': ' : '') + (value.doc || '');
      }
      if (value) text += label(name) + (sections ? '' : '- ') + value + '\n';
    }
    return transformProse(extractMojo(text, owner), (prose) => this.prose(prose, context));
  }
  /** Rejects member names whose heading slug would shadow a section heading. */
  sectionSafe(name, sections, context) {
    const slug = name.toLowerCase();
    if (sections.some((section) => section.toLowerCase().replaceAll(' ', '-') === slug)) throw new Error(`API member ${context}.${name} collides with a section heading`);
  }
  source(url, page = false) {
    return `\n<p class="api-source${page ? ' lg:sl-hidden' : ''}"><a href="${escapeHtml(url)}">View source</a></p>\n`;
  }
  typePage(item, symbol, context) {
    const sections = ['Parameters', 'Fields', 'Args', 'Implemented traits', 'Returns', 'Raises', 'Constraints', 'Comptime members', 'Methods'];
    let details = this.source(this.api.symbols[symbol].source_url, true) + this.contract(item, symbol, symbol, { sections: true });
    if (item.aliases?.length) details += '\n## Comptime members\n';
    for (const alias of item.aliases || []) {
      this.sectionSafe(alias.name, sections, symbol);
      details += (alias.name !== alias.name.toLowerCase() ? `\n<a id="${alias.name}"></a>\n` : '') + '\n### `' + alias.name + '`\n\n<div class="api-member">\n\n' + this.contract(alias, symbol, symbol) + '\n</div>\n';
    }
    if (item.functions?.length) details += '\n## Methods\n';
    for (const member of item.functions || []) {
      this.sectionSafe(member.name, sections, symbol);
      details += '\n### `' + member.name + '`\n' + this.source(this.api.symbols[`${symbol}.${member.name}`].source_url);
      (member.overloads || [member]).forEach((overload, index) => {
        details += `\n<div class="api-member" id="${member.name}-${index}">\n\n` + this.contract(overload, symbol, symbol) + '\n</div>\n';
      });
    }
    return details;
  }
  summaryOf(item) { return item.summary || item.overloads?.find((overload) => overload.summary)?.summary || ''; }
  summaryList(items, link) {
    return items.map((item) => `- [\`${item.name}\`](${base}${link(item)})` + (this.summaryOf(item) ? ': ' + this.summaryOf(item) : '') + '\n').join('');
  }
  /** Member sections (structs, traits, functions, comptime values) of a module. */
  moduleMembers(module) {
    const context = module.path.join('.');
    const sections = ['Packages', 'Modules', 'Structs', 'Traits', 'Functions', 'Comptime values'];
    let body = '';
    for (const [group, heading] of [['structs', 'Structs'], ['traits', 'Traits'], ['functions', 'Functions']]) {
      const items = module.node[group] || [];
      if (items.length) body += `\n## ${heading}\n\n` + this.summaryList(items, (item) => routeFor([...module.path, item.name]));
      for (const item of items) {
        const symbol = [...module.path, item.name].join('.');
        this.requireDocs(item, symbol);
        let details;
        if (group === 'functions') {
          details = this.source(this.api.symbols[symbol].source_url, true);
          item.overloads.forEach((overload, index) => { details += `\n<div class="api-member" id="${item.name}-${index}">\n\n` + this.contract(overload, context, symbol) + '\n</div>\n'; });
        } else details = this.typePage(item, symbol, context);
        this.page(routeFor([...module.path, item.name]).replace(/\/$/, ''), item.name, details, { source: this.api.symbols[symbol].source_url, description: this.summaryOf(item) || undefined });
      }
    }
    if (module.node.aliases?.length) body += '\n## Comptime values\n';
    for (const item of module.node.aliases || []) {
      this.requireDocs(item, `${context}.${item.name}`);
      this.sectionSafe(item.name, sections, context);
      body += (item.name !== item.name.toLowerCase() ? `\n<a id="${item.name}"></a>\n` : '') + '\n### `' + item.name + '`\n\n<div class="api-member">\n\n' + this.contract(item, context, context) + '\n</div>\n';
    }
    return body;
  }
  apiPages() {
    const hasPages = (module) => ['structs', 'traits', 'functions'].some((group) => module.node[group]?.length);
    for (const pkg of this.tree.packages) {
      const name = pkg.path.length ? pkg.path.join('.') : this.decl.name;
      if (config.api.requireDocs && !pkg.node.summary) throw new Error(`Missing package documentation: ${name}`);
      let body = (pkg.node.summary || '') + '\n\n' + (pkg.node.description || '') + '\n';
      body = transformProse(extractMojo(body, name), (prose) => this.prose(prose, pkg.path.join('.')));
      if (pkg.packages.length) body += '\n## Packages\n\n' + this.summaryList(pkg.packages.map((child) => ({ name: child.node.name, summary: child.node.summary })), (child) => routeFor([...pkg.path, child.name]));
      const modules = pkg.modules.filter((module) => !module.init);
      if (modules.length) body += '\n## Modules\n\n' + this.summaryList(modules.map((module) => module.node), (module) => routeFor([...pkg.path, module.name]));
      const init = pkg.modules.find((module) => module.init);
      if (init) body += this.moduleMembers(init);
      for (const module of modules) {
        this.requireDocs(module.node, module.path.join('.'));
        const moduleBody = this.contract(module.node, module.path.join('.'), module.path.join('.')) + this.moduleMembers(module);
        // A module with member pages becomes a sidebar group whose label opens the module page.
        this.page(routeFor(module.path).replace(/\/$/, ''), module.node.name, moduleBody, { weight: -1, description: module.node.summary || undefined, ...(hasPages(module) ? { label: 'Overview' } : {}) });
      }
      const title = pkg.path.length ? pkg.node.name : config.api.label;
      this.page(routeFor(pkg.path).replace(/\/$/, ''), title, body, { weight: -1, label: 'Overview', description: pkg.node.summary || undefined });
    }
  }
  load() {
    this.authored();
    if (this.decl) this.apiPages();
    if (!this.pages.has('404')) this.page('404', 'Page not found', 'The requested page does not exist. Use the navigation or search to find it.', { hidden: true });
    return [...this.pages.values()];
  }
}
