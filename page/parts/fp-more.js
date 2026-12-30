
(function () {
  const { el, unskel, daysUntil, inWords, parseDay, MON } = window.RH;
  dash.draw('calendar', (node) => {
    const r = dash.data('events');
    unskel(node, r);
    node.replaceChildren();
    if (r.status === 'error') { node.append(el('li', 'rh-fail', 'Dates didn’t load.')); return; }
    if (r.status !== 'ok') return;
    const list = r.data.filter((e) => { const n = daysUntil(e.endDate || e.date); return n == null || n >= 0; })
      .sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
    if (!list.length) { node.append(el('li', 'rh-muted', 'Nothing dated coming up.')); return; }
    for (const e of list) {
      const li = el('li', 'rh-ev');
      const d = parseDay(e.date);
      const day = el('div', 'rh-day');
      day.append(el('span', 'rh-day-m', d ? MON[d.getMonth()] : 'TBD'), el('span', 'rh-day-d', d ? String(d.getDate()) : '–'));
      const body = el('div', 'rh-ev-body');
      if (e.project) body.append(el('span', 'rh-tag', e.project));
      body.append(el('span', 'rh-ev-t', e.title || ''));
      const n = daysUntil(e.date);
      const end = e.endDate ? ' to ' + (window.RH.fmtDay(e.endDate)) : '';
      const meta = [n != null ? (n < 0 ? 'under way' + end : inWords(n) + end) : '', e.note || ''].filter(Boolean).join(' · ');
      if (meta) body.append(el('span', 'rh-ev-meta', meta));
      li.append(day, body);
      node.append(li);
    }
  });
})();

;

(function () {
  const { el, unskel, fmtDay } = window.RH;
  dash.draw('recent', (node) => {
    const r = dash.data('feed');
    node.replaceChildren();
    if (r.status === 'error') { node.append(el('li', 'rh-fail', 'Recent developments didn’t load.')); return; }
    if (r.status !== 'ok') return;
    const list = r.data.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 6);
    for (const f of list) {
      const li = el('li', 'rh-rec');
      const at = String(f.at || '');
      li.append(el('span', 'rh-fi-when', fmtDay(at) + (f.time ? ', ' + f.time : '') + (f.project ? ' · ' + f.project : '')), el('span', 'rh-rec-txt', f.text || ''));
      node.append(li);
    }
  });
  dash.draw('feed', (node) => {
    const r = dash.data('feed');
    unskel(node, r);
    node.replaceChildren();
    if (r.status === 'error') { node.append(el('li', 'rh-fail', 'The feed didn’t load.')); return; }
    if (r.status !== 'ok') return;
    const list = r.data.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 25);
    for (const f of list) {
      const li = el('li', 'rh-fi');
      const at = String(f.at || '');
      const when = fmtDay(at) + (at.length > 10 && f.time ? ', ' + f.time : '');
      li.append(el('span', 'rh-fi-when', when));
      const t = el('div', 'rh-fi-txt');
      if (f.project) t.append(el('span', 'rh-tag', f.project), document.createElement('br'));
      t.append(document.createTextNode(f.text || ''));
      li.append(t);
      node.append(li);
    }
  });
})();

;

