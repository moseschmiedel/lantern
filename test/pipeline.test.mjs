import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The pipeline reads the project config on import.
process.env.LANTERN_CONFIG = fileURLToPath(new URL('fixture/lantern.config.mjs', import.meta.url));
const { parsePage, regions, extractMojo, transformProse } = await import('../lib/content.mjs');
const { sourceLocations, rootExports } = await import('../lib/api.mjs');
const { formatDeclaration } = await import('../lib/declaration-layout.mjs');
const { checkLinks } = await import('../lib/check-links.mjs');
const { buildManifest, deployment, releases } = await import('../lib/versions.mjs');

test('parsePage reads YAML without consuming Markdown rules or indented delimiters', () => {
  const header = [
    '\uFEFF---',
    'title: "Guide: setup"',
    'description: |-',
    '  ---',
    'aliases:',
    '  - /old/',
    'draft: false',
    'sidebar:',
    '  hidden: true',
    '---',
  ].join('\r\n');
  const body = '\r\nGuide text.\r\n\r\n---\r\n\r\nMore text.\r\n';
  assert.deepEqual(parsePage(header + '\r\n' + body, 'guide.md'), {
    data: { title: 'Guide: setup', description: '---', aliases: ['/old/'], draft: false, sidebar: { hidden: true } },
    body,
  });
});

test('parsePage accepts legacy TOML and reports invalid front matter with its path', () => {
  const { data, body } = parsePage('+++\ntitle = "Legacy"\n+++\nBody', 'legacy.md');
  assert.equal(data.title, 'Legacy');
  assert.equal(body, 'Body');
  assert.throws(() => parsePage('---\ntitle: Guide\n+++\n', 'guide.md'), /guide\.md must start with YAML front matter/);
  assert.throws(() => parsePage('---\ntitle: [\n---\n', 'guide.md'), /Invalid front matter in guide\.md/);
  assert.throws(() => parsePage('---\n- Guide\n---\n', 'guide.md'), /guide\.md must contain a mapping/);
});

test('regions dedent excerpts and reject unbalanced markers', () => {
  const source = 'def main():\n    # region body\n    var x = 1\n    print(x)\n    # endregion body\n';
  assert.deepEqual(regions(source), { body: 'var x = 1\nprint(x)' });
  assert.throws(() => regions('# region a\nx\n'), /Unclosed/);
  assert.throws(() => regions('# region a\n# endregion b\n'), /Unbalanced/);
});

test('extractMojo strips doctest attributes, hides blocks, and keeps nested fences', () => {
  const text = '```mojo {doctest="a" hide=true}\nimport x\n```\n```mojo {doctest="a"}\nx()\n```\n````markdown\n```mojo {doctest="b"}\ny()\n```\n````';
  assert.equal(extractMojo(text, 'page'), '```mojo\nx()\n```\n````markdown\n```mojo {doctest="b"}\ny()\n```\n````');
});

test('transformProse leaves code untouched', () => {
  const text = 'a `a` a\n```\na\n```\na';
  assert.equal(transformProse(text, (prose) => prose.replaceAll('a', 'b')), 'b `a` b\n```\na\n```\nb');
});

test('sourceLocations scopes members under their type', () => {
  const locations = sourceLocations('struct S:\n    """Doc.\n    def fake():\n    """\n    def run(self):\n        pass\n\ndef free():\n    pass\n');
  assert.equal(locations.get('S'), 1);
  assert.equal(locations.get('S.run'), 5);
  assert.equal(locations.get('free'), 8);
  assert.equal(locations.has('S.fake'), false);
});

test('rootExports reads relative imports', () => {
  assert.deepEqual(rootExports('"""from .no import X"""\nfrom .a.b import (C, D as E)\nfrom .f import G\n'), { C: 'a.b.C', E: 'a.b.D', G: 'f.G' });
});

test('formatDeclaration wraps long signatures', () => {
  const long = 'def run(mut self, first_argument: Int, second_argument: String, third_argument: List[Int]) -> Bool';
  assert.equal(formatDeclaration(long), 'def run(\n    mut self,\n    first_argument: Int,\n    second_argument: String,\n    third_argument: List[Int]\n) -> Bool');
  assert.equal(formatDeclaration('def f(x: Int)'), 'def f(x: Int)');
});

test('checkLinks reports broken pages and anchors', () => {
  const dir = mkdtempSync(join(tmpdir(), 'links-'));
  mkdirSync(join(dir, 'a'));
  writeFileSync(join(dir, 'index.html'), '<a href="/docs/a/#x">ok</a><a href="/docs/a/#y">bad</a><a href="/docs/b/">missing</a><a href="https://example.com/">ext</a>');
  writeFileSync(join(dir, 'a/index.html'), '<h2 id="x">X</h2>');
  assert.deepEqual(checkLinks(dir, 'https://example.org/docs/'), ['index.html: missing anchor /docs/a/#y', 'index.html: broken link /docs/b/']);
});

test('deployment classifies development, release, and preview prefixes', () => {
  assert.deepEqual(deployment('https://me.github.io/p/dev/'), { kind: 'Development', root: '/p/', label: 'Development' });
  assert.deepEqual(deployment('https://me.github.io/p/v1.2.0rc1/'), { kind: 'Release', root: '/p/', label: 'v1.2.0rc1' });
  assert.deepEqual(deployment('https://me.github.io/p/pr-preview/pr-7/'), { kind: 'Preview', root: '/p/', label: 'PR #7' });
  assert.deepEqual(deployment('https://me.github.io/p/'), { kind: 'Development', root: '/p/', label: 'Development' });
  assert.equal(deployment('https://me.github.io/p/vendor/').kind, 'Development');
});

test('releases sort final releases after their prereleases', () => {
  assert.deepEqual(releases(['v1.0.0', 'v1.0.0rc1', 'v1.0.0-beta.2', 'v0.9.0', 'v1.0.0', 'latest', 'dev']), ['v1.0.0', 'v1.0.0rc1', 'v1.0.0-beta.2', 'v0.9.0']);
});

test('buildManifest marks the latest build and links unbuilt tags to GitHub', () => {
  const manifest = buildManifest(['dev', 'v1.0.0', 'v1.1.0', 'pr-preview'], ['v0.1.0', 'v1.0.0', 'v1.1.0'], 'https://github.com/me/p/');
  assert.deepEqual(manifest, { default: 'v1.1.0/', versions: [
    { id: 'dev', label: 'Development', path: 'dev/' },
    { id: 'v1.1.0', label: 'v1.1.0', path: 'v1.1.0/', latest: true },
    { id: 'v1.0.0', label: 'v1.0.0', path: 'v1.0.0/' },
    { id: 'v0.1.0', label: 'v0.1.0', url: 'https://github.com/me/p/tree/v0.1.0' },
  ] });
  assert.equal(buildManifest(['dev'], [], 'https://github.com/me/p').default, 'dev/');
  assert.throws(() => buildManifest([], ['v1.0.0'], 'https://github.com/me/p'), /no release or development/);
});
