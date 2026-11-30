/* Chuleta Verbal — движок упражнений v1.0
   Одно упражнение = один объект данных. CV.mount(id, data) рисует его в <div id="...">.
   Разметка в текстах:
     **forma**            — выделенная форма (изучаемое время)
     [[es|ru]]            — перевод при наведении / касании
     {{ans1/ans2|hint|why}} — пропуск: варианты ответа через «/», подсказка (inf.), пояснение
*/
(function () {
  if (window.CV && window.CV.version) return;
  var CV = (window.CV = { version: '1.0', all: {} });

  /* ---------- утилиты ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[’`´]/g, "'")
      .replace(/[.,;:!?¡¿«»"“”()…—–]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function plain(s) {
    return norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  // 'ok' | 'tilde' | 'bad' | 'empty'
  function compare(user, answers) {
    var u = norm(user);
    if (!u) return 'empty';
    for (var i = 0; i < answers.length; i++) if (norm(answers[i]) === u) return 'ok';
    var p = plain(user);
    for (var j = 0; j < answers.length; j++) if (plain(answers[j]) === p) return 'tilde';
    return 'bad';
  }
  CV.compare = compare;
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }

  /* ---------- разметка ---------- */
  // ctx.gap(spec, index) -> html
  function md(text, ctx) {
    var gaps = [];
    var s = String(text == null ? '' : text).replace(/\{\{([\s\S]+?)\}\}/g, function (m, inner) {
      gaps.push(inner);
      return '\u0000G' + (gaps.length - 1) + '\u0000';
    });
    s = esc(s).replace(/&lt;(\/?)(b|i|u|br)&gt;/g, '<$1$2>');
    s = s.replace(/\[\[([\s\S]+?)\|([\s\S]+?)\]\]/g, function (m, es, ru) {
      return '<span class="cv-tip" tabindex="0" data-tip="' + ru.replace(/"/g, '&quot;') + '">' + es + '</span>';
    });
    s = s.replace(/\*\*([\s\S]+?)\*\*/g, '<b class="cv-focus">$1</b>');
    s = s.replace(/\n/g, '<br>');
    s = s.replace(/\u0000G(\d+)\u0000/g, function (m, i) {
      return ctx && ctx.gap ? ctx.gap(parseGap(gaps[+i])) : esc(gaps[+i]);
    });
    return s;
  }
  function parseGap(inner) {
    var parts = inner.split('|');
    if (parts[0].indexOf('~') >= 0) {
      var opts = parts[0].split('~').map(function (x) { return x.trim(); });
      return {
        select: true,
        opts: opts.map(function (o) { return o.replace(/^\*/, ''); }),
        answers: opts.filter(function (o) { return o.charAt(0) === '*'; }).map(function (o) { return o.slice(1); }),
        hint: (parts[1] || '').trim(),
        why: (parts.slice(2).join('|') || '').trim()
      };
    }
    return {
      answers: parts[0].split('/').map(function (x) { return x.trim(); }).filter(Boolean),
      hint: (parts[1] || '').trim(),
      why: (parts.slice(2).join('|') || '').trim()
    };
  }
  CV.md = md;

  /* ---------- всплывающий перевод ---------- */
  var tipbox = null, tipOwner = null;
  function showTip(t) {
    if (!tipbox) { tipbox = el('div', 'cv-tipbox'); document.body.appendChild(tipbox); }
    tipOwner = t;
    tipbox.textContent = t.getAttribute('data-tip');
    tipbox.classList.add('cv-show');
    var r = t.getBoundingClientRect();
    var bw = tipbox.offsetWidth, bh = tipbox.offsetHeight;
    var left = r.left + r.width / 2 - bw / 2 + window.scrollX;
    left = Math.max(window.scrollX + 8, Math.min(left, window.scrollX + document.documentElement.clientWidth - bw - 8));
    var top = r.top + window.scrollY - bh - 10;
    if (r.top - bh - 10 < 0) top = r.bottom + window.scrollY + 10;
    tipbox.style.left = left + 'px';
    tipbox.style.top = top + 'px';
  }
  function hideTip() {
    if (tipbox) tipbox.classList.remove('cv-show');
    if (tipOwner) tipOwner.classList.remove('cv-on');
    tipOwner = null;
  }
  function bindTips(root) {
    root.querySelectorAll('.cv-tip').forEach(function (t) {
      t.addEventListener('mouseenter', function () { showTip(t); });
      t.addEventListener('mouseleave', hideTip);
      t.addEventListener('focus', function () { showTip(t); });
      t.addEventListener('blur', hideTip);
      t.addEventListener('click', function (e) {
        e.stopPropagation();
        if (tipOwner === t && t.classList.contains('cv-on')) { hideTip(); return; }
        showTip(t); t.classList.add('cv-on');
      });
    });
  }
  document.addEventListener('click', hideTip);
  window.addEventListener('scroll', function () { if (tipOwner && !tipOwner.classList.contains('cv-on')) hideTip(); }, { passive: true });

  /* ---------- общий каркас ---------- */
  var KIND = {
    input: 'Input', comprension: 'Comprensión', formas: 'Formas', uso: 'Uso',
    guiada: 'Práctica guiada', mnemo: 'Mnemo', libre: 'Práctica libre', errores: 'Detector de errores'
  };
  function frame(root, d) {
    root.innerHTML = '';
    root.classList.add('cv-ex');
    var meta = el('div', 'cv-meta');
    if (d.section) meta.appendChild(el('span', 'cv-tag cv-tag-dark', esc(d.section)));
    if (d.kind) meta.appendChild(el('span', 'cv-tag', esc(KIND[d.kind] || d.kind)));
    if (d.level) meta.appendChild(el('span', 'cv-tag', esc(d.level)));
    root.appendChild(meta);
    root.appendChild(el('h2', 'cv-title', md(d.title)));
    if (d.how || d.example) {
      var ins = el('div', 'cv-instr');
      if (d.how) ins.appendChild(el('div', 'cv-instr-how', '<b>Что делать:</b> ' + md(d.how)));
      if (d.example) ins.appendChild(el('div', 'cv-instr-ex', '<b class="cv-lbl">Пример:</b> ' + md(d.example)));
      root.appendChild(ins);
    }
    if (d.context) root.appendChild(el('div', 'cv-context', md(d.context)));
    var body = el('div', 'cv-body');
    root.appendChild(body);
    return body;
  }
  function controls(root, d, api) {
    var bar = el('div', 'cv-bar');
    var b1 = el('button', 'cv-btn cv-btn-check', '✅ Проверить мои ответы');
    var b2 = el('button', 'cv-btn cv-btn-show', '👁️ Показать ответы и пояснения');
    var b3 = el('button', 'cv-btn cv-btn-reset', '🔄 Начать заново');
    [b1, b2, b3].forEach(function (b) { b.type = 'button'; bar.appendChild(b); });
    root.appendChild(bar);
    var score = el('div', 'cv-score');
    root.appendChild(score);
    var key = 'cv:progress:' + d.id;
    var revealed = false;
    b1.onclick = function () {
      var r = api.check();
      var pct = r.total ? Math.round((r.ok / r.total) * 100) : 0;
      var prev = store(key) || { best: 0, attempts: 0 };
      var rec = prev;
      if (!revealed) {
        rec = { last: pct, best: Math.max(prev.best || 0, pct), attempts: (prev.attempts || 0) + 1, ts: Date.now() };
        store(key, rec);
      }
      var msg = '📊 Результат: <b>' + r.ok + '</b> из <b>' + r.total + '</b> (' + pct + '%)';
      if (r.tilde) msg += '<small class="cv-tnote2">Ещё ' + r.tilde + ' ' + plural(r.tilde, 'ответ верный', 'ответа верные', 'ответов верные') + ' по форме, но без тильды или ñ — такие ответы не засчитываются.</small>';
      if (r.extra) msg += '<small>' + r.extra + '</small>';
      if (revealed) msg += '<small>Ответы уже были открыты, поэтому эта попытка не идёт в прогресс. Нажмите «Начать заново» — и вперёд, по памяти.</small>';
      else msg += '<small>' + (pct === 100 ? '¡Perfecto! 🎉 ' : pct >= 80 ? '¡Muy bien! Почти идеально. ' : 'Посмотрите пояснения и попробуйте ещё раз. ') + 'Лучший результат: ' + (rec.best || 0) + '%.</small>';
      score.innerHTML = msg;
      score.style.display = 'block';
      score.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    b2.onclick = function () {
      revealed = true;
      api.show();
      score.innerHTML = '🔑 Правильные ответы и пояснения открыты. Прочитайте пояснения — и нажмите «Начать заново», чтобы закрепить.';
      score.style.display = 'block';
    };
    b3.onclick = function () {
      revealed = false;
      api.reset();
      score.style.display = 'none';
      score.innerHTML = '';
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
  function plural(n, a, b, c) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return a;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return b;
    return c;
  }

  /* ---------- пропуски (общая механика) ---------- */
  function GapSet() { this.list = []; }
  GapSet.prototype.html = function (g) {
    var i = this.list.length;
    this.list.push(g);
    if (g.select) {
      var o = '<option value="">' + esc(g.opts.join(' / ')) + '</option>';
      g.opts.forEach(function (x) { o += '<option value="' + esc(x) + '">' + esc(x) + '</option>'; });
      return '<span class="cv-gap" data-g="' + i + '"><span class="cv-gaprow"><sup class="cv-num">' + (i + 1) + '</sup>' +
        '<select class="cv-in" aria-label="выбор ' + (i + 1) + '">' + o + '</select>' +
        (g.hint ? '<span class="cv-hint">' + esc(g.hint) + '</span>' : '') + '</span><span class="cv-key"></span></span>';
    }
    var w = Math.max(5, Math.max.apply(null, g.answers.map(function (a) { return a.length; })) + 3);
    return '<span class="cv-gap" data-g="' + i + '"><span class="cv-gaprow">' +
      '<sup class="cv-num">' + (i + 1) + '</sup>' +
      '<input class="cv-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:' + w + 'ch" aria-label="пропуск ' + (i + 1) + '">' +
      (g.hint ? '<span class="cv-hint">' + esc(g.hint) + '</span>' : '') +
      '</span><span class="cv-key"></span></span>';
  };
  GapSet.prototype.bind = function (root) {
    this.nodes = Array.prototype.slice.call(root.querySelectorAll('.cv-gap'));
  };
  GapSet.prototype.check = function () {
    var self = this, ok = 0, tilde = 0;
    this.nodes.forEach(function (n) {
      var g = self.list[+n.getAttribute('data-g')];
      var inp = n.querySelector('.cv-in'), key = n.querySelector('.cv-key');
      inp.classList.remove('is-ok', 'is-bad', 'is-tilde');
      key.classList.remove('cv-tilde-key');
      var r = g.select ? (!inp.value ? 'empty' : g.answers.indexOf(inp.value) >= 0 ? 'ok' : 'bad') : compare(inp.value, g.answers);
      if (r === 'ok') { inp.classList.add('is-ok'); key.style.display = 'none'; ok++; }
      else if (r === 'tilde') {
        inp.classList.add('is-tilde'); tilde++;
        key.textContent = 'форма верная, нужна тильда: ' + g.answers[0];
        key.classList.add('cv-tilde-key'); key.style.display = 'block';
      } else { inp.classList.add('is-bad'); key.textContent = g.answers[0]; key.style.display = 'block'; }
    });
    return { ok: ok, tilde: tilde, total: this.nodes.length };
  };
  GapSet.prototype.show = function () {
    var self = this;
    this.nodes.forEach(function (n) {
      var g = self.list[+n.getAttribute('data-g')];
      var inp = n.querySelector('.cv-in');
      inp.value = g.answers[0];
      inp.classList.remove('is-bad', 'is-tilde'); inp.classList.add('is-ok');
      n.querySelector('.cv-key').style.display = 'none';
    });
  };
  GapSet.prototype.reset = function () {
    this.nodes.forEach(function (n) {
      var inp = n.querySelector('.cv-in');
      inp.value = ''; inp.classList.remove('is-ok', 'is-bad', 'is-tilde');
      var k = n.querySelector('.cv-key'); k.style.display = 'none'; k.textContent = '';
    });
  };
  GapSet.prototype.whyList = function (title) {
    var box = el('div', 'cv-whylist');
    var h = '<h4>' + (title || '💡 Почему так') + '</h4><ol>';
    this.list.forEach(function (g) {
      h += '<li><b>' + esc(g.answers.join(' / ')) + '</b>' + (g.why ? ' — ' + md(g.why) : '') + '</li>';
    });
    box.innerHTML = h + '</ol>';
    return box;
  };

  function renderLines(lines, ctx) {
    var h = '', alt = {}, n = 0;
    (lines || []).forEach(function (L) {
      if (typeof L === 'string') { h += '<p class="cv-p">' + md(L, ctx) + '</p>'; return; }
      if (L.h) { h += '<div class="cv-h3">' + md(L.h, ctx) + '</div>'; return; }
      if (L.stage) { h += '<p class="cv-p cv-stage">' + md(L.stage, ctx) + '</p>'; return; }
      if (L.sp && L.think) {
        h += '<div class="cv-line cv-think"><span class="cv-sp">💭 ' + esc(L.sp) + ' <span class="cv-thinklbl">(piensa)</span>:</span>' + md(L.t, ctx) + '</div>';
        return;
      }
      if (L.sp) {
        if (!(L.sp in alt)) alt[L.sp] = n++ % 2 === 1;
        h += '<div class="cv-line' + (alt[L.sp] ? ' cv-alt' : '') + '"><span class="cv-sp">' + esc(L.sp) + ':</span>' +
          (L.dir ? '<span class="cv-stage">(' + md(L.dir, ctx) + ')</span> ' : '') + md(L.t, ctx) + '</div>';
        return;
      }
      h += '<p class="cv-p">' + md(L.t, ctx) + '</p>';
    });
    return h;
  }

  /* ---------- типы упражнений ---------- */
  var T = {};

  T.reading = function (root, d) {
    var body = frame(root, d);
    var box = el('div', 'cv-text', renderLines(d.lines));
    body.appendChild(box);
    if (d.after) body.appendChild(el('div', 'cv-context', md(d.after)));
    return null;
  };

  T.gaps = function (root, d) {
    var body = frame(root, d);
    var gs = new GapSet();
    var box = el('div', 'cv-text', renderLines(d.lines, { gap: function (g) { return gs.html(g); } }));
    body.appendChild(box);
    gs.bind(box);
    var why = gs.whyList(d.whyTitle);
    body.appendChild(why);
    return {
      check: function () { return gs.check(); },
      show: function () { gs.show(); why.classList.add('cv-vis'); },
      reset: function () { gs.reset(); why.classList.remove('cv-vis'); }
    };
  };

  // Таблица спряжения. random: true — «подсказочные» формы выбираются случайно
  // и меняются при каждом «Начать заново»; у соседних карточек они не совпадают.
  T.table = function (root, d) {
    var body = frame(root, d);
    var persons = d.persons || ['yo', 'tú', 'él / ella / usted', 'nosotros / nosotras', 'vosotros / vosotras', 'ellos / ellas / ustedes'];
    var holder = el('div');
    body.appendChild(holder);
    var whys = [];
    d.verbs.forEach(function (v) { if (v.why) whys.push('<li><b>' + esc(v.inf) + '</b> — ' + md(v.why) + '</li>'); });
    var why = el('div', 'cv-whylist', '<h4>💡 Почему так</h4><ol>' + whys.join('') + '</ol>');
    body.appendChild(why);
    var gs;
    function pick() {
      var out = [], prev = [];
      d.verbs.forEach(function (v) {
        if (!d.random) { out.push(v.given || []); return; }
        var k = v.givenCount || d.givenCount || 1, pool = [], chosen = [];
        for (var i = 0; i < v.forms.length; i++) if (prev.indexOf(i) < 0) pool.push(i);
        while (chosen.length < k && pool.length) chosen.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        out.push(chosen); prev = chosen;
      });
      return out;
    }
    function render() {
      gs = new GapSet();
      var givens = pick();
      var grid = el('div', 'cv-tgrid');
      d.verbs.forEach(function (v, vi) {
        var c = '<div class="cv-tcard"><h4>' + esc(v.inf) + '</h4>' + (v.note ? '<div class="cv-tnote">' + md(v.note) + '</div>' : '');
        v.forms.forEach(function (f, i) {
          var given = givens[vi].indexOf(i) >= 0;
          var boot = v.boot && v.boot.indexOf(i) >= 0;
          c += '<div class="cv-trow' + (boot ? ' cv-boot' : '') + '"><span class="cv-p1">' + esc(persons[i]) + '</span>' +
            (given ? '<span class="cv-given">' + esc(f.split('/')[0]) + '</span>' : gs.html({ answers: f.split('/'), hint: '', why: '' })) + '</div>';
        });
        grid.insertAdjacentHTML('beforeend', c + '</div>');
      });
      holder.innerHTML = '';
      holder.appendChild(grid);
      gs.bind(grid);
    }
    render();
    return {
      check: function () { return gs.check(); },
      show: function () { gs.show(); why.classList.add('cv-vis'); },
      reset: function () { render(); why.classList.remove('cv-vis'); }
    };
  };

  // choice: один правильный; classify: то же, но варианты общие и в выпадающем списке
  T.choice = function (root, d) {
    var body = frame(root, d);
    var items = [];
    d.items.forEach(function (it, idx) {
      var opts = it.opts || d.opts;
      var card = el('div', 'cv-item');
      var blank = '<span class="cv-blank">…</span>';
      var q = md(it.t).replace('___', blank);
      if (q.indexOf('cv-blank') < 0 && !d.select) q += '';
      card.innerHTML = '<div class="cv-q"><span class="cv-n">' + (idx + 1) + '.</span>' + q + '</div>';
      var state = { sel: -1, opts: opts, a: it.a, card: card };
      if (d.select) {
        var s = '<select class="cv-in"><option value="-1">— выберите —</option>';
        opts.forEach(function (o, i) { s += '<option value="' + i + '">' + esc(o) + '</option>'; });
        var wrap = el('div', 'cv-opts', s + '</select>');
        card.appendChild(wrap);
        state.selEl = wrap.querySelector('select');
        state.selEl.onchange = function () { state.sel = +state.selEl.value; };
      } else {
        var ow = el('div', 'cv-opts');
        opts.forEach(function (o, i) {
          var b = el('button', 'cv-opt', md(o)); b.type = 'button';
          b.onclick = function () {
            state.sel = i;
            ow.querySelectorAll('.cv-opt').forEach(function (x) { x.classList.remove('cv-sel', 'cv-right', 'cv-wrongsel'); });
            b.classList.add('cv-sel');
            var bl = card.querySelector('.cv-blank'); if (bl) bl.innerHTML = md(o);
          };
          ow.appendChild(b);
        });
        card.appendChild(ow);
        state.btns = ow;
      }
      var why = el('div', 'cv-why', '💡 ' + md(it.why || ''));
      card.appendChild(why);
      state.why = why;
      body.appendChild(card);
      items.push(state);
    });
    function mark(st, reveal) {
      st.card.classList.remove('is-ok', 'is-bad');
      if (st.btns) {
        st.btns.querySelectorAll('.cv-opt').forEach(function (b, i) {
          b.classList.remove('cv-right', 'cv-wrongsel');
          if (i === st.a && (reveal || st.sel === st.a)) b.classList.add('cv-right');
          if (i === st.sel && st.sel !== st.a) b.classList.add('cv-wrongsel');
        });
      }
    }
    return {
      check: function () {
        var ok = 0;
        items.forEach(function (st) {
          mark(st, false);
          if (st.sel === st.a) { ok++; st.card.classList.add('is-ok'); } else st.card.classList.add('is-bad');
        });
        return { ok: ok, total: items.length };
      },
      show: function () {
        items.forEach(function (st) {
          if (st.selEl) { st.selEl.value = st.a; }
          st.sel = st.a; st.card.classList.remove('is-bad'); mark(st, true);
          var bl = st.card.querySelector('.cv-blank'); if (bl) bl.innerHTML = md(st.opts[st.a]);
          st.why.classList.add('cv-vis');
        });
      },
      reset: function () {
        items.forEach(function (st) {
          st.sel = -1; st.card.classList.remove('is-ok', 'is-bad');
          if (st.selEl) st.selEl.value = -1;
          if (st.btns) st.btns.querySelectorAll('.cv-opt').forEach(function (b) { b.classList.remove('cv-sel', 'cv-right', 'cv-wrongsel'); });
          var bl = st.card.querySelector('.cv-blank'); if (bl) bl.innerHTML = '…';
          st.why.classList.remove('cv-vis');
        });
      }
    };
  };
  T.classify = function (root, d) { d.select = true; return T.choice(root, d); };

  T.truefalse = function (root, d) {
    d.opts = d.labels || ['✔️ Verdadero', '✖️ Falso'];
    d.items = d.items.map(function (it) { return { t: it.t, a: it.a ? 0 : 1, why: it.why }; });
    return T.choice(root, d);
  };

  T.multi = function (root, d) {
    var body = frame(root, d);
    var items = [];
    d.items.forEach(function (it, idx) {
      var card = el('div', 'cv-item');
      card.innerHTML = '<div class="cv-q"><span class="cv-n">' + (idx + 1) + '.</span>' + md(it.t) + '</div>';
      var ow = el('div', 'cv-opts');
      var st = { sel: {}, a: it.a, card: card, ow: ow };
      it.opts.forEach(function (o, i) {
        var b = el('button', 'cv-opt', '<span class="cv-box"></span>' + md(o)); b.type = 'button';
        b.onclick = function () { st.sel[i] = !st.sel[i]; b.classList.toggle('cv-sel', !!st.sel[i]); b.classList.remove('cv-right', 'cv-wrongsel'); };
        ow.appendChild(b);
      });
      card.appendChild(ow);
      st.why = el('div', 'cv-why', '💡 ' + md(it.why || ''));
      card.appendChild(st.why);
      body.appendChild(card);
      items.push(st);
    });
    function good(st) {
      var n = st.ow.children.length;
      for (var i = 0; i < n; i++) if (!!st.sel[i] !== (st.a.indexOf(i) >= 0)) return false;
      return true;
    }
    function paint(st, reveal) {
      Array.prototype.forEach.call(st.ow.children, function (b, i) {
        b.classList.remove('cv-right', 'cv-wrongsel');
        var right = st.a.indexOf(i) >= 0;
        if (right && (reveal || st.sel[i])) b.classList.add('cv-right');
        if (!right && st.sel[i]) b.classList.add('cv-wrongsel');
      });
    }
    return {
      check: function () {
        var ok = 0;
        items.forEach(function (st) {
          st.card.classList.remove('is-ok', 'is-bad');
          paint(st, false);
          if (good(st)) { ok++; st.card.classList.add('is-ok'); } else st.card.classList.add('is-bad');
        });
        return { ok: ok, total: items.length, extra: 'Пункт засчитывается, только если отмечены все верные варианты и ни одного лишнего.' };
      },
      show: function () {
        items.forEach(function (st) {
          st.sel = {}; st.a.forEach(function (i) { st.sel[i] = true; });
          st.card.classList.remove('is-bad');
          Array.prototype.forEach.call(st.ow.children, function (b, i) { b.classList.toggle('cv-sel', !!st.sel[i]); });
          paint(st, true); st.why.classList.add('cv-vis');
        });
      },
      reset: function () {
        items.forEach(function (st) {
          st.sel = {}; st.card.classList.remove('is-ok', 'is-bad'); st.why.classList.remove('cv-vis');
          Array.prototype.forEach.call(st.ow.children, function (b) { b.classList.remove('cv-sel', 'cv-right', 'cv-wrongsel'); });
        });
      }
    };
  };

  // Детектор ошибок: в тексте ошибки размечены <<неверно||верно1/верно2||почему>>
  T.errors = function (root, d) {
    var body = frame(root, d);
    var errs = [];
    var tokens = [];
    String(d.text).split(/(<<[\s\S]+?>>)/).forEach(function (chunk) {
      var m = chunk.match(/^<<([\s\S]+?)\|\|([\s\S]+?)\|\|([\s\S]*?)>>$/);
      if (m) {
        errs.push({ bad: m[1], answers: m[2].split('/').map(function (x) { return x.trim(); }), why: m[3] });
        tokens.push({ w: m[1], err: errs.length - 1 });
      } else {
        chunk.split(/(\s+)/).forEach(function (t) { if (t) tokens.push({ w: t, space: /^\s+$/.test(t) }); });
      }
    });
    var tb = el('div', 'cv-errtext');
    var h = '';
    tokens.forEach(function (t, i) {
      if (t.space) { h += t.w.indexOf('\n') >= 0 ? '<br><br>' : ' '; return; }
      h += '<span class="cv-w" data-t="' + i + '">' + esc(t.w) + '</span>';
    });
    tb.innerHTML = h;
    body.appendChild(tb);
    var cards = el('div', 'cv-cards');
    var empty = el('div', 'cv-empty', 'Нажмите на слово с ошибкой — здесь появится поле для исправления.');
    cards.appendChild(empty);
    body.appendChild(cards);
    var sel = {}; // tokenIndex -> {card,input}
    function clean(w) { return w.replace(/^[¡¿«"(—]+|[.,;:!?»")—]+$/g, ''); }
    function toggle(i) {
      var span = tb.querySelector('[data-t="' + i + '"]');
      if (sel[i]) { sel[i].card.remove(); delete sel[i]; span.className = 'cv-w'; }
      else {
        span.className = 'cv-w cv-wsel';
        var c = el('div', 'cv-ecard', '<span>Было: <span class="cv-bad">' + esc(clean(tokens[i].w)) + '</span></span>' +
          '<input class="cv-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="как правильно…">' +
          '<button type="button" class="cv-x">✖ убрать</button><div class="cv-why"></div>');
        c.querySelector('.cv-x').onclick = function () { toggle(i); };
        cards.appendChild(c);
        sel[i] = { card: c, input: c.querySelector('input') };
        c.querySelector('input').focus();
      }
      empty.style.display = Object.keys(sel).length ? 'none' : 'block';
    }
    tb.querySelectorAll('.cv-w').forEach(function (s) {
      s.addEventListener('click', function () { toggle(+s.getAttribute('data-t')); });
    });
    var whyAll = el('div', 'cv-whylist', '<h4>💡 Все ошибки текста</h4><ol>' + errs.map(function (e) {
      return '<li><span style="text-decoration:line-through;color:#b91c1c">' + esc(e.bad) + '</span> → <b>' + esc(e.answers.join(' / ')) + '</b> — ' + md(e.why) + '</li>';
    }).join('') + '</ol>');
    body.appendChild(whyAll);
    return {
      check: function () {
        var ok = 0, tilde = 0, found = 0, falses = 0;
        Object.keys(sel).forEach(function (k) {
          var i = +k, t = tokens[i], s = sel[i], span = tb.querySelector('[data-t="' + i + '"]');
          var why = s.card.querySelector('.cv-why');
          s.input.classList.remove('is-ok', 'is-bad', 'is-tilde');
          if (t.err != null) {
            found++;
            var e = errs[t.err];
            span.className = 'cv-w cv-wfound';
            var r = compare(s.input.value, e.answers);
            if (r === 'ok') { ok++; s.input.classList.add('is-ok'); why.innerHTML = '✅ Верно! ' + md(e.why); }
            else if (r === 'tilde') { tilde++; s.input.classList.add('is-tilde'); why.innerHTML = '⚠️ Форма верная, нужна тильда: <b>' + esc(e.answers[0]) + '</b>'; }
            else { s.input.classList.add('is-bad'); why.innerHTML = r === 'empty' ? 'Ошибку вы нашли 👍 Теперь впишите исправление.' : 'Ошибку нашли верно, но исправление другое. Подсказка: подумайте, что здесь не так с формой.'; }
            why.classList.add('cv-vis');
          } else {
            falses++;
            span.className = 'cv-w cv-wfalse';
            why.innerHTML = 'ℹ️ Здесь ошибки нет — это слово стоит правильно.';
            why.classList.add('cv-vis');
          }
        });
        var extra = 'Найдено ошибок: ' + found + ' из ' + errs.length + '.' + (falses ? ' Лишних отметок: ' + falses + '.' : '');
        return { ok: ok, tilde: tilde, total: errs.length, extra: extra };
      },
      show: function () {
        tokens.forEach(function (t, i) {
          if (t.err == null) return;
          if (!sel[i]) toggle(i);
          var s = sel[i];
          s.input.value = errs[t.err].answers[0];
          s.input.classList.remove('is-bad', 'is-tilde'); s.input.classList.add('is-ok');
          tb.querySelector('[data-t="' + i + '"]').className = 'cv-w cv-wfound';
          var why = s.card.querySelector('.cv-why'); why.innerHTML = '💡 ' + md(errs[t.err].why); why.classList.add('cv-vis');
        });
        whyAll.classList.add('cv-vis');
      },
      reset: function () {
        Object.keys(sel).forEach(function (k) { sel[k].card.remove(); delete sel[k]; });
        tb.querySelectorAll('.cv-w').forEach(function (s) { s.className = 'cv-w'; });
        empty.style.display = 'block';
        whyAll.classList.remove('cv-vis');
      }
    };
  };

  // Мнемостих: сначала читаем целиком, потом прячем формы и вспоминаем
  T.verse = function (root, d) {
    var body = frame(root, d);
    var gs = new GapSet();
    var read = el('div', 'cv-verse', (d.lines || []).map(function (l) {
      return md(l.replace(/\{\{([\s\S]+?)\}\}/g, function (m, inner) { return '**' + parseGap(inner).answers[0] + '**'; }));
    }).join('<br>'));
    var quiz = el('div', 'cv-verse', (d.lines || []).map(function (l) { return md(l, { gap: function (g) { return gs.html(g); } }); }).join('<br>'));
    quiz.style.display = 'none';
    body.appendChild(read); body.appendChild(quiz);
    gs.bind(quiz);
    var tg = el('button', 'cv-toggle', '🙈 Спрятать формы и вспомнить'); tg.type = 'button';
    var hidden = false;
    function setMode(h) {
      hidden = h;
      read.style.display = h ? 'none' : 'block';
      quiz.style.display = h ? 'block' : 'none';
      tg.textContent = h ? '📖 Показать стих целиком' : '🙈 Спрятать формы и вспомнить';
    }
    tg.onclick = function () { setMode(!hidden); };
    body.appendChild(tg);
    if (d.note) body.appendChild(el('div', 'cv-vnote', md(d.note)));
    var why = gs.whyList('💡 Что запоминаем');
    body.appendChild(why);
    return {
      check: function () { setMode(true); return gs.check(); },
      show: function () { setMode(true); gs.show(); why.classList.add('cv-vis'); },
      reset: function () { gs.reset(); why.classList.remove('cv-vis'); setMode(false); }
    };
  };

  // Свободная практика: мягкая проверка — ищем в ответе нужные формы
  T.free = function (root, d) {
    var body = frame(root, d);
    var items = [];
    d.items.forEach(function (it, idx) {
      var card = el('div', 'cv-item');
      card.innerHTML = '<div class="cv-q"><span class="cv-n">' + (idx + 1) + '.</span>' + md(it.q) + '</div>' +
        (it.tip ? '<div class="cv-stage" style="margin:4px 0 8px">' + md(it.tip) + '</div>' : '') +
        '<textarea class="cv-in" placeholder="Escribe aquí…" spellcheck="false"></textarea>' +
        '<div class="cv-fb"></div><div class="cv-model"></div>';
      body.appendChild(card);
      items.push({ it: it, card: card, ta: card.querySelector('textarea'), fb: card.querySelector('.cv-fb'), model: card.querySelector('.cv-model') });
    });
    // Ловушки: {re, ok?, msg}. ok — правильные сочетания, которые сначала вырезаем из текста.
    function traps(text, list) {
      var t = ' ' + norm(text) + ' ', out = [];
      list.forEach(function (tr) {
        var tt = t;
        if (tr.ok) tt = tt.replace(new RegExp(tr.ok, 'gi'), ' # ');
        try { if (new RegExp(tr.re, 'i').test(tt) && !out.some(function (o) { return o.msg === tr.msg; })) out.push({ msg: tr.msg, soft: !!tr.soft }); } catch (e) {}
      });
      return out;
    }
    function find(text, forms) {
      var n = ' ' + norm(text) + ' ', p = ' ' + plain(text) + ' ';
      for (var i = 0; i < forms.length; i++) if (n.indexOf(' ' + norm(forms[i]) + ' ') >= 0) return { r: 'ok', f: forms[i] };
      for (var j = 0; j < forms.length; j++) if (p.indexOf(' ' + plain(forms[j]) + ' ') >= 0) return { r: 'tilde', f: forms[j] };
      return { r: 'bad', f: forms[0] };
    }
    return {
      check: function () {
        var ok = 0, tilde = 0;
        items.forEach(function (x) {
          x.card.classList.remove('is-ok', 'is-bad', 'is-tilde');
          var need = x.it.need || [];
          if (!norm(x.ta.value)) { x.fb.innerHTML = '<span class="cv-no">✏️ Напишите ответ — хотя бы одно предложение.</span>'; x.fb.classList.add('cv-vis'); x.card.classList.add('is-bad'); return; }
          var lines = [], all = true, anyT = false;
          need.forEach(function (grp) {
            var forms = grp.split('/');
            var fr = find(x.ta.value, forms), r = fr.r;
            if (r === 'ok') lines.push('<span class="cv-yes">✓ есть ' + esc(fr.f) + '</span>');
            else if (r === 'tilde') { anyT = true; all = false; lines.push('<span class="cv-mid">⚠️ ' + esc(fr.f) + ' — проверьте тильду</span>'); }
            else { all = false; lines.push('<span class="cv-no">✗ не вижу ' + esc(forms.join(' / ')) + '</span>'); }
          });
          var allHits = traps(x.ta.value, (x.it.traps || []).concat(d.traps || []));
          var hits = allHits.filter(function (h) { return !h.soft; });
          if (all && !hits.length) { ok++; x.card.classList.add('is-ok'); }
          else if (anyT && !hits.length) { tilde++; x.card.classList.add('is-tilde'); }
          else x.card.classList.add('is-bad');
          var trapHtml = allHits.map(function (h) {
            return h.soft ? '<div class="cv-mid" style="margin-top:6px">💡 ' + md(h.msg) + '</div>' : '<div class="cv-no" style="margin-top:6px">⚠️ ' + md(h.msg) + '</div>';
          }).join('');
          x.fb.innerHTML = lines.join(' · ') + trapHtml + '<br><span class="cv-stage">Автопроверка ищет нужные формы и типичные ошибки. Всё остальное (лексику, артикли, согласование) сверьте с примером ответа.</span>';
          x.fb.classList.add('cv-vis');
        });
        return { ok: ok, tilde: tilde, total: items.length };
      },
      show: function () {
        items.forEach(function (x) {
          x.model.innerHTML = '<b>Пример ответа:</b> ' + md(x.it.model) + (x.it.why ? '<br>💡 ' + md(x.it.why) : '');
          x.model.classList.add('cv-vis');
        });
      },
      reset: function () {
        items.forEach(function (x) {
          x.ta.value = ''; x.card.classList.remove('is-ok', 'is-bad', 'is-tilde');
          x.fb.classList.remove('cv-vis'); x.model.classList.remove('cv-vis');
        });
      }
    };
  };

  // Порядок: пункты в данных идут в правильном порядке, на экране — перемешаны
  T.order = function (root, d) {
    var body = frame(root, d);
    var holder = el('div');
    body.appendChild(holder);
    var whyBox = el('div', 'cv-whylist');
    body.appendChild(whyBox);
    var rows = [];
    function shuffle(a) {
      for (var t = 0; t < 20; t++) {
        for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; }
        var same = 0; a.forEach(function (v, k) { if (v === k) same++; });
        if (same <= Math.floor(a.length / 4)) break;
      }
      return a;
    }
    function render() {
      holder.innerHTML = ''; rows = [];
      var idx = shuffle(d.items.map(function (_, i) { return i; }));
      idx.forEach(function (k) {
        var it = d.items[k];
        var card = el('div', 'cv-item');
        var o = '<option value="">№</option>';
        for (var n = 1; n <= d.items.length; n++) o += '<option value="' + n + '">' + n + '</option>';
        card.innerHTML = '<div class="cv-q" style="display:flex;gap:12px;align-items:flex-start"><select class="cv-in" style="flex:none">' + o + '</select><div>' + md(typeof it === 'string' ? it : it.t) + '</div></div>';
        holder.appendChild(card);
        rows.push({ card: card, sel: card.querySelector('select'), pos: k + 1 });
      });
      var h = '<h4>💡 Правильный порядок</h4><ol>' + d.items.map(function (it) {
        return '<li>' + md(typeof it === 'string' ? it : it.t) + (it.why ? ' — <i>' + md(it.why) + '</i>' : '') + '</li>';
      }).join('') + '</ol>' + (d.why ? '<p>' + md(d.why) + '</p>' : '');
      whyBox.innerHTML = h; whyBox.classList.remove('cv-vis');
    }
    render();
    return {
      check: function () {
        var ok = 0;
        rows.forEach(function (r) {
          r.card.classList.remove('is-ok', 'is-bad');
          if (+r.sel.value === r.pos) { ok++; r.card.classList.add('is-ok'); } else r.card.classList.add('is-bad');
        });
        return { ok: ok, total: rows.length };
      },
      show: function () {
        rows.forEach(function (r) { r.sel.value = r.pos; r.card.classList.remove('is-bad'); r.card.classList.add('is-ok'); });
        whyBox.classList.add('cv-vis');
      },
      reset: function () { render(); }
    };
  };

  /* ---------- монтирование ---------- */
  CV.mount = function (id, data) {
    var root = document.getElementById(id);
    if (!root) return;
    data.id = data.id || id;
    var fn = T[data.type];
    if (!fn) { root.innerHTML = 'Неизвестный тип упражнения: ' + esc(data.type); return; }
    var api = fn(root, data);
    bindTips(root);
    if (api) controls(root, data, api);
    CV.all[id] = { data: data, api: api };
  };
  CV.progress = function (id) { return store('cv:progress:' + id); };
})();