(function () {
  const { el, unskel, fmtDay, safeUrl } = window.RH;
  function opts(sel, key, label) {
    const r = dash.data('library');
    const keep = sel.value;
    const vals = r.status === 'ok' ? Array.from(new Set(r.data.map((x) => x[key]).filter(Boolean))).sort() : [];
    sel.replaceChildren(new Option(label, ''), ...vals.map((v) => new Option(v, v)));
    sel.value = vals.includes(keep) ? keep : '';
  }
  dash.draw('lib-project', (sel) => opts(sel, 'project', 'All projects'));
  dash.draw('lib-kind', (sel) => opts(sel, 'kind', 'All kinds'));
  function filters() {
    const q = (document.getElementById('lib-search') || {}).value || '';
    const p = (document.getElementById('lib-project') || {}).value || '';
    const k = (document.getElementById('lib-kind') || {}).value || '';
    return { q: q.trim().toLowerCase(), p, k };
  }
  function filtered() {
    const r = dash.data('library');
    if (r.status !== 'ok') return { r, list: [] };
    const { q, p, k } = filters();
    const list = r.data.filter((x) => (!p || x.project === p) && (!k || x.kind === k) &&
      (!q || [x.title, x.project, x.kind, x.note].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    return { r, list };
  }
  dash.draw('library', (tb) => {
    const { r, list } = filtered();
    tb.replaceChildren();
    if (r.status === 'error') { const tr = el('tr'); const td = el('td', 'rh-fail', 'The library didn’t load.'); td.colSpan = 5; tr.append(td); tb.append(tr); return; }
    if (r.status !== 'ok') return;
    if (!list.length) { const tr = el('tr'); const td = el('td', 'rh-muted', 'Nothing matches.'); td.colSpan = 5; tr.append(td); tb.append(tr); return; }
    for (const x of list) {
      const tr = el('tr');
      tr.dataset.key = encodeURIComponent(x.id);
      const t = el('td');
      const u = safeUrl(x.url);
      if (u) { const a = el('a', null, x.title || x.id); a.href = u; a.target = '_blank'; a.rel = 'noopener'; t.append(a); }
      else t.textContent = x.title || x.id;
      if (x.note) { t.append(document.createElement('br'), el('span', 'rh-muted', x.note)); }
      tr.append(t, el('td', 'rh-nowrap', x.project || ''), el('td', 'rh-nowrap', x.kind || ''),
        el('td', 'rh-nowrap rh-col-hide rh-muted', x.updated ? fmtDay(x.updated) : ''), el('td', 'rh-nowrap rh-col-hide rh-muted', x.access || ''));
      tb.append(tr);
    }
  });
  dash.draw('lib-count', (node) => {
    const { r, list } = filtered();
    unskel(node, r);
    node.textContent = r.status === 'ok' ? list.length + ' of ' + r.data.length + ' items' : '—';

  });
  const redraw = () => { dash.draw('library'); dash.draw('lib-count'); };
  document.querySelectorAll('#lib-search').forEach((n) => n.addEventListener('input', redraw));
  document.querySelectorAll('#lib-project, #lib-kind').forEach((n) => n.addEventListener('change', redraw));
})();

;

(function () {
  const { el } = window.RH;
  function when(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  function rich(text) {
    const wrap = el('span', 'rh-note-txt');
    for (const part of String(text).split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/)) {
      if (!part) continue;
      if (part.length > 4 && part.slice(0, 2) === '**' && part.slice(-2) === '**') wrap.append(el('strong', '', part.slice(2, -2)));
      else if (part.length > 2 && part[0] === '*' && part.slice(-1) === '*') wrap.append(el('em', '', part.slice(1, -1)));
      else wrap.append(document.createTextNode(part));
    }
    return wrap;
  }
  dash.draw('notes', (ul) => {
    const r = dash.data('notes');
    ul.replaceChildren();
    if (r.status === 'error') { ul.append(el('li', 'rh-fail', 'Notes didn’t load.')); return; }
    if (r.status !== 'ok') return;
    const list = r.data.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 40);
    for (const n of list) {
      const li = el('li', 'rh-noteitem');
      li.append(el('span', 'rh-fi-when', when(n.at)), rich(n.text || ''), el('span', 'rh-tag', n.filed ? 'Filed: ' + n.filed : 'Not filed yet'));
      ul.append(li);
    }
    if (r.data.length > list.length) ul.append(el('li', 'rh-muted', 'Showing your latest ' + list.length + ' notes. Older ones are kept; ask Claude to find one.'));
  });
  function show(ok) {
    document.querySelectorAll('#pad-ok').forEach((n) => { n.hidden = !ok; });
    document.querySelectorAll('#pad-bad').forEach((n) => { n.hidden = ok; });
    document.querySelectorAll('#pad-long').forEach((n) => { n.hidden = true; });
  }
  const DRAFT = 'fp-pad-draft';
  function keepDraft(box) { try { const t = box ? String(box.innerText || '').trim() : ''; if (t) window.localStorage.setItem(DRAFT, t.slice(0, 30000)); else window.localStorage.removeItem(DRAFT); } catch (e) {} }
  function bringDraft(box) { try { const t = window.localStorage.getItem(DRAFT); if (t && box && !String(box.innerText || '').trim()) box.innerText = t; } catch (e) {} }
  window.RH.bringDraft = bringDraft;
  window.RH.on(document, 'input', (ev) => { const b = ev.target && ev.target.closest ? ev.target.closest('#pad-box') : null; if (b) keepDraft(b); });
  async function save(form) {
    const box = form.querySelector('#pad-box');
    const md = (n) => {
      if (n.nodeType === 3) return n.nodeValue || '';
      if (n.nodeType !== 1) return '';
      const tag = n.tagName, kids = Array.prototype.reduce.call(n.childNodes, (acc, c) => { const t = md(c); if (c.nodeType === 1 && /^(DIV|P|UL|OL)$/.test(c.tagName) && acc && acc.slice(-1) !== '\n') acc += '\n'; return acc + t; }, '');
      if (tag === 'BR') return '\n';
      if (tag === 'B' || tag === 'STRONG') return kids.trim() ? '**' + kids + '**' : kids;
      if (tag === 'I' || tag === 'EM') return kids.trim() ? '*' + kids + '*' : kids;
      if (tag === 'LI') { const ol = n.parentNode && n.parentNode.tagName === 'OL'; const at = Array.prototype.indexOf.call(n.parentNode ? n.parentNode.children : [], n) + 1; return (ol ? at + '. ' : '- ') + kids.trim() + '\n'; }
      if (tag === 'DIV' || tag === 'P') return kids + (kids.slice(-1) === '\n' ? '' : '\n');
      return kids;
    };
    const text = box ? md(box).replace(/\n{3,}/g, '\n\n').trim() : '';
    if (!text || !text.replace(/(^|\n)\s*(?:-|\d+\.)\s*(?=\n|$)/g, '$1').replace(/[*\s]/g, '')) return;
    if (text.length > 20000) { document.querySelectorAll('#pad-ok,#pad-bad').forEach((n) => { n.hidden = true; }); document.querySelectorAll('#pad-long').forEach((n) => { n.hidden = false; }); return; }
    if (form.__busy) return;
    form.__busy = true;
    let ok = true;
    try {
      const db = await claude.use('db');
      await window.RH.wt(db.collection('data/hub/notes').add({ text: text, at: new Date().toISOString(), filed: '' }));
    } catch (e) { ok = false; }
    form.__busy = false;
    if (ok && box) { box.textContent = ''; keepDraft(box); }
    show(ok);
  }
  document.querySelectorAll('#pad-form').forEach((form) => {
    form.addEventListener('submit', (ev) => { ev.preventDefault(); save(form); });
    form.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); save(form); } });
  });
})();

