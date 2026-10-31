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
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function inciHTML(items) {
    return items.map(function (it, i) {
      var cls = it.ing ? 'h-' + it.ing.h : 'h-unknown';
      var strike = it.ing && it.ing.h === 'avoid' ? '<span class="strike" aria-hidden="true"></span>' : '';
      return '<button type="button" class="ing ' + cls + '" data-i="' + i + '">' + esc(it.raw) + strike + '</button>';
    }).join('<span class="comma">, </span>');
  }

  function ingNote(it) {
    if (!it.ing) return '<b>' + esc(it.raw) + '</b>. Этого вещества пока нет в базе прототипа.';
    var e = ELABEL[it.ing.e] ? ', ' + ELABEL[it.ing.e] : '';
    return '<b>' + esc(it.raw) + ': ' + HLABEL[it.ing.h] + e + '.</b> ' + esc(it.ing.t);
  }

  function bindIngredients(root, items, noteEl) {
    root.onclick = function (ev) {
      var b = ev.target.closest('.ing');
      if (!b) return;
      root.querySelectorAll('.ing.on').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      noteEl.innerHTML = ingNote(items[+b.dataset.i]);
    };
  }

  function byId(id) { return VF.PRODUCTS.filter(function (x) { return x.id === id; })[0]; }

  /* ---------- Стена состава: главный объект страницы ---------- */
  var wallTimers = [];
  function renderWall(id) {
    var p = byId(id), a = analyze(p.inci), s = productScore(p), g = grade(s.total);
    var wall = $('#wall');
    wallTimers.forEach(clearTimeout); wallTimers = [];
    wall.classList.remove('ready', 'struck');
    wall.innerHTML = inciHTML(a.items);
    $('#wall-note').innerHTML = 'Красным зачёркнуто то, что лучше не наносить на кожу. Нажмите на любое слово.';
    $('#wall-product').innerHTML = '<p>' + esc(p.name) + '<br>бренд «' + esc(p.brand) + '»<br><b class="g-' + g.k + '">' + g.t + '</b></p><span class="n g-' + g.k + '">' + s.total + '</span>';
    bindIngredients(wall, a.items, $('#wall-note'));
    var ings = wall.querySelectorAll('.ing');
    if (REDUCED) { wall.classList.add('ready', 'struck'); return; }
    ings.forEach(function (el, i) { el.style.transitionDelay = (i * 55) + 'ms'; });
    wall.querySelectorAll('.strike').forEach(function (el, i) { el.style.transitionDelay = (i * 260) + 'ms'; });
    requestAnimationFrame(function () { requestAnimationFrame(function () { wall.classList.add('ready'); }); });
    wallTimers.push(setTimeout(function () {
      ings.forEach(function (el) { el.style.transitionDelay = '0ms'; });
      wall.classList.add('struck');
    }, ings.length * 55 + 450));
  }
  document.querySelectorAll('[data-hero]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-hero]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      renderWall(b.dataset.hero);
    });
  });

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
    if (!text) { $('#check-verdict').textContent = 'Поле пустое. Вставьте состав с упаковки или возьмите пример.'; $('#inci-input').focus(); return; }
    var a = analyze(text), g = grade(a.score);
    $('#check-n').className = 'g-' + g.k;
    $('#check-n').textContent = a.score === null ? '?' : a.score;
    $('#check-verdict').textContent = g.t + '. Узнали ' + a.known + ' из ' + a.total + ' веществ.';
    var v = [
      a.preg.length ? ['caution', 'При беременности обсудите с врачом: ' + a.preg.join(', ') + '.'] : ['good', 'При беременности: веществ из нашего стоп-листа нет.'],
      a.sens.length ? ['caution', 'Чувствительная кожа может отреагировать на ' + a.sens.join(', ') + '.'] : ['good', 'Чувствительная кожа: аллергенов из списка ЕС нет.'],
      a.eco.length ? ['caution', 'Природе вредят: ' + a.eco.join(', ') + '.'] : ['good', 'Природа: микропластика, силиконов D4/D5 и нефтепродуктов нет.'],
    ];
    $('#check-list').innerHTML = v.map(function (x) { return '<li class="v-' + x[0] + '">' + esc(x[1]) + '</li>'; }).join('');
    var mw = $('#check-wall');
    mw.innerHTML = inciHTML(a.items);
    var note = $('#check-note');
    if (!note) { note = document.createElement('p'); note.id = 'check-note'; note.className = 'mini-note'; mw.after(note); }
    note.textContent = 'Нажмите на вещество, чтобы прочитать пояснение.';
    bindIngredients(mw, a.items, note);
    if (!REDUCED) $('#check-n').animate([{ transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }

  /* ---------- Деньги за брендом: расследование «Сойки» ---------- */
  (function () {
    var p = byId('soyka-shampoo');
    $('#chain').innerHTML = p.chain.map(function (c) {
      return '<li' + (c.bad ? ' class="bad"' : '') + ' data-rise><b>' + esc(c.who) + '</b><small>' + esc(c.role) + '</small></li>';
    }).join('');
    $('#stamps').innerHTML = p.claims.map(function (c) {
      return '<div class="stamp" data-rise><span class="seal">' + CLAIM[c.s] + '</span><q>' + esc(c.t.replace(/[«»]/g, '')) + '</q><p>' + esc(c.src) + '.</p></div>';
    }).join('');
  })();

  /* ---------- Рейтинг ---------- */
  var state = { cat: 'Все', noAnimal: false, pregnancy: false, open: null };
  var cats = ['Все'].concat(VF.PRODUCTS.map(function (p) { return p.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
  $('#cats').innerHTML = cats.map(function (c) { return '<button type="button" aria-pressed="' + (c === 'Все') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>'; }).join('');
  $('#cats').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-cat]'); if (!b) return;
    state.cat = b.dataset.cat;
    document.querySelectorAll('#cats button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    renderList();
  });
  $('#f-animal').addEventListener('change', function (e) { state.noAnimal = e.target.checked; renderList(); });
  $('#f-preg').addEventListener('change', function (e) { state.pregnancy = e.target.checked; renderList(); });

  function receipt(p, s) {
    return '<dl class="receipt">' +
      '<div><dt>Состав, 40%</dt><dd>' + s.comp + '</dd></div><div><dt>Производство и энергия, 20%</dt><dd>' + p.prod + '</dd></div>' +
      '<div><dt>Этика и животные, 20%</dt><dd>' + p.ethics + '</dd></div><div><dt>Деньги за брендом, 20%</dt><dd>' + p.money + '</dd></div>' +
      s.pen.map(function (x) { return '<div class="pen"><dt>' + esc(x.t) + '</dt><dd>−' + x.v + '</dd></div>'; }).join('') + '</dl>';
  }

  function detail(r) {
    var p = r.p;
    return '<div class="detail">' +
      '<div><h3>Из чего сложилась оценка</h3>' + receipt(p, r.s) +
      '<p class="meta">Тесты на животных: ' + ANIMAL[p.animal] + '. ' + (p.cert.length ? 'Сертификаты: ' + esc(p.cert.join(', ')) + '.' : 'Сертификатов нет.') + '</p></div>' +
      '<div><h3>Состав</h3><p class="mini-wall">' + inciHTML(r.a.items) + '</p><p class="mini-note">Нажмите на вещество.</p>' +
      '<h3>Обещания бренда</h3><ul class="claims">' + (p.claims || []).map(function (c) { return '<li><span class="claim-s c-' + c.s + '">' + CLAIM[c.s] + ':</span> <b>' + esc(c.t) + '</b><small>' + esc(c.src) + '</small></li>'; }).join('') + '</ul></div>' +
      '<div><h3>Кому принадлежит</h3><ul class="d-chain">' + p.chain.map(function (c) { return '<li' + (c.bad ? ' class="bad"' : '') + '><b>' + esc(c.who) + '</b><small>' + esc(c.role) + '</small></li>'; }).join('') + '</ul>' +
      '<h3>Что менялось</h3><ul class="events">' + p.events.map(function (e) { return '<li><b>' + esc(e.d.split('-').reverse().join('.')) + '</b> ' + esc(e.t) + '</li>'; }).join('') + '</ul>' +
      '<p class="meta">Бренд может оспорить оценку: присылает документы, мы перепроверяем и публикуем ответ рядом.</p></div></div>';
  }

  function renderList() {
    var rows = VF.PRODUCTS.map(function (p) { return { p: p, s: productScore(p), a: analyze(p.inci) }; })
      .filter(function (r) { return state.cat === 'Все' || r.p.cat === state.cat; })
      .filter(function (r) { return !state.noAnimal || r.p.animal === 'no'; })
      .filter(function (r) { return !state.pregnancy || r.a.preg.length === 0; })
      .sort(function (x, y) { return y.s.total - x.s.total; });
    var list = $('#list');
    if (!rows.length) { list.innerHTML = '<li><p class="empty">Под эти фильтры ничего не подходит. Снимите один из них.</p></li>'; return; }
    list.innerHTML = rows.map(function (r, i) {
      var g = grade(r.s.total), open = state.open === r.p.id;
      var flags = (r.p.animal === 'yes' ? '<span>тесты на животных</span>' : '') + ((r.p.claims || []).some(function (c) { return c.s === 'contradicts'; }) ? '<span>гринвошинг</span>' : '') + ((r.p.pen || []).length ? '<span>нарушает нормы ЕС</span>' : '');
      return '<li class="' + (open ? 'open' : '') + '"><button type="button" class="row" aria-expanded="' + open + '" data-id="' + r.p.id + '">' +
        '<span class="rank-n">' + (i + 1) + '</span>' +
        '<span class="row-t"><b>' + esc(r.p.brand) + ', ' + esc(r.p.name) + '</b><span>' + esc(r.p.cat) + '. ' + esc(r.p.origin) + '. ' + g.t + '</span></span>' +
        '<span class="row-flags">' + flags + '</span>' +
        '<span class="row-n g-' + g.k + '">' + r.s.total + '</span></button>' + (open ? detail(r) : '') + '</li>';
    }).join('');
    var d = $('.detail', list);
    if (d) bindIngredients($('.mini-wall', d), rows.filter(function (r) { return r.p.id === state.open; })[0].a.items, $('.mini-note', d));
  }
  $('#list').addEventListener('click', function (ev) {
    var b = ev.target.closest('.row'); if (!b) return;
    state.open = state.open === b.dataset.id ? null : b.dataset.id;
    renderList();
  });

  /* ---------- Лента изменений ---------- */
  $('#feed').innerHTML = VF.FEED.map(function (f) {
    var p = byId(f.p), d = f.d.split('-');
    return '<li data-rise><time datetime="' + f.d + '">' + d[2] + '.' + d[1] + '<br>' + d[0] + '</time><span class="kind">' + esc(f.kind) + '</span><p>' + esc(f.t) + '</p><button type="button" class="link" data-open="' + f.p + '">Открыть карточку «' + esc(p.brand) + '»</button></li>';
  }).join('');
  $('#feed').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-open]'); if (!b) return;
    state.open = b.dataset.open; state.cat = 'Все'; state.noAnimal = false; state.pregnancy = false;
    $('#f-animal').checked = false; $('#f-preg').checked = false;
    document.querySelectorAll('#cats button').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.cat === 'Все'); });
    renderList();
    $('#rating').scrollIntoView();
  });

  /* ---------- Движение: появление секций и дрейф фотографий ---------- */
  function setupMotion() {
    var risers = document.querySelectorAll('[data-rise], .formula');
    if (REDUCED || !('IntersectionObserver' in window)) { risers.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (e) { return e.isIntersecting; });
      batch.forEach(function (e, i) {
        e.target.style.transitionDelay = (i * 80) + 'ms';
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    risers.forEach(function (el) { io.observe(el); });
    document.querySelectorAll('.f-part').forEach(function (el, i) { el.style.transitionDelay = (i * 120) + 'ms'; });

    var drifts = document.querySelectorAll('.drift');
    var ticking = false;
    function drift() {
      ticking = false;
      var vh = innerHeight;
      drifts.forEach(function (img) {
        var r = img.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        var t = (r.top + r.height / 2 - vh / 2) / vh;
        img.style.transform = 'scale(1.12) translateY(' + (t * -6).toFixed(2) + '%)';
      });
    }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(drift); } }, { passive: true });
    drift();
  }

  renderWall('soyka-shampoo');
  renderList();
  setupMotion();
  VF.analyze = analyze; VF.productScore = productScore;
})();
