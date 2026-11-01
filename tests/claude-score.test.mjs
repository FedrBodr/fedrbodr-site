import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('claude-score page is a complete document', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>Claude: скоринг аккаунта и опыт — 3 анкеты<\/title>/);
  assert.match(html, /const QUESTIONS = \{/);
  assert.match(html, /const FORMS = \[/);
});

test('claude-score has exactly three anonymous survey forms', () => {
  const html = read('claude-score/index.html');
  for (const form of ['"active"', '"launch"', '"ban"']) {
    assert.match(html, new RegExp(`id: ${form}`));
  }
});

test('claude-score plan question shows the subscription prices', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /Какой у тебя план и как платишь\?/);
  assert.match(html, /20\$/);
  assert.match(html, /100\$/);
  assert.match(html, /200\$/);
});

test('claude-score sends answers only to the studio survey api', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /https:\/\/studio\.fedrbodr\.com\/api\/claude-survey/);
  const urls = [...html.matchAll(/https:\/\/[a-z0-9.-]+[a-z0-9/._-]*/gi)].map(m => m[0]);
  const foreign = urls.filter(u => !u.startsWith('https://fedrbodr.com') && !u.startsWith('https://studio.fedrbodr.com') && !u.startsWith('https://fonts.g') && !u.startsWith('https://telegram.me/'));
  assert.deepEqual(foreign, [], `unexpected external urls: ${foreign.join(', ')}`);
});

test('claude-score collects no contact data', () => {
  const html = read('claude-score/index.html');
  assert.doesNotMatch(html, /<form|<textarea|<input|mc\.yandex\.ru/);
});

test('claude-score verdict is framed as unofficial self-assessment', () => {
  const html = read('claude-score/index.html');
  assert.match(html, /самооценка/);
  assert.match(html, /не подтверждена|не подтверждал|непроверенн/);
  assert.match(html, /недоступен в России/);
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
