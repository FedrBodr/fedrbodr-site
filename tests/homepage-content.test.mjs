import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sectionOf = (id) => html.slice(html.indexOf(`<section id="${id}"`), html.indexOf('</section>', html.indexOf(`<section id="${id}"`)));
const hero = html.slice(html.indexOf('<div class="hero">'), html.indexOf('<section id="examples"'));
const visibleText = html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
  .replace(/data-en="[^"]*"|data-en='[^']*'/g, '')
  .replace(/<[^>]+>/g, ' ');

test('hero leads with games and 3D maps for trade shows and events, with Ontico as proof', () => {
  assert.match(hero, /<h1[^>]*data-ru="Игры и 3D-карты для выставок и мероприятий"/);
  assert.match(hero, /data-en="Games and 3D maps for trade shows and events"/);
  assert.match(hero, /Ontico: TeamLead Conf и HighLoad\+\+ 2026/);
  assert.match(hero, /под ключ/);
  assert.match(html, /<title[^>]*>Дмитрий Федоренко — игры и 3D-карты для выставок и мероприятий<\/title>/);
});

test('web projects and professional jargon are gone from the page', () => {
  for (const word of [/веб-проект/i, /backend/i, /\bMVP\b/, /SaaS/, /прод\b/, /fintech/i, /discovery/i, /контур/i, /AI-native/i]) {
    assert.doesNotMatch(visibleText, word);
  }
});

test('the page is short: hero, examples, about, contact', () => {
  const sections = [...html.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(sections, ['examples', 'about', 'contact']);
  assert.ok(html.indexOf('class="hero"') < html.indexOf('id="examples"'));
});

test('hero and contact offer Telegram, MAX, WhatsApp and email, and no phone call', () => {
  for (const block of [hero, sectionOf('contact')]) {
    assert.match(block, /href="https:\/\/t\.me\/FedrBodr"/);
    assert.match(block, /href="https:\/\/max\.ru\/u\/[^"]+"/);
    assert.match(block, /href="https:\/\/wa\.me\/79265803341"/);
    assert.match(block, /href="mailto:fedrbodr@gmail\.com"/);
  }
  assert.doesNotMatch(html, /href="tel:/);
});

test('light page only: no theme switch and no dark theme', () => {
  assert.doesNotMatch(html, /theme-toggle|data-theme|fedrbodr\.theme|theme-bootstrap/);
  assert.match(html, /color-scheme:light/);
  assert.match(html, /--bg:#ffffff/);
});

test('AI assistant form and floating card are removed', () => {
  assert.doesNotMatch(html, /assistant|studio\.fedrbodr\.com|<form|<textarea/);
});

test('examples keep checkable links: Ontico games first, then the festival map and a small-business case', () => {
  const examples = sectionOf('examples');
  const order = [...examples.matchAll(/data-case="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ['teamlead', 'prostranstvo', 'ksy']);
  assert.match(examples, /href="\/teamlead-2026\/play\/arena\/"/);
  assert.doesNotMatch(html, /kofemen|кофемен|bomber|бомбер/i, 'the bomber game is off the site (owner 02.12)');
  assert.match(examples, /href="\/teamlead-2026\/"/);
  assert.match(examples, /HighLoad\+\+ 2026/);
  assert.match(examples, /href="https:\/\/ksy-store\.ru\/"/);
  assert.match(examples, /href="\/chicano-day\/"/);
  assert.match(examples, /href="\/prostranstvo\/"/);
  assert.match(examples, /data-ru="[^"]*от 90 000 ₽/);
  assert.match(examples, /data-en="[^"]*₽90,000/);
  assert.doesNotMatch(html, /[37]0[\s,]000/, 'the map price is from 90 000 ₽');
});

test('llms.txt gives the same map price as the home page', () => {
  const llms = readFileSync(new URL('../llms.txt', import.meta.url), 'utf8');
  assert.match(llms, /pricing\.md\): от 90 000 ₽/);
});

test('robots and sitemap exist with canonical URL', () => {
  const robots = readFileSync(new URL('../robots.txt', import.meta.url), 'utf8');
  assert.match(robots, /Sitemap: https:\/\/fedrbodr\.com\/sitemap\.xml/);
  const sitemap = readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
  assert.match(sitemap, /https:\/\/fedrbodr\.com\//);
});