;

(function () {
})();

;

(function () {
  function dlg() { return document.querySelector('#pad-dialog'); }
  function readPos() { try { const v = JSON.parse(window.localStorage.getItem('dash-pad') || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  function savePos(d) { try { window.localStorage.setItem('dash-pad', JSON.stringify({ l: d.offsetLeft, t: d.offsetTop, w: d.offsetWidth, h: d.offsetHeight })); } catch (e) {} }
  function openPad() {
    const d = dlg(); if (!d) return;
    if (d.open) { closePad(); return; }
    if (typeof d.show === 'function') { try { d.show(); } catch (e) { d.setAttribute('open', ''); } } else d.setAttribute('open', '');
    const b = document.querySelector('[data-pad-open]');
    const host = d.offsetParent;
    const pos = readPos();
    if (pos && pos.w > 100 && pos.h > 100) {
      d.style.width = pos.w + 'px'; d.style.height = pos.h + 'px';
      d.style.left = Math.max(0, pos.l) + 'px'; d.style.top = Math.max(0, pos.t) + 'px';
    } else if (b && host && b.getBoundingClientRect) {
      const br = b.getBoundingClientRect(), pr = host.getBoundingClientRect();
      d.style.top = Math.max(0, Math.round(br.bottom - pr.top + 10)) + 'px';
      d.style.left = Math.max(0, Math.round(br.right - pr.left - (d.offsetWidth || 380))) + 'px';
    }
    try { if (host) { const maxW = host.clientWidth; if (d.offsetWidth > maxW) d.style.width = maxW + 'px'; const l = d.offsetLeft; if (l + d.offsetWidth > maxW) d.style.left = Math.max(0, maxW - d.offsetWidth) + 'px'; } } catch (e) {}
    const box = d.querySelector('#pad-box'); if (window.RH.bringDraft) window.RH.bringDraft(box); if (box && box.focus) box.focus();
  }
  function closePad() {
    const d = dlg(); if (!d) return;
    if (d.open) savePos(d);
    if (typeof d.close === 'function') { try { d.close(); } catch (e) { d.removeAttribute('open'); } } else d.removeAttribute('open');
  }
  document.querySelectorAll('[data-pad-open]').forEach((b) => b.addEventListener('click', openPad));
  document.querySelectorAll('#pad-close').forEach((b) => b.addEventListener('click', closePad));
  window.RH.on(document, 'keydown', (ev) => { const d = dlg(); if (ev.key === 'Escape' && d && d.open) closePad(); });
  document.querySelectorAll('[data-pad-cmd]').forEach((b) => {
    b.addEventListener('mousedown', (ev) => ev.preventDefault());
    b.addEventListener('click', () => {
      const box = document.querySelector('#pad-box'); if (box && box.focus) box.focus();
      try { document.execCommand(b.getAttribute('data-pad-cmd'), false, null); } catch (e) {}
    });
  });
  let drag = null;
  document.querySelectorAll('#pad-handle').forEach((h) => {
    h.addEventListener('pointerdown', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('button')) return;
      const d = dlg(); if (!d) return;
      drag = { x: ev.clientX, y: ev.clientY, l: d.offsetLeft, t: d.offsetTop };
      ev.preventDefault();
    });
  });
  window.RH.on(document, 'pointermove', (ev) => {
    if (!drag) return;
    const d = dlg(); if (!d) return;
    d.style.left = Math.max(0, drag.l + ev.clientX - drag.x) + 'px';
    d.style.top = Math.max(0, drag.t + ev.clientY - drag.y) + 'px';
  });
  window.RH.on(document, 'pointerup', () => { if (drag) { drag = null; const d = dlg(); if (d) savePos(d); } });
})();

;

(function () {
  function fit() {
    document.querySelectorAll('.rh').forEach((rh) => {
      const top = rh.getBoundingClientRect().top + (window.scrollY || 0);
      const w = window.innerWidth || 1190;
      const h = Math.max(560, Math.min(1100, w * 0.6, (window.innerHeight || 680) - top));
      rh.style.setProperty('--foldh', h + 'px');
    });
  }
  fit();
  window.RH.on(window, 'resize', fit);
  window.RH.on(window, 'load', fit);
})();

;

(function () {
  const { el, daysUntil, inWords, fmtDay } = window.RH;
  dash.draw('cal-top', (node) => {
    const r = dash.data('events');
    node.replaceChildren();
    if (r.status === 'error') { node.append(el('li', 'rh-fail', 'The calendar didn’t load.')); return; }
    if (r.status !== 'ok') return;
    const list = r.data.filter((e) => { const n = daysUntil(e.endDate || e.date); return n == null || n >= 0; })
      .sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999'))).slice(0, 6);
    if (!list.length) { node.append(el('li', 'rh-muted', 'Nothing dated coming up.')); return; }
    for (const e of list) {
      const li = el('li', 'rh-rec');
      const n = daysUntil(e.date);
      const when = [fmtDay(e.date) + (e.endDate ? ' to ' + fmtDay(e.endDate) : ''), n != null ? (n < 0 ? 'under way' : inWords(n)) : '', e.project || ''].filter(Boolean).join(' · ');
      li.append(el('span', 'rh-fi-when', when), el('span', 'rh-rec-txt', (e.title || '') + (e.note ? '. ' + e.note : '')));
      node.append(li);
    }
  });
  document.querySelectorAll('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const which = tab.getAttribute('data-tab');
      document.querySelectorAll('[data-tab]').forEach((t) => { const on = t === tab; t.classList.toggle('rh-tab-on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
      document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.getAttribute('data-pane') !== which; });
      dash.draw('cal-top'); dash.draw('recent');
    });
  });
})();

(function () {
  function get() { try { return window.localStorage.getItem('dash-mode') || ''; } catch (e) { return ''; } }
  function put(v) { try { window.localStorage.setItem('dash-mode', v); } catch (e) {} }
  function apply(dark) {
    document.querySelectorAll('.rh').forEach(function (n) { n.classList.toggle('rh-dark', dark); });
    document.querySelectorAll('#mode-btn').forEach(function (b) { b.setAttribute('aria-pressed', dark ? 'true' : 'false'); });
    document.querySelectorAll('#mode-to-dark').forEach(function (n) { n.hidden = dark; });
    document.querySelectorAll('#mode-to-light').forEach(function (n) { n.hidden = !dark; });
  }
  apply(get() === 'dark');
  document.querySelectorAll('#mode-btn').forEach(function (b) {
    b.addEventListener('click', function () { var dark = !document.querySelector('.rh').classList.contains('rh-dark'); put(dark ? 'dark' : 'light'); apply(dark); });
  });
})();
