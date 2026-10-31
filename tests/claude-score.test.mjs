import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('claude-score quiz page is a complete document', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>Что ты выжимаешь из Claude\?<\/title>/);
  assert.match(html, /const QUESTIONS = \[/);
});

test('claude-score quiz collects no personal data and sends nothing anywhere', () => {
  const html = read('claude-score/index.html');
  assert.doesNotMatch(html, /<form|<textarea|<input|fetch\(|XMLHttpRequest|mc\.yandex\.ru/);
});

test('claude-score verdict is framed as self-assessment, not official scoring', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /самооценка/);
  assert.match(html, /не подтверждал/);
});

test('claude-score cta links to the community with utm tags', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /href="https:\/\/fedrbodr\.com\/prostranstvo\/\?utm_source=quiz&utm_medium=referral&utm_campaign=claude-score"/);
});

test('deploy uploads the claude-score page', () => {
  assert.match(read('deploy.sh'), /"claude-score\/index\.html"/);
});

test('sitemap lists the claude-score page', () => {
  assert.match(read('sitemap.xml'), /https:\/\/fedrbodr\.com\/claude-score\//);
});
