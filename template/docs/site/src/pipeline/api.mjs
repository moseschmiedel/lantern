/** Symbol table for the API reference: routes, source lines, and link names. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config, root, read, repoUrl, revision, version } from './project.mjs';

/** Route of an API page below the deployment base, with a trailing slash. */
export const routeFor = (path) => [config.api.route, ...path].join('/') + '/';

/** Maps `Outer.inner` declaration names to their 1-based source lines. */
export function sourceLocations(text) {
  const locations = new Map(), scopes = [];
  let inDocstring = false;
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.includes('"""')) {
      if ((line.match(/"""/g) || []).length % 2) inDocstring = !inDocstring;
      return;
    }
    if (inDocstring) return;
    const match = line.match(/^( *)(?:(?:@\w+\s+)*)(?:def|fn|struct|trait|comptime|alias) (\w+)(?:\W|$)/);
    if (!match || ['if', 'for', 'assert'].includes(match[2])) return;
    const indent = match[1].length, name = match[2];
    while (scopes.length && scopes.at(-1).indent >= indent) scopes.pop();
    const key = [...scopes.map((scope) => scope.name), name].join('.');
    if (!locations.has(key)) locations.set(key, index + 1);
    scopes.push({ indent, name });
  });
  return locations;
}

/** Flattens the compiler's package tree. `path` excludes the root package. */
export function packageTree(decl) {
  const packages = [], modules = [];
  function walk(node, path) {
    const entry = { node, path, modules: [], packages: [] };
    packages.push(entry);
    for (const module of node.modules || []) {
      const init = module.name === '__init__';
      const item = { node: module, init, package: entry, path: init ? path : [...path, module.name], source: `${config.api.package}/${[...path, module.name].join('/')}.mojo` };
      entry.modules.push(item);
      modules.push(item);
    }
    for (const child of node.packages || []) entry.packages.push(walk(child, [...path, child.name]));
    return entry;
  }
  walk(decl, []);
  return { packages, modules };
}

/** Relative imports in the root `__init__.mojo`, as `{ exported: 'module.Name' }`. */
export function rootExports(source) {
  const imports = source.replace(/"""[\s\S]*?"""/g, '').replace(/#[^\n]*/g, '');
  const exports = {};
  for (const match of imports.matchAll(/from\s+\.([\w.]+)\s+import\s+(\([^)]*\)|[^\n]+)/g)) {
    for (const entry of match[2].replace(/[()]/g, '').split(',')) {
      const [name, alias] = entry.trim().split(/\s+as\s+/);
      if (name && name !== '*') exports[alias || name] = `${match[1]}.${name}`;
    }
  }
  return exports;
}

export const groups = ['structs', 'traits', 'functions', 'aliases'];
const kinds = { structs: 'struct', traits: 'trait', functions: 'function', aliases: 'alias' };

/**
 * Builds `{ symbols, exports, revision, version }`. Symbol keys are dotted
 * paths below the root package (`cli.args.Config`); unique suffixes
 * (`args.Config`, `Config`), root-prefixed names, and root re-exports are
 * aliases of the same entry.
 */
export function buildReference(decl) {
  const { modules } = packageTree(decl);
  const rootName = decl.name;
  const symbols = {}, locations = new Map(), routes = new Map();
  const claim = (target, owner) => {
    const key = target.split('#')[0].toLowerCase();
    if (target.includes('#')) return;
    if (routes.has(key) && routes.get(key) !== owner) throw new Error(`API routes ${routes.get(key)} and ${owner} differ only by case`);
    routes.set(key, owner);
  };
  function add(name, target, source, kind) {
    if (!locations.has(source)) locations.set(source, existsSync(resolve(root, source)) ? sourceLocations(read(source)) : new Map());
    // Drop leading module path segments until `Item.member` matches a declaration.
    const local = name.split('.').map((part) => part.split('-')[0]);
    let line;
    for (let start = 0; start < local.length && line === undefined; start++) line = locations.get(source).get(local.slice(start).join('.'));
    symbols[name] = { target, source, line: line || null, kind, source_url: repoUrl(source, line) };
    claim(target, name);
  }
  for (const module of modules) {
    const prefix = module.path.join('.');
    if (!module.init) add(prefix, routeFor(module.path), module.source, 'module');
    for (const group of groups) {
      for (const item of module.node[group] || []) {
        const qualified = prefix ? `${prefix}.${item.name}` : item.name;
        const target = group === 'aliases' ? `${routeFor(module.path)}#${item.name}` : routeFor([...module.path, item.name]);
        add(qualified, target, module.source, kinds[group]);
        for (const memberGroup of ['functions', 'aliases']) for (const member of item[memberGroup] || []) {
          const anchor = memberGroup === 'aliases' ? member.name : member.name.toLowerCase();
          add(`${qualified}.${member.name}`, `${target}#${anchor}`, module.source, memberGroup === 'aliases' ? 'alias' : 'method');
          if (member.overloads?.length > 1) member.overloads.forEach((_, i) => add(`${qualified}.${member.name}-${i}`, `${target}#${member.name}-${i}`, module.source, 'method'));
        }
      }
    }
  }
  // Unique suffixes resolve without their module path.
  const suffixes = new Map();
  for (const key of Object.keys(symbols)) {
    const parts = key.split('.');
    for (let start = 1; start < parts.length; start++) {
      const suffix = parts.slice(start).join('.');
      suffixes.set(suffix, [...(suffixes.get(suffix) || []), key]);
    }
  }
  for (const [suffix, candidates] of suffixes) if (candidates.length === 1 && !symbols[suffix]) symbols[suffix] = symbols[candidates[0]];
  const exports = config.api.reexports && existsSync(resolve(root, config.api.package, '__init__.mojo')) ? rootExports(read(`${config.api.package}/__init__.mojo`)) : {};
  for (const [name, qualified] of Object.entries(exports)) {
    if (!symbols[qualified]) throw new Error(`Root export missing from compiler JSON: ${qualified}`);
    for (const [symbol, metadata] of Object.entries(symbols)) if (symbol === qualified || symbol.startsWith(qualified + '.')) symbols[name + symbol.slice(qualified.length)] ??= metadata;
  }
  for (const key of Object.keys(symbols)) symbols[`${rootName}.${key}`] ??= symbols[key];
  return { revision, version, symbols, exports };
}
