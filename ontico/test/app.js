// iPhone smoke test page: sign-in by a personal link, checklist with Safari/Telegram marks,
// a comment thread per item and a general chat. Talks to api.php next to it.
(function () {
  'use strict';

  var CASES = [
    { id: 'tl', title: 'Карта TeamLead', url: 'https://fedrbodr.com/teamlead-2026/', checks: [
      'Загрузилась 3D-карта — напишите, примерно за сколько секунд',
      'Крутится и зумится пальцами, сама страница при этом не дёргается',
      'По тапу открывается карточка зоны или стенда и закрывается обратно',
      'Переключаются этажи',
      'Повернули телефон горизонтально — вёрстка не съехала',
    ] },
    { id: 'hl', title: 'Карта HighLoad++', url: 'https://fedrbodr.com/highload-2026/', checks: [
      'То же самое, что в TeamLead, хватит беглого взгляда',
    ] },
    { id: 'race', title: 'Тимлид-гонка', url: 'https://fedrbodr.com/teamlead-2026/play/race/', checks: [
      'Дошли до старта',
      'Рулится пальцами, получается проехать хотя бы кусок трассы',
      'Нет сильных тормозов, телефон не греется, страница не вылетает',
    ] },
  ];
  var BROWSERS = [{ id: 'safari', name: 'Safari' }, { id: 'telegram', name: 'Telegram' }];
  var MARKS = [{ id: 'ok', name: 'ОК' }, { id: 'bad', name: 'Проблема' }];

  var state = null;
  var seenAtLoad = 0;
  var drafts = {};   // thread -> {text, files, reply}
  var busy = false;

  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function api(action, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.json) { init.method = 'POST'; init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.json); }
    if (opts.form) { init.method = 'POST'; init.body = opts.form; }
    return fetch('api.php?a=' + action, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
  }

  function userName(id) {
    var u = (state.users || []).filter(function (x) { return x.id === id; })[0];
    return u ? u.name : id;
  }

  function fmtTime(t) {
    var d = new Date(t * 1000), now = new Date();
    var hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return hm;
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ', ' + hm;
  }

  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1).replace('.0', '') + ' МБ';
    return Math.max(1, Math.round(b / 1024)) + ' КБ';
  }

  // ---------- sign-in ----------
  function boot() {
    var q = new URLSearchParams(location.search);
    var k = q.get('k');
    if (k) {
      history.replaceState(null, '', location.pathname);
      api('login', { json: { k: k } }).then(load, function () { showGate('Ссылка не подошла. Попросите у Дмитрия новую.'); });
    } else {
      load();
    }
  }

  function showGate(msg) {
    $('#gate').hidden = false;
    $('#main').hidden = true;
    var e = $('#gate-err');
    e.hidden = !msg; e.textContent = msg || '';
  }

  function load() {
    return api('state').then(function (s) {
      var first = !state;
      state = s;
      if (first) {
        seenAtLoad = s.seen || 0;
        buildStatic();
        api('seen', { json: {} }).catch(function () {});
      }
      render();
    }, function (e) {
      if (e.status === 401) showGate(); else if (!state) showGate('Не получилось загрузить: ' + e.message);
    });
  }

  // ---------- static parts ----------
  function buildStatic() {
    $('#gate').hidden = true;
    $('#main').hidden = false;
    var who = $('#who');
    who.hidden = false;
    who.textContent = state.me.name;
    $('#logout').hidden = false;
    $('#logout').onclick = function () { api('logout', { json: {} }).then(function () { location.reload(); }); };

    var box = $('#cases');
    CASES.forEach(function (c, i) {
      var n = $('#tpl-case').content.firstElementChild.cloneNode(true);
      n.id = 'case-' + c.id;
      $('.num', n).textContent = String(i + 1);
      $('.title', n).textContent = c.title;
      var a = $('.open', n); a.href = c.url;
      a.textContent = c.url.replace('https://', '') + ' ↗';
      var ul = $('.checks', n);
      c.checks.forEach(function (t) { ul.appendChild(el('li', null, t)); });
      $('.thread', n).setAttribute('data-thread', c.id);
      box.appendChild(n);
    });

    var d = state.device || {};
    $('#dev-model').value = d.model || '';
    $('#dev-ios').value = d.ios || '';
    $('#dev-save').onclick = function () {
      var b = this; b.disabled = true;
      api('device', { json: { model: $('#dev-model').value, ios: $('#dev-ios').value } })
        .then(function (r) { state.device = r; renderDevice(); flash(b, 'Сохранено'); })
        .catch(function (e) { alert('Не сохранилось: ' + e.message); })
        .then(function () { b.disabled = false; });
    };

    document.querySelectorAll('.thread').forEach(function (t) { buildComposer(t); });
  }

  function flash(btn, text) {
    var old = btn.textContent; btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1500);
  }

  // ---------- render ----------
  function render() {
    renderDevice();
    CASES.forEach(renderMarks);
    renderProgress();
    document.querySelectorAll('.thread').forEach(renderThread);
  }

  function renderDevice() {
    var d = state.device || {};
    var hint = $('#dev-hint');
    if (d.t) hint.textContent = 'Записано ' + fmtTime(d.t) + (d.ua ? ' · ' + d.ua : '');
    else hint.textContent = 'Например: iPhone 13, iOS 17.5 (Настройки → Основные → Об этом устройстве).';
  }

  function mark(caseId, br) { return (state.status || {})[caseId + ':' + br] || null; }

  function renderMarks(c) {
    var box = $('#case-' + c.id + ' .marks');
    box.textContent = '';
    BROWSERS.forEach(function (b) {
      var row = el('div', 'mark-row');
      row.appendChild(el('span', 'br', b.name));
      var cur = mark(c.id, b.id);
      MARKS.forEach(function (m) {
        var btn = el('button', 'mark mark-' + m.id + (cur && cur.status === m.id ? ' on' : ''), m.name);
        btn.type = 'button';
        btn.onclick = function () {
          var next = cur && cur.status === m.id ? 'none' : m.id;
          api('status', { json: { case: c.id, browser: b.id, status: next } }).then(function (r) {
            state.status = state.status || {};
            state.status[c.id + ':' + b.id] = r;
            renderMarks(c); renderProgress();
            if (next === 'bad') {
              var ta = $('#case-' + c.id + ' textarea');
              if (ta && !ta.value) { ta.value = b.name + ': '; ta.focus(); }
            }
          }).catch(function (e) { alert('Не сохранилось: ' + e.message); });
        };
        row.appendChild(btn);
      });
      if (cur && cur.status !== 'none') row.appendChild(el('span', 'muted small', userName(cur.by) + ', ' + fmtTime(cur.t)));
      box.appendChild(row);
    });
    var sec = $('#case-' + c.id);
    var st = BROWSERS.map(function (b) { var m = mark(c.id, b.id); return m ? m.status : 'none'; });
    sec.classList.toggle('is-bad', st.indexOf('bad') >= 0);
    sec.classList.toggle('is-ok', st.every(function (s) { return s === 'ok'; }));
  }

  function renderProgress() {
    var total = CASES.length * BROWSERS.length, done = 0, bad = 0;
    CASES.forEach(function (c) { BROWSERS.forEach(function (b) {
      var m = mark(c.id, b.id);
      if (m && m.status !== 'none') done++;
      if (m && m.status === 'bad') bad++;
    }); });
    var p = $('#progress');
    p.textContent = '';
    var bar = el('div', 'bar'); var fill = el('i'); fill.style.width = Math.round(done / total * 100) + '%';
    bar.appendChild(fill); p.appendChild(bar);
    p.appendChild(el('span', 'small', 'Отмечено ' + done + ' из ' + total + (bad ? ' · проблем: ' + bad : '')));
  }

  function postsOf(thread) { return (state.posts || []).filter(function (p) { return p.thread === thread; }); }

  function renderThread(box) {
    var thread = box.getAttribute('data-thread');
    var list = $('.posts', box);
    var posts = postsOf(thread);
    var sig = posts.map(function (p) { return p.id; }).join(',');
    if (list.getAttribute('data-sig') === sig) return;
    list.setAttribute('data-sig', sig);
    list.textContent = '';
    var byId = {};
    (state.posts || []).forEach(function (p) { byId[p.id] = p; });
    if (!posts.length) list.appendChild(el('p', 'muted small empty', 'Пока пусто.'));
    posts.forEach(function (p) { list.appendChild(renderPost(p, byId, thread)); });
  }

  function renderPost(p, byId, thread) {
    var mine = p.author === state.me.id;
    var n = el('div', 'post' + (mine ? ' mine' : '') + (!mine && p.t > seenAtLoad ? ' fresh' : ''));
    n.id = 'p-' + p.id;
    var head = el('div', 'post-head');
    head.appendChild(el('b', null, userName(p.author)));
    head.appendChild(el('span', 'muted', fmtTime(p.t)));
    n.appendChild(head);
    if (p.reply && byId[p.reply]) {
      var q = byId[p.reply];
      var quote = el('a', 'quote', userName(q.author) + ': ' + (q.text || '[вложение]').slice(0, 120));
      quote.href = '#p-' + q.id;
      n.appendChild(quote);
    }
    if (p.text) n.appendChild(el('div', 'post-text', p.text));
    if (p.files && p.files.length) {
      var fl = el('div', 'files');
      p.files.forEach(function (f) {
        var src = 'api.php?a=file&f=' + encodeURIComponent(f.f);
        if (f.type.indexOf('image/') === 0) {
          var a = el('a'); a.href = src; a.target = '_blank';
          var img = el('img'); img.src = src; img.alt = f.name; img.loading = 'lazy';
          a.appendChild(img); fl.appendChild(a);
        } else {
          var v = el('video'); v.src = src; v.controls = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
          fl.appendChild(v);
        }
      });
      n.appendChild(fl);
    }
    var act = el('div', 'post-act');
    var rb = el('button', 'link', 'Ответить'); rb.type = 'button';
    rb.onclick = function () { setReply(thread, p); };
    act.appendChild(rb);
    if (mine) {
      var db = el('button', 'link danger', 'Удалить'); db.type = 'button';
      db.onclick = function () {
        if (!confirm('Удалить сообщение?')) return;
        api('delete', { json: { id: p.id } }).then(load).catch(function (e) { alert(e.message); });
      };
      act.appendChild(db);
    }
    n.appendChild(act);
    return n;
  }

  // ---------- composer ----------
  function buildComposer(box) {
    var thread = box.getAttribute('data-thread');
    drafts[thread] = { files: [], reply: null };
    box.appendChild(el('div', 'posts'));
    var form = el('form', 'composer');
    var rep = el('div', 'replying'); rep.hidden = true;
    var ta = el('textarea'); ta.rows = 2; ta.placeholder = 'Комментарий, можно со скрином или видео…'; ta.maxLength = 5000;
    var row = el('div', 'composer-row');
    var pick = el('label', 'btn ghost', '📎 Скрин');
    var inp = el('input'); inp.type = 'file'; inp.accept = 'image/*,video/*'; inp.multiple = true; inp.hidden = true;
    pick.appendChild(inp);
    var send = el('button', 'btn primary', 'Отправить'); send.type = 'submit';
    var chips = el('div', 'chips');
    row.appendChild(pick); row.appendChild(send);
    form.appendChild(rep); form.appendChild(ta); form.appendChild(chips); form.appendChild(row);
    box.appendChild(form);

    inp.onchange = function () {
      var d = drafts[thread];
      Array.prototype.forEach.call(inp.files, function (f) { d.files.push(f); });
      inp.value = '';
      renderChips(thread, chips);
    };
    form.onsubmit = function (ev) {
      ev.preventDefault();
      var d = drafts[thread];
      var text = ta.value.trim();
      if (!text && !d.files.length) return;
      var max = state.maxUpload || 0;
      var sum = d.files.reduce(function (s, f) { return s + f.size; }, 0);
      if (max && sum > max * 0.95) { alert('Вложения весят ' + fmtSize(sum) + ', сервер принимает до ' + fmtSize(max) + ' за раз. Отправьте по одному или обрежьте видео.'); return; }
      var fd = new FormData();
      fd.append('thread', thread); fd.append('text', text);
      if (d.reply) fd.append('reply', d.reply.id);
      d.files.forEach(function (f) { fd.append('files[]', f, f.name); });
      send.disabled = true; send.textContent = d.files.length ? 'Загружаю…' : 'Отправляю…';
      busy = true;
      api('post', { form: fd }).then(function () {
        ta.value = ''; d.files = []; d.reply = null; rep.hidden = true;
        renderChips(thread, chips);
        return load();
      }).catch(function (e) {
        alert(e.status === 413 ? 'Файл слишком большой для сервера. Попробуйте покороче видео или скрин.' : 'Не отправилось: ' + e.message);
      }).then(function () { send.disabled = false; send.textContent = 'Отправить'; busy = false; });
    };
  }

  function renderChips(thread, chips) {
    chips.textContent = '';
    drafts[thread].files.forEach(function (f, i) {
      var c = el('span', 'chip', (f.type.indexOf('video') === 0 ? '🎬 ' : '🖼 ') + fmtSize(f.size));
      var x = el('button', 'link', '×'); x.type = 'button';
      x.onclick = function () { drafts[thread].files.splice(i, 1); renderChips(thread, chips); };
      c.appendChild(x); chips.appendChild(c);
    });
  }

  function setReply(thread, p) {
    var box = document.querySelector('.thread[data-thread="' + thread + '"]');
    var rep = $('.replying', box);
    drafts[thread].reply = p;
    rep.hidden = false; rep.textContent = '';
    rep.appendChild(el('span', null, '↪ ' + userName(p.author) + ': ' + (p.text || '[вложение]').slice(0, 80)));
    var x = el('button', 'link', '×'); x.type = 'button';
    x.onclick = function () { drafts[thread].reply = null; rep.hidden = true; };
    rep.appendChild(x);
    $('textarea', box).focus();
  }

  // ---------- live updates ----------
  setInterval(function () {
    if (!state || busy || document.hidden) return;
    var active = document.activeElement;
    load().then(function () { if (active && active.focus && document.activeElement !== active) active.focus(); });
  }, 10000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && state) load(); });

  boot();
})();
