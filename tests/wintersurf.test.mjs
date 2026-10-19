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

test('wintersurf loads Metrika only through the consent script', () => {
  const html = read('wintersurf/index.html');
  const js = read('wintersurf/analytics.js');
  assert.match(html, /<script src="\/wintersurf\/analytics\.js" defer><\/script>/);
  assert.doesNotMatch(html, /mc\.yandex\.ru\/metrika\/tag\.js/);
  assert.match(js, /fedrbodr\.cookies/);
  assert.match(js, /saved\(\) === 'accepted'\) \{ startAnalytics\(\)/);
  assert.match(js, /webvisor: false/);
  assert.match(read('deploy.sh'), /"wintersurf\/analytics\.js"/);
});

test('privacy policy covers game events and the best score key', () => {
  const privacy = read('privacy.html');
  assert.match(privacy, /href="\/wintersurf\/"/);
  assert.match(privacy, /tundrosurf-best-score/);
});

test('metrics export tool stays off the hosting and keeps the token out of argv', () => {
  const tool = read('tools/wintersurf-stats.py');
  assert.doesNotMatch(read('deploy.sh'), /tools\//);
  assert.match(tool, /metrika\.py/);
  assert.doesNotMatch(tool, /OAuth|token=|Authorization/);
});

test('stats page is deployed, unindexed and reads data.json uploaded by the publish tool', () => {
  const page = read('wintersurf/stats/index.html');
  assert.match(page, /^<!doctype html>/);
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(page, /fetch\('data\.json/);
  assert.match(read('deploy.sh'), /"wintersurf\/stats\/index\.html"/);
  assert.doesNotMatch(read('sitemap.xml'), /wintersurf\/stats/);
  const publish = read('tools/wintersurf-stats-publish.sh');
  assert.match(publish, /wintersurf\/stats\/data\.json\.uploading/);
  assert.match(publish, /export PATH="\/opt\/homebrew\/bin/);
});
