// Яндекс.Метрика для Тундросёрфа. Согласие общее с главной страницей (localStorage fedrbodr.cookies):
// кто уже нажал «Принять» на fedrbodr.com, второй раз баннер не увидит.
// Игра шлёт события через window.tundraTrack(goal, params); до согласия они никуда не уходят.
(function () {
  var YM_ID = 110561904, KEY = 'fedrbodr.cookies', started = false;

  function saved() { try { return localStorage.getItem(KEY); } catch (_) { return null; } }

  function startAnalytics() {
    if (started || location.hostname !== 'fedrbodr.com') return;
    started = true;
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) return; }
      k = e.createElement(t), a = e.getElementsByTagName(t)[0], k.defer = 1, k.src = r, a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');
    // Вебвизор выключен: запись канваса ничего не покажет, а трафика съест много
    ym(YM_ID, 'init', { clickmap: false, trackLinks: true, accurateTrackBounce: true, webvisor: false });
  }

  window.tundraTrack = function (goal, params) {
    if (started && typeof ym === 'function') ym(YM_ID, 'reachGoal', goal, params || {});
  };

  if (saved() === 'accepted') { startAnalytics(); return; }
  if (saved() === 'declined') return;

  var css = document.createElement('style');
  css.textContent =
    '.ws-cookie{padding:12px 14px;text-align:left;background:rgba(232,241,255,.06);border:1px solid rgba(232,241,255,.16);' +
    'border-radius:12px;color:#e8f1ff;font:500 13px/1.45 "Golos Text",system-ui,sans-serif}' +
    '.ws-cookie a{color:#5cf2b0}.ws-cookie p{margin:0 0 10px;color:#e8f1ff;text-wrap:pretty}' +
    '.ws-cookie div{display:flex;gap:10px;flex-wrap:wrap}' +
    '.ws-cookie button{font:inherit;font-weight:700;padding:8px 16px;border-radius:10px;border:1px solid rgba(232,241,255,.3);background:transparent;color:#e8f1ff;cursor:pointer}' +
    '.ws-cookie button.yes{background:#5cf2b0;border-color:#5cf2b0;color:#06122a}' +
    '.ws-cookie button:focus-visible{outline:3px solid #e8f1ff;outline-offset:2px}';
  document.head.appendChild(css);

  var box = document.createElement('div');
  box.className = 'ws-cookie'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Cookie и аналитика');
  box.innerHTML = '<p>Игра считает забеги через cookie Яндекс.Метрики, чтобы понять, где слишком сложно. ' +
    'Только с вашего согласия. <a href="/privacy.html">Подробнее</a></p>' +
    '<div><button type="button" class="yes">Принять</button><button type="button" class="no">Отказаться</button></div>';
  box.hidden = true;

  function choose(value) {
    try { localStorage.setItem(KEY, value); } catch (_) {}
    box.remove();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (value === 'accepted') startAnalytics();
  }
  box.querySelector('.yes').addEventListener('click', function (e) { e.stopPropagation(); choose('accepted'); });
  box.querySelector('.no').addEventListener('click', function (e) { e.stopPropagation(); choose('declined'); });

  // Баннер живёт внутри открытой панели (заставка или «ещё заезд») под кнопкой и не мешает забегу
  function sync() {
    var panel = ['startPanel', 'overPanel'].map(function (id) { return document.getElementById(id); })
      .filter(function (el) { return el && !el.hidden; })[0];
    if (panel && box.parentNode !== panel) panel.appendChild(box);
    box.hidden = !panel;
  }
  document.addEventListener('DOMContentLoaded', function () {
    sync();
    var mo = new MutationObserver(sync);
    ['startPanel', 'overPanel'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
  });
})();
