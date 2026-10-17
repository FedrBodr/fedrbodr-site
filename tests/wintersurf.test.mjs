import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('wintersurf game page is a complete document', () => {
  const html = read('wintersurf/index.html');
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>Тундросёрф<\/title>/);
  assert.match(html, /<canvas id="c"/);
});

test('deploy uploads the wintersurf page', () => {
  assert.match(read('deploy.sh'), /"wintersurf\/index\.html"/);
});

test('sitemap lists the wintersurf page', () => {
  assert.match(read('sitemap.xml'), /https:\/\/fedrbodr\.com\/wintersurf\//);
});
