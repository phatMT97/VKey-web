import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideSections } from '../src/data/guide-sections.mjs';

const guide = readFileSync(new URL('../src/content/guide.md', import.meta.url), 'utf8');

test('the guide sidebar lists exactly the sections of the guide, in order', () => {
  const sectionIds = [...guide.matchAll(/^## <span id="([^"]+)">/gm)].map((match) => `#${match[1]}`);
  assert.deepEqual(guideSections.map((section) => section.href), sectionIds);
  // Every h2 needs a stable id; a plain "## Title" would silently drop out of the sidebar.
  assert.equal(guide.match(/^## /gm).length, sectionIds.length);
});

test('anchors that other pages and the README link to still exist', () => {
  for (const id of ['game-mode', 'browser-extension', 'eset-browser']) {
    assert.match(guide, new RegExp(`<span id="${id}">`));
  }
});

test('repository links use the default branch', () => {
  assert.doesNotMatch(guide, /\/blob\/master\//);
});
