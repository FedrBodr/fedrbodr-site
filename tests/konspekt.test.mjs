import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('konspekt landing is a complete document targeting the search query', () => {
  const html = read('konspekt/index.html');
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>Конспект по видео/);
  assert.match(html, /<link rel="canonical" href="https:\/\/fedrbodr\.com\/konspekt\/">/);
});

test('konspekt waitlist posts a lead the studio schema accepts', () => {
  const html = read('konspekt/index.html');
  assert.match(html, /https:\/\/studio\.fedrbodr\.com\/api\/leads/);
  assert.match(html, /consentVersion: CONSENT_VERSION/);
  assert.match(html, /const CONSENT_VERSION = "2026-09-10-v1"/);
  assert.match(html, /source: "fedrbodr\.com"/);
  assert.match(html, /id="website"/);
});

test('konspekt loads no analytics without consent', () => {
  assert.doesNotMatch(read('konspekt/index.html'), /mc\.yandex\.ru/);
});

test('deploy uploads and sitemap lists the konspekt page', () => {
  assert.match(read('deploy.sh'), /"konspekt\/index\.html"/);
  assert.match(read('sitemap.xml'), /https:\/\/fedrbodr\.com\/konspekt\//);
});
