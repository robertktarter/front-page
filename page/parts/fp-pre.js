
// If this page's code was swapped in while the page was open, the old copy is still listening. Start clean once.
try { if (window.RH && !window.RH.on) location.reload(); } catch (e) {}
window.RH = (function () {
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function parseDay(s) { if (!s) return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? new Date(+m[1], +m[2]-1, +m[3]) : null; }
  function today() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function daysUntil(s) { const d = parseDay(s); return d ? Math.round((d - today()) / 864e5) : null; }
  function inWords(n) { if (n == null) return ''; if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday'; return n > 0 ? 'in ' + n + ' days' : Math.abs(n) + ' days ago'; }
  function fmtDay(s) { const d = parseDay(s); return d ? MON[d.getMonth()] + ' ' + d.getDate() : ''; }
  function safeUrl(u) { return typeof u === 'string' && /^https?:\/\//.test(u) ? u : null; }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function rows(id) { const r = dash.data(id); return r; }
  function unskel(node, r) { if (r.status !== 'loading') node.classList.remove('dash-skeleton'); }
  // Topics for Where things stand. Saved in outreach/now.priorities as [{name, rank, hidden, removed, context}].
  // Topics found in the summary join the list too: every section except Coming up and How it works, and each item under Projects or What you're tracking.
  const state = { rankOpen: false, pri: null, open: '', draft: { name: '', ctx: '' }, ctxDraft: {}, focus: '' };
  const tkey = (x) => String(x || '').trim().toLowerCase();
  const isGroup = (h) => /^(projects|what you[’']re tracking)$/i.test(String(h || '').trim());
  const isSkip = (h) => /^(coming up|how it works)$/i.test(String(h || '').trim());
  const isComing = (h) => /^coming up$/i.test(String(h || '').trim());
  function storyTopics(story) {
    const out = []; let sec = '';
    for (const raw of String(story || '').split('\n')) {
      const s = raw.trim();
      if (s.indexOf('## ') === 0) { sec = s.slice(3).trim(); if (!isGroup(sec) && !isSkip(sec)) out.push({ name: sec, kind: 'section' }); }
      else if (s.indexOf('* ') === 0 && isGroup(sec)) { const n = s.slice(2).split('|')[0].trim(); if (n) out.push({ name: n, kind: 'item' }); }
    }
    return out;
  }
  // The part of the window the page can be seen in: the nearest box that scrolls it, or the whole window.
  function view() {
    const W = document.documentElement.clientWidth || window.innerWidth || 0, H = window.innerHeight || document.documentElement.clientHeight || 0;
    let v = { left: 0, top: 0, right: W, bottom: H };
    try {
      let e = document.querySelector('.rh'); e = e && e.parentElement;
      while (e && e !== document.body && e !== document.documentElement) {
        const c = getComputedStyle(e);
        if (/(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 1) { const r = e.getBoundingClientRect(); v = { left: Math.max(0, r.left), top: Math.max(0, r.top), right: Math.min(W, r.left + e.clientWidth), bottom: Math.min(H, r.top + e.clientHeight) }; break; }
        e = e.parentElement;
      }
    } catch (e) {}
    v.width = Math.max(0, v.right - v.left); v.height = Math.max(0, v.bottom - v.top);
    return v;
  }
  // Put a floating piece at a spot in the visible window, wherever the page sits inside its frame.
  function pin(n, left, top) {
    n.style.position = 'fixed'; n.style.margin = '0'; n.style.transform = 'none'; n.style.right = 'auto'; n.style.bottom = 'auto';
    n.style.left = left + 'px'; n.style.top = top + 'px';
    const r = n.getBoundingClientRect();
    if (Math.abs(r.left - left) > 1 || Math.abs(r.top - top) > 1) { n.style.left = (left + (left - r.left)) + 'px'; n.style.top = (top + (top - r.top)) + 'px'; }
  }
  // A save that never answers (offline, asleep) counts as failed after 15 seconds, so nothing waits forever.
  function wt(p) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]); }
  function sameList(a, b) { const n = (l) => JSON.stringify((l || []).map((o) => (o && typeof o === 'object') ? Object.keys(o).sort().map((k) => [k, o[k]]) : o)); return n(a) === n(b); }
  // The store hands nested values to the page as JSON text; read them either way.
  function asList(v) { if (Array.isArray(v)) return v; if (typeof v === 'string' && v.charAt(0) === '[') { try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { return []; } } return []; }
  function savedPri(now) { return state.pri || asList(now && now.priorities); }
  function topicList(now) {
    const found = storyTopics(now && now.story);
    const pri = savedPri(now).filter((q) => q && q.name).slice().sort((a, b) => (+a.rank || 999) - (+b.rank || 999));
    const seen = {}, list = [];
    for (const q of pri) {
      const k = tkey(q.name); if (seen[k]) continue; seen[k] = 1;
      if (q.removed) continue;
      const f = found.find((x) => tkey(x.name) === k);
      list.push({ name: f ? f.name : String(q.name), kind: f ? f.kind : 'new', hidden: !!q.hidden, context: String(q.context || '') });
    }
    for (const f of found) if (!seen[tkey(f.name)]) { seen[tkey(f.name)] = 1; list.push({ name: f.name, kind: f.kind, hidden: false, context: '' }); }
    return list;
  }
  function ranker(now) {
    const list = topicList(now), m = {}, rem = {};
    savedPri(now).forEach((q) => { if (q && q.removed) rem[tkey(q.name)] = 1; });
    list.forEach((t, i) => { m[tkey(t.name)] = { i, hidden: t.hidden, kind: t.kind }; });
    const of = (n) => m[tkey(n)] || (rem[tkey(n)] ? { i: 999, hidden: true, kind: 'removed' } : null);
    const items = list.filter((t) => t.kind === 'item');
    // A label like "Travel" matches the topic "Health and travel"; "Projects" stands for the projects in it.
    const ofLabel = (label) => {
      if (isGroup(label)) { const live = items.filter((t) => !t.hidden); return { i: live.length ? Math.min.apply(null, live.map((t) => of(t.name).i)) : 900, hidden: items.length > 0 && !live.length }; }
      const k = tkey(label); if (!k) return null;
      if (m[k] || rem[k]) return of(label);
      const hit = list.find((t) => t.kind !== 'item' && ((' ' + tkey(t.name) + ' ').indexOf(' ' + k + ' ') >= 0 || (' ' + k + ' ').indexOf(' ' + tkey(t.name) + ' ') >= 0));
      return hit ? of(hit.name) : null;
    };
    // The project a sentence is about: the earliest project name in it.
    const itemIn = (text) => { const low = tkey(text); let best = null, at = 1e9; for (const t of items) { const j = low.indexOf(tkey(t.name)); if (j >= 0 && j < at) { at = j; best = t.name; } } return best; };
    return { list, of, ofLabel, itemIn };
  }
  // Reorder parsed page blocks: sections by their best topic, items by rank; hidden and removed topics left out;
  // a topic just added gets a placeholder until the next refresh writes it.
  function rankBlocks(blocks, now) {
    const R = ranker(now);
    if (!R.list.length) return blocks;
    const pre = [], secs = [];
    for (const b of blocks) { if (b.t === 'h') secs.push({ h: b, body: [] }); else if (secs.length) secs[secs.length - 1].body.push(b); else pre.push(b); }
    const kept = [];
    secs.forEach((sec, n) => {
      let rank;
      if (isGroup(sec.h.a)) {
        const other = sec.body.filter((b) => b.t !== 'item');
        const its = sec.body.filter((b) => b.t === 'item' && !(R.of(b.a) || {}).hidden);
        its.sort((a, b) => ((R.of(a.a) || { i: 900 }).i) - ((R.of(b.a) || { i: 900 }).i));
        if (!its.length && sec.body.some((b) => b.t === 'item')) return;
        sec.body = other.concat(its);
        rank = its.length ? Math.min.apply(null, its.map((b) => (R.of(b.a) || { i: 900 }).i)) : 900;
      } else if (isComing(sec.h.a)) rank = 10000;
      else if (isSkip(sec.h.a)) rank = 9000;
      else { const r = R.of(sec.h.a); if (r && r.hidden) return; rank = r ? r.i : 900; }
      kept.push({ sec, rank, n });
    });
    R.list.forEach((t, i) => {
      if (t.kind !== 'new' || t.hidden) return;
      const body = [{ t: 'p', a: 'Added to your topics. The next refresh fills this in.' + (t.context ? ' Watching for: ' + t.context : '') }];
      kept.push({ sec: { h: { t: 'h', a: t.name }, body }, rank: i, n: -1 });
    });
    kept.sort((a, b) => a.rank - b.rank || a.n - b.n);
    const out = pre.slice();
    for (const k of kept) { out.push(k.sec.h); for (const b of k.sec.body) out.push(b); }
    return out;
  }
  // Lines the person marked Done or Not important: outreach/now.dismissed [{text, kind: 'done'|'skip', at}].
  const dkey = (t) => String(t || '').toLowerCase().replace(/[“”"'’‘]/g, '').replace(/\s+/g, ' ').replace(/^[\s.;,:–—-]+|[\s.;,:–—-]+$/g, '').trim();
  function dismissedList(now) { return state.dis || asList(now && now.dismissed); }
  // A "Not important" mark hides its line for good. A "Done" mark hides it until the first refresh on a later day:
  // after that the refresh decides, so a plan that comes round again (the same dinner next week) shows again.
  function dayOf(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function markHides(now, d) {
    if (!d) return false;
    if (d.kind !== 'done') return true;
    const at = new Date(String(d.at || '')); if (isNaN(at)) return true;
    const ra = now && now.refreshedAt ? new Date(String(now.refreshedAt)) : null;
    if (!ra || isNaN(ra)) return true;
    if (at >= ra) return true;
    return dayOf(at) === dayOf(new Date());
  }
  function isDismissed(now, text) { const k = dkey(text); if (!k) return false; return dismissedList(now).some((d) => d && dkey(d.text) === k && markHides(now, d)); }
  function isDismissedOn(now, card, title) { const k = dkey(title); if (!k || !card) return false; return dismissedList(now).some((d) => d && d.card === card && dkey(d.title) === k && markHides(now, d)); }
  // Keep the list short: Done marks older than 45 days have had their refreshes; at most 200 marks in all.
  function pruneMarks(arr) {
    const cut = Date.now() - 45 * 864e5;
    return (arr || []).filter((d) => { if (!d || !d.text) return false; if (d.kind !== 'done') return true; const at = new Date(String(d.at || '')); return isNaN(at) || at.getTime() >= cut; }).slice(-200);
  }
  // Split a line into sentences, each one clickable. A full stop after a short form (Dr., Dec., a.m.) or before a small letter is not an end.
  const ABBR = /(?:^|[\s(])(?:dr|mr|mrs|ms|st|jr|sr|vs|etc|approx|no|inc|co|ltd|dept|apt|ave|blvd|rd|mt|ft|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|a\.m|p\.m|e\.g|i\.e|u\.s|[a-z])\.\s*$/i;
  function sentences(text) {
    const raw = String(text || '').match(/.+?(?:[.!?]+(?=\s|$)|$)\s*/g) || [String(text || '')];
    const out = [];
    raw.forEach((part) => {
      const prev = out.length ? out[out.length - 1] : null;
      if (prev != null && (ABBR.test(prev) || /^[a-z]/.test(part))) out[out.length - 1] = prev + part; else out.push(part);
    });
    return out;
  }
  const fmtFig = (v) => (typeof v === 'number' && isFinite(v) && Math.abs(v) >= 1000) ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v);
  // Listeners on the whole page go through here, so a copy of this code that has been replaced stops acting.
  function on(target, type, fn, opts) { target.addEventListener(type, function (ev) { if (window.RH && window.RH.on !== on) return; return fn.call(this, ev); }, opts); }
  return { on, parseDay, today, daysUntil, inWords, fmtDay, safeUrl, el, rows, unskel, MON, state, tkey, topicList, ranker, rankBlocks, dkey, dismissedList, isDismissed, isDismissedOn, pruneMarks, sentences, dayOf, fmtFig, asList, wt, sameList, pin, view };
})();

;

(function () {
  const { el, unskel, daysUntil, inWords, fmtDay } = window.RH;
  function one(id) { const r = dash.data(id); return { r, row: r.status === 'ok' && r.data.length ? r.data[0] : null }; }
  function field(name, key, fmt) {
    dash.draw(name, (node) => {
      const { r, row } = one('outreach');
      unskel(node, r);
      if (r.status === 'error') { node.textContent = '—'; return; }
      node.textContent = row && row[key] != null && row[key] !== '' ? (fmt ? fmt(row[key]) : String(row[key])) : '—';
    });
  }
  dash.draw('dateline', (node) => { node.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); });
  dash.draw('detail', (node) => {
    const { r, row } = one('outreach');
    unskel(node, r);
    const full = row && row[leftMode === 'today' ? 'today' : 'detail'] ? String(row[leftMode === 'today' ? 'today' : 'detail']) : '';
    const btn = document.getElementById('more-btn');
    if (!full) { node.textContent = leftMode === 'today' ? 'Tell me your plans, or type them in the notepad, and they show here.' : 'Nothing here yet. The next refresh fills it in.'; if (btn) btn.hidden = true; document.querySelectorAll('[data-rank-link]').forEach((n) => { n.hidden = leftMode === 'today'; }); return; }
    const open = !!node.closest('.rh-open');
    let paras = full.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => {
      const k = s.indexOf('|');
      const label = k > 0 && k < 40 ? s.slice(0, k).trim() : '';
      const text = label ? s.slice(k + 1).trim() : s;
      return { label, parts: RH.sentences(text) };
    });
    if (leftMode !== 'today') paras = rankParas(paras, row);
    const forDay = leftMode === 'today' && row && /^\d{4}-\d{2}-\d{2}$/.test(String(row.todayFor || '')) ? String(row.todayFor) : '';
    const tdy = new Date(), todayKey = tdy.getFullYear() + '-' + String(tdy.getMonth() + 1).padStart(2, '0') + '-' + String(tdy.getDate()).padStart(2, '0');
    const oldDay = forDay && forDay !== todayKey ? forDay : '';
    paras = paras.map((p) => ({ label: p.label, parts: p.parts.filter((t) => !RH.isDismissed(row, t)) })).filter((p) => p.parts.length);
    const total = paras.reduce((n, p) => n + p.parts.length, 0);
    const paint = (count) => {
      node.textContent = '';
      if (oldDay) { const nt = el('span', 'rh-para rh-para-old'); const dd = new Date(oldDay + 'T12:00'); nt.append(el('span', 'rh-para-l', 'Written ' + (isNaN(dd) ? oldDay : dd.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }))), el('span', 'rh-para-t', oldDay < todayKey ? 'Today’s plans fill in at the next refresh.' : 'This was written for a later day.')); node.append(nt); }
      let left = count;
      for (const p of paras) {
        if (left <= 0) break;
        const take = p.parts.slice(0, left); left -= take.length;
        const span = el('span', 'rh-para');
        if (p.label) span.append(el('span', 'rh-para-l', p.label));
        const tx = el('span', 'rh-para-t');
        take.forEach((t, j) => {
          const ln = el('span', 'rh-line', t.trim());
          ln.setAttribute('data-line', t.trim()); ln.setAttribute('tabindex', '0'); ln.setAttribute('role', 'button');
          ln.setAttribute('aria-label', t.trim() + ' (open to mark Done or Not important)');
          tx.append(ln); if (j < take.length - 1) tx.append(document.createTextNode(' '));
        });
        span.append(tx);
        node.append(span);
      }
    };
    paint(total);
    let shownCount = total;
    const wide = window.matchMedia && window.matchMedia('(min-width:900px)').matches;
    if (!open && wide) {
      const lh = parseFloat(getComputedStyle(node).lineHeight) || 0;
      const w = node.clientWidth;
      if (lh && w) {
        const target = lh * 8 + 2;
        node.style.position = 'absolute'; node.style.width = w + 'px';
        const fits = () => node.offsetHeight <= target;
        if (!fits()) {
          shownCount = 1;
          for (let n = 1; n <= total; n++) { paint(n); if (!fits()) break; shownCount = n; }
          paint(shownCount);
        }
        node.style.position = ''; node.style.width = '';
      }
    }
    if (btn) btn.hidden = leftMode === 'today';
    document.querySelectorAll('[data-rank-link]').forEach((n) => { n.hidden = leftMode === 'today'; });
  });
  // Where things stand rows follow the ranking: rows by topic, project sentences by project; hidden topics drop out.
  function rankParas(paras, row) {
    const R = RH.ranker(row);
    if (!R.list.length) return paras;
    const out = [];
    paras.forEach((p, n) => {
      const r = R.ofLabel(p.label);
      if (r && r.hidden) return;
      if (/^(projects|what you[’']re tracking)$/i.test(p.label)) {
        let cur = null;
        const tagged = p.parts.map((t, j) => { const hit = R.itemIn(t); if (hit) cur = hit; return { t, j, who: cur }; });
        const keep = tagged.filter((x) => !(x.who && (R.of(x.who) || {}).hidden));
        keep.sort((a, b) => ((a.who ? (R.of(a.who) || { i: 900 }).i : -1) - (b.who ? (R.of(b.who) || { i: 900 }).i : -1)) || a.j - b.j);
        if (!keep.length) return;
        p = { label: p.label, parts: keep.map((x) => x.t.trim() + ' ') };
      }
      out.push({ p, rank: r ? r.i : 900, n });
    });
    out.sort((a, b) => a.rank - b.rank || a.n - b.n);
    return out.map((x) => x.p);
  }
  dash.draw('tl-date', (node) => { node.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); });
  dash.draw('tl-time', {
    mount: (node) => { const tick = () => { node.textContent = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }; tick(); return setInterval(tick, 20000); },
    update: () => {},
    unmount: (node, id) => clearInterval(id)
  });
  dash.draw('tl-place', (node) => {
    const { row } = one('outreach');
    const v = row && row.place ? String(row.place) : '';
    node.textContent = v;
  });
  const wNum = (v) => (v === null || v === undefined || v === '' || !isFinite(+v)) ? null : Math.round(+v);
  const wShort = (row) => { const t = row ? wNum(row.tempF) : null; if (t == null) return ''; const sky = String(row.sky || '').trim().toLowerCase(); return t + '°F' + (sky ? ', ' + sky : ''); };
  dash.draw('tl-weather', (node) => {
    const { row } = one('outreach');
    const head = wShort(row);
    if (!head) { node.textContent = '—'; return; }
    const hi = wNum(row.highF), lo = wNum(row.lowF);
    const hl = (hi != null ? 'High ' + hi + '°' : '') + (hi != null && lo != null ? ' ' : '') + (lo != null ? 'Low ' + lo + '°' : '');
    node.textContent = head + (hl ? ' · ' + hl : '') + (row.weatherAt ? ' (as of ' + row.weatherAt + ')' : '');
  });
  dash.draw('tl-dshort', (node) => { node.textContent = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); });
  dash.draw('tl-wshort', (node) => { const { row } = one('outreach'); node.textContent = wShort(row); });
  field('written', 'writtenAt');
  let leftMode = 'today';
  dash.draw('lede', (node) => {
    const { r, row } = one('outreach');
    unskel(node, r);
    if (r.status !== 'ok') { node.textContent = '—'; return; }
    const v = row ? row[leftMode === 'today' ? 'todayHeadline' : 'headline'] : '';
    node.textContent = v ? String(v) : (leftMode === 'today' ? 'Nothing is written for today yet' : '—');
    (window.requestAnimationFrame || ((f) => setTimeout(f, 0)))(() => fitLede(node));
  });
  // Shrink the headline until the whole of it fits in its two lines; never cut it off.
  function fitLede(node) {
    if (!node) return;
    node.style.fontSize = ''; node.style.webkitLineClamp = ''; node.style.display = '';
    const base = parseFloat(getComputedStyle(node).fontSize) || 30;
    let s = base, n = 0;
    while (node.scrollHeight > node.clientHeight + 1 && s > base * 0.6 && n < 24) { s *= 0.95; node.style.fontSize = s + 'px'; n++; }
    if (node.scrollHeight > node.clientHeight + 1) { node.style.webkitLineClamp = 'unset'; node.style.display = 'block'; }
  }
  window.RH.on(window, 'resize', () => fitLede(document.querySelector('[data-draw="lede"]')));
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-ltab]') : null;
    if (!t) return;
    leftMode = t.getAttribute('data-ltab') === 'stand' ? 'stand' : 'today';
    document.querySelectorAll('[data-ltab]').forEach((b) => { const on = b.getAttribute('data-ltab') === leftMode; b.classList.toggle('rh-tab-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    dash.draw('lede'); dash.draw('detail');
  });
  field('n-contacted', 'contacted');
  field('n-replied', 'replied');
  field('n-pilots', 'pilots');
  field('pilot-who', 'pilotWho');
  field('resume-date', 'resumes', (v) => fmtDay(v) + (String(v).slice(0, 4) !== String(new Date().getFullYear()) ? ', ' + String(v).slice(0, 4) : ''));
  dash.draw('resume-in', (node) => {
    const { r, row } = one('outreach');
    unskel(node, r);
    const n = row ? daysUntil(row.resumes) : null;
    node.textContent = n == null ? '—' : n <= 0 ? 'Now' : n + (n === 1 ? ' day' : ' days');
  });
})();

;

(function () {
  const { el, unskel } = window.RH;
  dash.draw('nums', (node) => {
    const r = dash.data('projects');
    unskel(node, r);
    node.replaceChildren();
    if (r.status === 'error') { node.append(el('p', 'rh-fail', 'Numbers didn’t load.')); return; }
    if (r.status !== 'ok') { node.textContent = '—'; return; }
    const list = r.data.filter((p) => p.num != null && p.num !== '').sort((a, b) => (+a.order || 99) - (+b.order || 99));
    for (const p of list) {
      const tile = el('div', 'rh-tile');
      tile.id = 'num-' + p.id;
      tile.append(el('span', 'rh-tile-label', p.name || p.id), el('span', 'rh-tile-num', String(p.num)), el('span', 'rh-tile-sub', p.numLabel || ''));
      if (p.numNote) tile.append(el('span', 'rh-tile-note', p.numNote));
      node.append(tile);
    }
  });
})();

;

// Topics panel, line marks, Refresh, the out-of-date notice and the guide.
(function () {
  const { el } = window.RH;
  var summaryNow = {}, rankMsg = '', rankTimer = null;
  function markLine(elm, text, meta) { elm.classList.add('rh-line', 'rh-line-block'); elm.setAttribute('data-line', String(text)); elm.setAttribute('tabindex', '0'); elm.setAttribute('role', 'button'); if (meta && meta.card) { elm.setAttribute('data-line-card', String(meta.card)); elm.setAttribute('data-line-title', String(meta.title || '')); } }
  // ---- Done / Not important on any line
  let lineMeta = null;
  let lineText = '', lineTimer = null, lineSaveTimer = null, lineLast = null;
  function nowRow() { const o = dash.data('outreach'); return (o.status === 'ok' && o.data.length ? o.data[0] : null) || {}; }
  // Under the line when there is room in view; otherwise above it; never off the visible page.
  function putLineMenu(m, b) {
    const V = RH.view(), w = m.offsetWidth || 220, h = m.offsetHeight || 110;
    let top = b.bottom + 6;
    if (top + h > V.bottom - 64) top = b.top - h - 6;   // 64: Claude's own toolbar floats over the bottom of the page
    top = Math.max(V.top + 4, Math.min(top, V.bottom - h - 8));
    RH.pin(m, Math.max(V.left + 8, Math.min(b.left, V.right - w - 8)), top);
  }
  function openLineMenu(target) {
    lineText = target.getAttribute('data-line') || '';
    lineMeta = target.getAttribute('data-line-card') ? { card: target.getAttribute('data-line-card'), title: target.getAttribute('data-line-title') || '' } : null;
    const m = document.getElementById('line-menu'); if (!m || !lineText) return;
    m.hidden = false;
    const b = target.getBoundingClientRect ? target.getBoundingClientRect() : { left: 0, bottom: 0 };
    lineTarget = target;
    putLineMenu(m, b);
    const first = m.querySelector('button'); if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
  }
  let lineTarget = null;
  function closeLineMenu() { const m = document.getElementById('line-menu'); if (m) m.hidden = true; lineTarget = null; }
  function followLineMenu() {
    const m = document.getElementById('line-menu'); if (!m || m.hidden) return;
    if (!lineTarget || !document.contains(lineTarget)) { closeLineMenu(); return; }
    const b = lineTarget.getBoundingClientRect(), V = RH.view();
    if (b.bottom < V.top || b.top > V.bottom) { closeLineMenu(); return; }
    putLineMenu(m, b);
  }
  window.RH.on(document, 'scroll', () => { followLineMenu(); placeToast(); }, true);
  function placeToast() {
    const t = document.getElementById('line-toast'); if (!t || t.hidden) return;
    const V = RH.view();
    // Measure it with the whole width to work in, so a long message wraps the same way wherever it ends up.
    t.style.maxWidth = Math.max(120, V.width - 16) + 'px'; t.style.left = '0px'; t.style.right = 'auto';
    RH.pin(t, Math.max(V.left + 8, Math.round(V.left + (V.width - t.offsetWidth) / 2)), Math.max(V.top + 8, V.bottom - t.offsetHeight - 76));
  }
  function saveDismissed(arr) {
    clearTimeout(lineSaveTimer);
    lineSaveTimer = setTimeout(async () => {
      let ok = true;
      try { const db = await claude.use('db'); if (!db) throw new Error('no db'); await window.RH.wt(db.doc('data/hub/outreach/now').update({ dismissed: arr })); } catch (e) { ok = false; }
      RH.state.disBusy = false;
      if (!ok) showToast('Couldn’t save that. It shows here until you reload.', false);
    }, 500);
  }
  function setDismissed(arr) { RH.state.dis = RH.pruneMarks(arr); RH.state.disBusy = true; saveDismissed(RH.state.dis); dash.draw('detail'); dash.draw('page'); dash.draw('projects'); }
  dash.onData(() => {
    const r = dash.data('outreach'); const row = r.status === 'ok' && r.data && r.data[0]; if (!row) return;
    const S = RH.state;
    if (S.dis && !S.disBusy && RH.sameList(RH.asList(row.dismissed), S.dis)) S.dis = null;
    if (S.pri && !S.priBusy && !S.open && RH.sameList(RH.asList(row.priorities), S.pri)) S.pri = null;
  });
  RH.toast = (msg) => showToast(msg, false);
  function showToast(msg, undo) {
    const t = document.getElementById('line-toast'); if (!t) return;
    t.querySelector('.rh-toast-t').textContent = msg;
    t.querySelector('[data-line-undo]').hidden = !undo;
    t.hidden = false; placeToast();
    clearTimeout(lineTimer); lineTimer = setTimeout(() => { t.hidden = true; }, 7000);
  }
  function markAs(kind) {
    if (!lineText) return;
    const list = RH.dismissedList(nowRow()).slice();
    lineLast = { text: lineText, kind, at: new Date().toISOString() };
    if (lineMeta && lineMeta.card) { lineLast.card = lineMeta.card; if (lineMeta.title) lineLast.title = lineMeta.title.slice(0, 120); }
    list.push(lineLast);
    closeLineMenu();
    setDismissed(list);
    showToast(kind === 'done' ? 'Marked done. Counts catch up at the next refresh.' : 'Marked not important. Front Page will leave out things like it.', true);
  }
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    const act = t.closest('[data-line-act]');
    if (act) { ev.preventDefault(); markAs(act.getAttribute('data-line-act')); return; }
    if (t.closest('[data-line-undo]')) {
      ev.preventDefault();
      if (lineLast) { const list = RH.dismissedList(nowRow()).filter((d) => d !== lineLast && !(d.text === lineLast.text && d.at === lineLast.at)); lineLast = null; setDismissed(list); }
      const toast = document.getElementById('line-toast'); if (toast) toast.hidden = true;
      return;
    }
    const ln = t.closest('[data-line]');
    if (ln && !t.closest('a,button,input,textarea,[contenteditable]') && !document.querySelector('.rh-cv-design')) {
      const sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed) return;
      ev.preventDefault(); openLineMenu(ln); return;
    }
    if (!t.closest('#line-menu')) closeLineMenu();
  });
  window.RH.on(document, 'keydown', (ev) => {
    const t = ev.target;
    if (ev.key === 'Escape') { const m0 = document.getElementById('line-menu'); const back = m0 && !m0.hidden && m0.contains(document.activeElement) ? lineTarget : null; closeLineMenu(); if (back && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) {} } return; }
    if ((ev.key === 'Enter' || ev.key === ' ') && t && t.getAttribute && t.getAttribute('data-line') != null && t.getAttribute('role') === 'button') { ev.preventDefault(); openLineMenu(t); }
  });
  // ---- Refresh now
  function placePop(p) {
    try { const tl = document.getElementById('topline'); const op = p.offsetParent || document.body; const r = tl.getBoundingClientRect(), o = op.getBoundingClientRect(); p.style.top = Math.round(r.bottom - o.top + 6) + 'px'; } catch (e) {}
  }
  function refreshPop(msg, ask) {
    const p = document.getElementById('refresh-pop'); if (!p) return;
    p.querySelector('.rh-rp-t').textContent = msg;
    p.querySelector('.rh-rp-ask').hidden = !ask;
    p.hidden = false; placePop(p);
  }
  // One press starts one refresh: a second press while it starts, or within two minutes of a start, starts nothing.
  let refreshBusy = false, refreshStartedAt = 0;
  async function refreshNow() {
    const row = nowRow();
    const task = String(row.refreshTask || '');
    if (refreshBusy) return;
    if (Date.now() - refreshStartedAt < 120000) { refreshPop('A refresh is already running. Your page updates in a few minutes.', false); return; }
    if (/^trig_[A-Za-z0-9]+$/.test(task)) {
      refreshBusy = true;
      refreshPop('Starting a refresh…', false);
      let late = false;
      const slow = setTimeout(() => { late = true; refreshBusy = false; refreshPop('To refresh now, ask Claude in any chat:', true); }, 20000);
      try {
        const mcp = await claude.use('mcp');
        if (mcp) {
          await mcp.callTool('Claude Code Remote', 'fire_trigger', { trigger_id: task });
          clearTimeout(slow); refreshBusy = false; refreshStartedAt = Date.now();
          refreshPop('Refresh started. Your page updates in a few minutes.', false); return;
        }
      } catch (e) {}
      clearTimeout(slow); refreshBusy = false;
      if (late) return;
    }
    refreshPop('To refresh now, ask Claude in any chat:', true);
  }
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    if (t.closest('[data-refresh-now]')) { ev.preventDefault(); refreshNow(); return; }
    if (t.closest('[data-rp-copy]')) {
      ev.preventDefault();
      const ok = () => { const b = t.closest('[data-rp-copy]'); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); };
      const selQ = () => { try { const q = document.querySelector('#refresh-pop .rh-rp-q'); const r = document.createRange(); r.selectNodeContents(q); const g = getSelection(); g.removeAllRanges(); g.addRange(r); } catch (e) {} };
      try { navigator.clipboard.writeText('Refresh my Front Page').then(ok, selQ); } catch (e) { selQ(); }
      return;
    }
    if (t.closest('[data-rp-close]')) { ev.preventDefault(); const p = document.getElementById('refresh-pop'); if (p) p.hidden = true; }
  });
  // ---- Phone top line: short date and weather, buttons behind Menu
  (function(){
    const tl=document.getElementById('topline'); if(!tl) return;
    const mb=tl.querySelector('.rh-tl-menu'); if(!mb) return;
    const close=()=>{tl.classList.remove('rh-menu-open'); mb.setAttribute('aria-expanded','false');};
    const pops=()=>document.querySelectorAll('#refresh-pop,#fb-pop').forEach(p=>{p.hidden=true;});
    mb.addEventListener('click',(ev)=>{ev.stopPropagation(); const o=!tl.classList.contains('rh-menu-open'); if(o) pops(); tl.classList.toggle('rh-menu-open',o); mb.setAttribute('aria-expanded',String(o));});
    tl.querySelector('.rh-tl-btns').addEventListener('click',()=>setTimeout(close,0));
    const pb=tl.querySelector('.rh-tl-pad'); if(pb) pb.addEventListener('click',()=>setTimeout(close,0));
    window.RH.on(document, 'click',(ev)=>{ if(!tl.contains(ev.target)) close(); });
    window.RH.on(document, 'keydown',(ev)=>{ if(ev.key!=='Escape') return; const was=tl.classList.contains('rh-menu-open'); const inMenu=tl.querySelector('.rh-tl-btns').contains(document.activeElement); close(); pops(); if(was&&inMenu&&mb.focus) mb.focus(); });
    // One popover at a time; clicking elsewhere closes it
    window.RH.on(document, 'click',(ev)=>{
      const t=ev.target&&ev.target.closest?ev.target:null; if(!t) return;
      const rf=document.getElementById('refresh-pop'), fb=document.getElementById('fb-pop');
      if(t.closest('[data-refresh-now]')){ if(fb) fb.hidden=true; return; }
      if(t.closest('[data-fb-open]')){ if(rf) rf.hidden=true; return; }
      if(t.closest('#refresh-pop,#fb-pop')) return;
      pops();
    },true);
  })();
  // ---- Feedback
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    const p = document.getElementById('fb-pop'); if (!p) return;
    if (t.closest('[data-fb-open]')) { ev.preventDefault(); p.hidden = !p.hidden; if (!p.hidden) placePop(p); return; }
    if (t.closest('[data-fb-close]')) { ev.preventDefault(); p.hidden = true; return; }
    if (t.closest('[data-fb-copy]')) {
      ev.preventDefault();
      const b = t.closest('[data-fb-copy]'); const a = p.querySelector('[data-fb-addr]');
      const ok = () => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); };
      const sel = () => { try { const r = document.createRange(); r.selectNodeContents(a); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} };
      try { navigator.clipboard.writeText(a.textContent.trim()).then(ok, sel); } catch (e) { sel(); }
    }
  });
  window.RH.on(document, 'keydown', (ev) => { if (ev.key === 'Escape') { const p = document.getElementById('fb-pop'); if (p) p.hidden = true; } });
  // ---- Alert when the page is out of date or the last refresh had a problem
  let plugSeenMem = '';
  dash.draw('alert', (node) => {
    const row = nowRow();
    const prob = String(row.refreshProblem || '').trim();
    const at = row.refreshedAt ? new Date(String(row.refreshedAt)) : null;
    const hours = at && !isNaN(at) ? (Date.now() - at.getTime()) / 36e5 : null;
    const stale = hours != null && hours > 26;
    node.replaceChildren();
    // A newer plugin: the page updates by itself, the plugin's own instructions don't. Say so once per version.
    const latest = /^\d+\.\d+\.\d+$/.test(String(row.pluginLatest || '')) ? String(row.pluginLatest) : '';
    let seenPlugin = ''; try { seenPlugin = localStorage.getItem('fp-plugin-seen') || ''; } catch (e) {}
    const plug = latest && seenPlugin !== latest && plugSeenMem !== latest;
    if (!prob && !stale && !plug) { node.hidden = true; return; }
    if (plug) {
      const pm = el('p', 'rh-alert-t');
      pm.append(el('strong', '', 'A newer Front Page plugin is out (' + latest + '). '));
      pm.append(document.createTextNode('Your page updates by itself; the plugin does not. Download the file again where you bought it, then in Claude open Plugins, remove Front Page and add the new file.'));
      const ok = el('button', 'rh-padopen', 'Got it'); ok.type = 'button'; ok.setAttribute('data-plugin-seen', latest);
      node.append(pm, ok);
    }
    if (!prob && !stale) { node.hidden = false; return; }
    if (plug) { const br = el('span', ''); br.style.flexBasis = '100%'; br.style.height = '0'; node.append(br); }
    const when = at && !isNaN(at) ? at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' at ' + at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
    const msg = el('p', 'rh-alert-t');
    msg.append(el('strong', '', stale ? 'Out of date. ' : 'The last refresh had a problem. '));
    msg.append(document.createTextNode((stale ? 'Your Front Page last refreshed on ' + when + '. ' : '') + (prob ? prob + ' ' : '') + 'If this keeps happening, check that your email and calendar are still connected (Settings, Connectors) and that the daily refresh is on (Scheduled).'));
    const b = el('button', 'rh-padopen', 'Refresh now'); b.type = 'button'; b.setAttribute('data-refresh-now', '');
    node.append(msg, b); node.hidden = false;
  });
  window.RH.on(document, 'click', (e) => {
    const b = e.target.closest && e.target.closest('[data-plugin-seen]'); if (!b) return;
    plugSeenMem = b.getAttribute('data-plugin-seen') || '';
    try { localStorage.setItem('fp-plugin-seen', plugSeenMem); } catch (err) {}
    dash.draw('alert');
  });
  // ---- First-open guide
  // The guide covers the part of the page in view, and stays there if the page is scrolled or resized under it.
  function placeGuide() { const g = document.getElementById('fp-guide'); if (!g || g.hidden) return; try { const V = RH.view(); g.style.boxSizing = 'border-box'; g.style.width = V.width + 'px'; g.style.height = V.height + 'px'; RH.pin(g, V.left, V.top); } catch (e) {} }
  window.RH.on(document, 'scroll', placeGuide, true);
  window.RH.on(window, 'resize', placeGuide);
  function openGuide() { const g = document.getElementById('fp-guide'); if (!g) return; g.hidden = false; placeGuide(); const b = g.querySelector('[data-guide-close]'); if (b) b.focus(); }
  function closeGuide() { const g = document.getElementById('fp-guide'); if (g) g.hidden = true; try { window.localStorage.setItem('fp-guide-seen', '1'); } catch (e) {} }
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    if (t.closest('[data-guide-open]')) { ev.preventDefault(); openGuide(); return; }
    if (t.closest('[data-guide-close]') || t.id === 'fp-guide') { ev.preventDefault(); closeGuide(); }
  });
  window.RH.on(document, 'keydown', (ev) => { if (ev.key === 'Escape') { const g = document.getElementById('fp-guide'); if (g && !g.hidden) closeGuide(); } });
  setTimeout(() => { let seen = false; try { seen = !!window.localStorage.getItem('fp-guide-seen'); } catch (e) { seen = true; } if (!seen) openGuide(); }, 600);
  function rankPanel(now) {
    const S = RH.state, list = RH.topicList(now);
    const box = el('div', 'rh-rank');
    box.append(el('p', 'rh-rank-note', 'Put what matters most at the top. Click a topic to tell Front Page what to watch for, or to hide or remove it. The next refresh writes the headline and Today in this order too.'));
    const ol = el('ol', 'rh-rank-list');
    list.forEach((t, i) => {
      const k = RH.tkey(t.name), open = S.open === k;
      const li = el('li', 'rh-rank-row' + (t.hidden ? ' rh-rank-off' : '') + (open ? ' rh-rank-open' : ''));
      const top = el('div', 'rh-rank-top');
      top.append(el('span', 'rh-rank-n', t.hidden ? '–' : String(list.slice(0, i + 1).filter((x) => !x.hidden).length)));
      const nb = el('button', 'rh-rank-name'); nb.type = 'button';
      nb.setAttribute('data-rank-act', 'open'); nb.setAttribute('data-rank-i', String(i)); nb.setAttribute('aria-expanded', open ? 'true' : 'false');
      nb.append(el('span', 'rh-rank-nm', t.name));
      if (t.context && !open) nb.append(el('span', 'rh-rank-ctx', t.context));
      else if (t.kind === 'new' && !open) nb.append(el('span', 'rh-rank-ctx', 'New: the next refresh fills it in'));
      top.append(nb);
      const btns = el('span', 'rh-rank-btns');
      const mk = (label, act, dis, aria) => { const b = el('button', 'rh-rank-b', label); b.type = 'button'; b.setAttribute('data-rank-act', act); b.setAttribute('data-rank-i', String(i)); b.setAttribute('aria-label', aria + ' ' + t.name); if (dis) b.disabled = true; return b; };
      btns.append(mk('↑', 'up', i === 0, 'Move up'), mk('↓', 'down', i === list.length - 1, 'Move down'));
      top.append(btns); li.append(top);
      if (open) {
        const more = el('div', 'rh-rank-more');
        const lab = el('label', 'rh-rank-lbl', 'What should Front Page watch for here?'); lab.setAttribute('for', 'rank-ctx');
        const ta = el('textarea', 'rh-rank-ta'); ta.id = 'rank-ctx'; ta.rows = 3; ta.maxLength = 600;
        ta.placeholder = 'For example: applications sent, interviews, recruiter emails, follow-ups due';
        ta.value = S.ctxDraft[k] != null ? S.ctxDraft[k] : t.context;
        ta.setAttribute('data-rank-k', k);
        const row = el('div', 'rh-rank-acts');
        row.append(mk('Save', 'ctx', false, 'Save what to watch for'), mk(t.hidden ? 'Show' : 'Hide', 'hide', false, t.hidden ? 'Show' : 'Hide'), mk('Remove', 'remove', false, 'Remove'));
        more.append(lab, ta, row); li.append(more);
      }
      ol.append(li);
    });
    box.append(ol);
    const form = el('form', 'rh-rank-add'); form.setAttribute('data-rank-add', '');
    const ni = el('input', 'rh-rank-in'); ni.id = 'rank-new-name'; ni.maxLength = 60; ni.placeholder = 'Add a topic, like Job search'; ni.value = S.draft.name; ni.setAttribute('aria-label', 'New topic');
    const ci = el('input', 'rh-rank-in'); ci.id = 'rank-new-ctx'; ci.maxLength = 600; ci.placeholder = 'What to watch for (optional)'; ci.value = S.draft.ctx; ci.setAttribute('aria-label', 'What to watch for');
    const ab = el('button', 'rh-rank-b rh-rank-addb', 'Add'); ab.type = 'submit';
    form.append(ni, ci, ab);
    box.append(form);
    box.append(el('p', 'rh-rank-msg', rankMsg));
    if (S.focus) setTimeout(() => { const f = document.getElementById(S.focus); if (f && document.activeElement !== f) { f.focus(); try { const n = f.value.length; f.setSelectionRange(n, n); } catch (e) {} } }, 0);
    return box;
  }
  function saveRank(arr) {
    clearTimeout(rankTimer);
    rankMsg = 'Saving…';
    document.querySelectorAll('.rh-rank-msg').forEach((n) => { n.textContent = rankMsg; });
    rankTimer = setTimeout(async () => {
      let ok = true;
      try { const db = await claude.use('db'); if (!db) throw new Error('no db'); await window.RH.wt(db.doc('data/hub/outreach/now').update({ priorities: arr, prioritiesAt: new Date().toISOString() })); } catch (e) { ok = false; }
      RH.state.priBusy = false;
      rankMsg = ok ? 'Saved.' : 'Couldn’t save. Your changes show here until you reload.';
      document.querySelectorAll('.rh-rank-msg').forEach((n) => { n.textContent = rankMsg; });
    }, 700);
  }
  function curRemoved() { return (RH.state.pri || RH.asList(summaryNow.priorities)).filter((q) => q && q.removed).map((q) => String(q.name)); }
  function commitTopics(list, removed) {
    const keys = {}; list.forEach((x) => { keys[RH.tkey(x.name)] = 1; });
    const rem = removed.filter((n, j, a) => !keys[RH.tkey(n)] && a.findIndex((m) => RH.tkey(m) === RH.tkey(n)) === j);
    const arr = list.map((x, n) => { const o = { name: x.name, rank: n + 1, hidden: !!x.hidden }; if (x.context) o.context = x.context; return o; })
      .concat(rem.map((n) => ({ name: n, rank: 999, removed: true })));
    RH.state.pri = arr; RH.state.priBusy = true;
    saveRank(arr);
    dash.draw('page'); dash.draw('detail');
  }
  window.RH.on(document, 'change', (ev) => { const t = ev.target; if (!t || t.id !== 'rank-ctx' || !t.closest) return; const row = t.closest('.rh-rank-row'); const b = row && row.querySelector('[data-rank-act="ctx"]'); if (b) b.click(); });
  window.RH.on(document, 'focusin', (ev) => { const t = ev.target; RH.state.focus = t && t.closest && t.closest('.rh-rank') && t.id ? t.id : ''; });
  window.RH.on(document, 'input', (ev) => {
    const t = ev.target; if (!t || !t.closest || !t.closest('.rh-rank')) return;
    if (t.id === 'rank-new-name') RH.state.draft.name = t.value;
    else if (t.id === 'rank-new-ctx') RH.state.draft.ctx = t.value;
    else if (t.id === 'rank-ctx') RH.state.ctxDraft[t.getAttribute('data-rank-k')] = t.value;
  });
  window.RH.on(document, 'submit', (ev) => {
    const f = ev.target; if (!f || !f.hasAttribute || !f.hasAttribute('data-rank-add')) return;
    ev.preventDefault();
    const S = RH.state;
    const name = String(S.draft.name || '').replace(/\s+/g, ' ').trim().slice(0, 60), ctx = String(S.draft.ctx || '').trim().slice(0, 600);
    if (!name) { rankMsg = 'Type a name for the topic first.'; document.querySelectorAll('.rh-rank-msg').forEach((n) => { n.textContent = rankMsg; }); return; }
    const list = RH.topicList(summaryNow);
    if (list.length >= 20) { rankMsg = 'You can have up to 20 topics. Remove one first.'; document.querySelectorAll('.rh-rank-msg').forEach((n) => { n.textContent = rankMsg; }); return; }
    const hit = list.find((x) => RH.tkey(x.name) === RH.tkey(name));
    if (hit) { hit.hidden = false; if (ctx) hit.context = ctx; }
    else list.push({ name, kind: 'new', hidden: false, context: ctx });
    S.draft = { name: '', ctx: '' }; S.focus = 'rank-new-name';
    commitTopics(list, curRemoved().filter((n) => RH.tkey(n) !== RH.tkey(name)));
  });
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-rank-toggle],[data-rank-act]') : null;
    if (!t) return;
    ev.preventDefault();
    const S = RH.state;
    if (t.hasAttribute('data-rank-toggle')) { S.rankOpen = !S.rankOpen; S.open = ''; S.focus = ''; rankMsg = ''; dash.draw('page'); return; }
    const list = RH.topicList(summaryNow), i = +t.getAttribute('data-rank-i'), act = t.getAttribute('data-rank-act');
    const cur = list[i]; if (!cur) return;
    const k = RH.tkey(cur.name);
    if (act === 'open') { S.open = S.open === k ? '' : k; S.focus = S.open ? 'rank-ctx' : ''; dash.draw('page'); return; }
    let removed = curRemoved(), focusSel = '';
    if (act === 'up' && i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); focusSel = '[data-rank-act="up"][data-rank-i="' + (i - 1) + '"]'; }
    else if (act === 'down' && i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); focusSel = '[data-rank-act="down"][data-rank-i="' + (i + 1) + '"]'; }
    else if (act === 'hide') { cur.hidden = !cur.hidden; focusSel = '[data-rank-act="hide"][data-rank-i="' + i + '"]'; }
    else if (act === 'ctx') { const v = S.ctxDraft[k] != null ? S.ctxDraft[k] : cur.context; cur.context = String(v || '').trim().slice(0, 600); delete S.ctxDraft[k]; S.open = ''; S.focus = ''; focusSel = '[data-rank-act="open"][data-rank-i="' + i + '"]'; }
    else if (act === 'remove') { list.splice(i, 1); if (cur.kind !== 'new') removed = removed.concat([cur.name]); delete S.ctxDraft[k]; S.open = ''; S.focus = ''; }
    else return;
    S.focus = '';
    commitTopics(list, removed);
    if (focusSel) try { const nb = document.querySelector(focusSel); if (nb && !nb.disabled) nb.focus(); } catch (e) {}
  });
  window.FPX = { rankPanel, markLine, setSummaryNow: (n) => { summaryNow = n || {}; }, getSummaryNow: () => summaryNow };
})();
