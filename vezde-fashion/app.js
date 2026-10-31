/* Везде фэшн — логика прототипа. Всё считается в браузере, ничего никуда не отправляется. */
(function () {
  'use strict';
  var VF = window.VF;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var norm = function (s) { return s.toLowerCase().replace(/\*/g, '').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, ''); };

  var INDEX = {};
  VF.INGREDIENTS.forEach(function (i) {
    INDEX[norm(i.n)] = i;
    i.a.forEach(function (a) { INDEX[norm(a)] = i; });
  });

  var PREGNANCY = ['Retinol', 'Salicylic Acid', 'Hydroquinone', 'Benzophenone-3'];
  var SENSITIVE = ['Parfum', 'Limonene', 'Linalool', 'Melaleuca Alternifolia Leaf Oil', 'Methylisothiazolinone', 'Methylchloroisothiazolinone', 'Sodium Lauryl Sulfate', 'Alcohol Denat.'];

  function lookup(raw) {
    var k = norm(raw);
    if (INDEX[k]) return INDEX[k];
    var noBrackets = norm(k.replace(/\(.*?\)/g, ''));
    if (INDEX[noBrackets]) return INDEX[noBrackets];
    if (/^peg-/.test(k)) return VF.PEG;
    return null;
  }

  function analyze(text) {
    var tokens = text.replace(/\(and\)/gi, ',').split(/[,;\n]+/).map(function (t) { return t.trim(); }).filter(Boolean);
    var score = 100, bonus = 0, known = 0;
    var res = { items: [], preg: [], sens: [], eco: [], bad: [] };
    tokens.forEach(function (raw, idx) {
      var ing = lookup(raw);
      res.items.push({ raw: raw, ing: ing });
      if (!ing) return;
      known++;
      var w = idx < 5 ? 1.3 : 1;
      if (ing.h === 'avoid') { score -= 20 * w; res.bad.push(ing.n); }
      if (ing.h === 'caution') score -= 7 * w;
      if (ing.e === 'avoid') { score -= 12; res.eco.push(ing.n); }
      if (ing.e === 'caution') { score -= 4; res.eco.push(ing.n); }
      if (ing.h === 'good') bonus += 2;
      if (PREGNANCY.indexOf(ing.n) > -1) res.preg.push(ing.n);
      if (SENSITIVE.indexOf(ing.n) > -1) res.sens.push(ing.n);
    });
    res.known = known;
    res.total = tokens.length;
    res.score = known ? Math.max(0, Math.min(100, Math.round(score + Math.min(bonus, 10)))) : null;
    return res;
  }

  function productScore(p) {
    var comp = analyze(p.inci).score;
    var pen = [];
    if (p.animal === 'yes') pen.push({ v: 15, t: 'Тестирует на животных или продаёт там, где тесты обязательны' });
    if (p.animal === 'unknown') pen.push({ v: 5, t: 'Не раскрывает политику тестов на животных' });
    (p.pen || []).forEach(function (x) { pen.push(x); });
    var contra = (p.claims || []).filter(function (c) { return c.s === 'contradicts'; }).length;
    if (contra) pen.push({ v: Math.min(20, contra * 10), t: 'Зелёные или этичные обещания противоречат фактам: ' + contra });
    var base = 0.4 * comp + 0.2 * p.prod + 0.2 * p.ethics + 0.2 * p.money;
    var minus = pen.reduce(function (s, x) { return s + x.v; }, 0);
    return { total: Math.max(0, Math.round(base - minus)), comp: comp, pen: pen };
  }

  function grade(s) {
    if (s === null) return { k: 'none', t: 'Мало данных' };
    if (s >= 80) return { k: 'good', t: 'Можно брать' };
    if (s >= 60) return { k: 'ok', t: 'Есть оговорки' };
    if (s >= 40) return { k: 'caution', t: 'Много вопросов' };
    return { k: 'avoid', t: 'Лучше обойти' };
  }

  var HLABEL = { good: 'полезно', ok: 'нейтрально', caution: 'с оговорками', avoid: 'лучше избегать' };
  var ELABEL = { ok: '', caution: 'вопросы к экологии', avoid: 'вредит природе' };
  var CLAIM = { confirmed: 'Подтверждено', unconfirmed: 'Не подтверждено', contradicts: 'Противоречит фактам' };
  var ANIMAL = { no: 'Не тестирует', yes: 'Тестирует', unknown: 'Не раскрывает' };

  function inciHTML(items) {
    return items.map(function (it, i) {
      var cls = it.ing ? 'h-' + it.ing.h + (it.ing.e !== 'ok' ? ' e-' + it.ing.e : '') : 'h-unknown';
      return '<button type="button" class="ing ' + cls + '" data-i="' + i + '">' + esc(it.raw) + '</button>';
    }).join('<span class="comma">, </span>');
  }

  function ingNote(it) {
    if (!it.ing) return '<b>' + esc(it.raw) + '</b>. Этого вещества пока нет в базе прототипа.';
    var e = ELABEL[it.ing.e] ? ', ' + ELABEL[it.ing.e] : '';
    return '<b>' + esc(it.raw) + '</b> <span class="tag h-' + it.ing.h + '">' + HLABEL[it.ing.h] + e + '</span><br>' + esc(it.ing.t);
  }

  function bindIngredients(root, items, noteEl) {
    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('.ing');
      if (!b) return;
      root.querySelectorAll('.ing.on').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      noteEl.innerHTML = ingNote(items[+b.dataset.i]);
    });
  }

  /* ---------- Hero: этикетка-образец ---------- */
  var heroIds = ['soyka-shampoo', 'roshcha-krem', 'luna-tonal'];
  var heroPos = 0;
  function renderHero() {
    var p = VF.PRODUCTS.filter(function (x) { return x.id === heroIds[heroPos]; })[0];
    var a = analyze(p.inci), s = productScore(p), g = grade(s.total);
    var el = $('#specimen');
    el.innerHTML =
      '<div class="spec-head"><div><p class="spec-brand">' + esc(p.brand) + '</p><h2 class="spec-name">' + esc(p.name) + '</h2></div>' +
      '<div class="score g-' + g.k + '"><span class="score-n">' + s.total + '</span><span class="score-t">' + g.t + '</span></div></div>' +
      '<p class="spec-inci-label">Состав с упаковки. Нажмите на любое вещество:</p>' +
      '<p class="inci">' + inciHTML(a.items) + '</p>' +
      '<p class="ing-note" aria-live="polite">Цвет показывает, как вещество влияет на кожу. Пунктир значит, что к нему есть вопросы с точки зрения экологии.</p>' +
      '<dl class="receipt">' +
      row('Состав', s.comp, '40%') + row('Производство и энергия', p.prod, '20%') + row('Этика и животные', p.ethics, '20%') + row('Деньги за брендом', p.money, '20%') +
      s.pen.map(function (x) { return '<div class="r pen"><dt>' + esc(x.t) + '</dt><dd>−' + x.v + '</dd></div>'; }).join('') +
      '</dl>';
    bindIngredients($('.inci', el), a.items, $('.ing-note', el));
  }
  function row(name, v, w) {
    return '<div class="r"><dt>' + name + ' <small>' + w + '</small></dt><dd><span class="bar"><i style="width:' + v + '%"></i></span>' + v + '</dd></div>';
  }
  $('#specimen-next').addEventListener('click', function () { heroPos = (heroPos + 1) % heroIds.length; renderHero(); });

  /* ---------- Проверка состава ---------- */
  var EXAMPLES = {
    cream: 'Aqua, Glycerin, Niacinamide, Butyrospermum Parkii Butter, Cetearyl Alcohol, Panthenol, Sodium Hyaluronate, Tocopherol, Phenoxyethanol, Xanthan Gum',
    shampoo: 'Aqua, Sodium Lauryl Sulfate, Cocamidopropyl Betaine, Parfum, Dimethicone, PEG-40 Hydrogenated Castor Oil, Methylisothiazolinone, Limonene, Polyethylene',
    serum: 'Aqua, Propylene Glycol, Retinol, Salicylic Acid, Alcohol Denat., Carbomer, Parfum, Linalool',
  };
  document.querySelectorAll('[data-example]').forEach(function (b) {
    b.addEventListener('click', function () { $('#inci-input').value = EXAMPLES[b.dataset.example]; runCheck(); });
  });
  $('#check-btn').addEventListener('click', runCheck);

  function runCheck() {
    var text = $('#inci-input').value.trim();
    var out = $('#check-out');
    if (!text) { out.hidden = false; out.innerHTML = '<p class="empty">Вставьте состав: строку после слова «Ingredients» или «Состав» на упаковке.</p>'; return; }
    var a = analyze(text), g = grade(a.score);
    var verdicts = [
      a.preg.length ? ['caution', 'При беременности: обсудите с врачом. Есть ' + a.preg.join(', ') + '.'] : ['good', 'При беременности: веществ из нашего стоп-листа нет.'],
      a.sens.length ? ['caution', 'Чувствительная кожа: возможна реакция на ' + a.sens.join(', ') + '.'] : ['good', 'Чувствительная кожа: известных аллергенов из списка ЕС нет.'],
      a.eco.length ? ['caution', 'Природа: ' + a.eco.join(', ') + '.'] : ['good', 'Природа: микропластика, силиконов D4/D5 и нефтепродуктов не нашли.'],
    ];
    out.hidden = false;
    out.innerHTML =
      '<div class="check-top"><div class="score g-' + g.k + '"><span class="score-n">' + (a.score === null ? '—' : a.score) + '</span><span class="score-t">' + g.t + '</span></div>' +
      '<p class="coverage">Узнали ' + a.known + ' из ' + a.total + ' веществ. Остальные пока не в базе прототипа.</p></div>' +
      '<ul class="verdicts">' + verdicts.map(function (v) { return '<li class="v-' + v[0] + '">' + esc(v[1]) + '</li>'; }).join('') + '</ul>' +
      '<p class="inci">' + inciHTML(a.items) + '</p><p class="ing-note" aria-live="polite">Нажмите на вещество, чтобы прочитать пояснение.</p>';
    bindIngredients($('.inci', out), a.items, $('.ing-note', out));
  }

  /* ---------- Рейтинг ---------- */
  var state = { cat: 'Все', noAnimal: false, pregnancy: false, open: null };
  var cats = ['Все'].concat(VF.PRODUCTS.map(function (p) { return p.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
  $('#cats').innerHTML = cats.map(function (c) { return '<button type="button" class="chip" aria-pressed="' + (c === 'Все') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>'; }).join('');
  $('#cats').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-cat]'); if (!b) return;
    state.cat = b.dataset.cat;
    document.querySelectorAll('#cats .chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    renderList();
  });
  $('#f-animal').addEventListener('change', function (e) { state.noAnimal = e.target.checked; renderList(); });
  $('#f-preg').addEventListener('change', function (e) { state.pregnancy = e.target.checked; renderList(); });

  function renderList() {
    var rows = VF.PRODUCTS.map(function (p) { return { p: p, s: productScore(p), a: analyze(p.inci) }; })
      .filter(function (r) { return state.cat === 'Все' || r.p.cat === state.cat; })
      .filter(function (r) { return !state.noAnimal || r.p.animal === 'no'; })
      .filter(function (r) { return !state.pregnancy || r.a.preg.length === 0; })
      .sort(function (x, y) { return y.s.total - x.s.total; });
    var list = $('#list');
    if (!rows.length) { list.innerHTML = '<li class="empty">Под эти фильтры ничего не подходит. Снимите один из них.</li>'; return; }
    list.innerHTML = rows.map(function (r, i) {
      var g = grade(r.s.total), open = state.open === r.p.id;
      return '<li class="item' + (open ? ' open' : '') + '">' +
        '<button type="button" class="item-row" aria-expanded="' + open + '" data-id="' + r.p.id + '">' +
        '<span class="rank">' + (i + 1) + '</span>' +
        '<span class="item-title"><b>' + esc(r.p.brand) + '</b> ' + esc(r.p.name) + '<small>' + esc(r.p.cat) + ', ' + esc(r.p.origin) + '</small></span>' +
        '<span class="item-flags">' + (r.p.animal === 'yes' ? '<span class="flag bad">тесты на животных</span>' : '') + ((r.p.claims || []).some(function (c) { return c.s === 'contradicts'; }) ? '<span class="flag bad">гринвошинг</span>' : '') + '</span>' +
        '<span class="score sm g-' + g.k + '"><span class="score-n">' + r.s.total + '</span></span>' +
        '</button>' + (open ? detail(r) : '') + '</li>';
    }).join('');
    if (state.open) {
      var d = $('.detail', list);
      if (d) bindIngredients($('.inci', d), rows.filter(function (r) { return r.p.id === state.open; })[0].a.items, $('.ing-note', d));
    }
  }
  $('#list').addEventListener('click', function (ev) {
    var b = ev.target.closest('.item-row'); if (!b) return;
    state.open = state.open === b.dataset.id ? null : b.dataset.id;
    renderList();
  });

  function detail(r) {
    var p = r.p;
    return '<div class="detail">' +
      '<div class="d-col"><h3>Из чего складывается оценка</h3><dl class="receipt">' +
      row('Состав', r.s.comp, '40%') + row('Производство и энергия', p.prod, '20%') + row('Этика и животные', p.ethics, '20%') + row('Деньги за брендом', p.money, '20%') +
      r.s.pen.map(function (x) { return '<div class="r pen"><dt>' + esc(x.t) + '</dt><dd>−' + x.v + '</dd></div>'; }).join('') +
      '</dl><p class="meta">Тесты на животных: <b>' + ANIMAL[p.animal] + '</b>' + (p.cert.length ? '. Сертификаты: ' + esc(p.cert.join(', ')) : '. Сертификатов нет') + '.</p>' +
      '<h3>Состав</h3><p class="inci">' + inciHTML(r.a.items) + '</p><p class="ing-note" aria-live="polite">Нажмите на вещество.</p></div>' +
      '<div class="d-col"><h3>Что бренд обещает и что подтвердилось</h3><ul class="claims">' +
      (p.claims || []).map(function (c) { return '<li><span class="claim-s c-' + c.s + '">' + CLAIM[c.s] + '</span><b>' + esc(c.t) + '</b><small>' + esc(c.src) + '</small></li>'; }).join('') + '</ul>' +
      '<h3>Кому принадлежит бренд</h3><ol class="chain">' +
      p.chain.map(function (c) { return '<li' + (c.bad ? ' class="bad"' : '') + '><b>' + esc(c.who) + '</b><small>' + esc(c.role) + '</small></li>'; }).join('') + '</ol>' +
      '<h3>Что менялось</h3><ul class="events">' + p.events.map(function (e) { return '<li><time>' + esc(e.d) + '</time> ' + esc(e.t) + '</li>'; }).join('') + '</ul>' +
      '<p class="meta">Бренд может оспорить оценку: присылает документы, мы перепроверяем и публикуем ответ рядом.</p></div></div>';
  }

  /* ---------- Лента изменений ---------- */
  $('#feed').innerHTML = VF.FEED.map(function (f) {
    var p = VF.PRODUCTS.filter(function (x) { return x.id === f.p; })[0];
    return '<li><time>' + esc(f.d.split('-').reverse().join('.')) + '</time><span class="kind">' + esc(f.kind) + '</span><p>' + esc(f.t) + '</p><button type="button" class="link" data-open="' + f.p + '">Карточка «' + esc(p.brand) + '»</button></li>';
  }).join('');
  $('#feed').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-open]'); if (!b) return;
    state.open = b.dataset.open; state.cat = 'Все'; state.noAnimal = false; state.pregnancy = false;
    $('#f-animal').checked = false; $('#f-preg').checked = false;
    document.querySelectorAll('#cats .chip').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.cat === 'Все'); });
    renderList();
    $('#rating').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  renderHero();
  renderList();
  VF.analyze = analyze; VF.productScore = productScore;
})();
