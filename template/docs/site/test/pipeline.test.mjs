import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { regions, extractMojo, transformProse } from '../src/pipeline/content.mjs';
import { sourceLocations, rootExports } from '../src/pipeline/api.mjs';
import { formatDeclaration } from '../src/pipeline/declaration-layout.mjs';
import { checkLinks } from '../src/pipeline/check-links.mjs';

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
