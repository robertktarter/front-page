
(function () {
  const { el, unskel, daysUntil, inWords, fmtDay, safeUrl } = window.RH;
  const LINKS = [['doc', 'Project doc'], ['app', 'App'], ['demo', 'Demo'], ['site', 'Site'], ['extra', null]];
  let swapSlot = -1;
  // Which cards sit on the front is saved in the page data (each card's order and hidden), so every device and Claude see the same thing.
  // Swaps used to be kept only in this browser; that old copy is no longer read.
  try { window.localStorage.removeItem('dash-slots'); } catch (e) {}
  function slotIds(sorted, n) {
    return sorted.filter((p) => !p.hidden).map((p) => p.id).slice(0, n);
  }
  async function saveCard(id, fields) {
    try { const db = await claude.use('db'); if (!db) throw new Error('no db'); await window.RH.wt(db.doc('data/hub/projects/' + id).update(fields)); return true; } catch (e) { return false; }
  }
  dash.draw('swapmenu', (node) => {
    const r = dash.data('projects');
    node.replaceChildren();
    if (swapSlot < 0 || r.status !== 'ok') return;
    const sorted = r.data.filter((p) => !p.off).sort((a, b) => (+a.order || 99) - (+b.order || 99));
    const grid = document.querySelector('[data-draw="projects"]');
    const n = Math.max(1, parseInt(grid && grid.getAttribute('data-slots'), 10) || 3);
    const cur = slotIds(sorted, n);
    node.append(el('p', 'rh-menu-h', 'Show in this slot'));
    for (const p of sorted) {
      const b = el('button', 'rh-menu-i', p.name || p.id);
      b.type = 'button'; b.setAttribute('role', 'menuitem'); b.setAttribute('data-pick', p.id);
      if (cur[swapSlot] === p.id) b.setAttribute('aria-current', 'true');
      else if (cur.indexOf(p.id) >= 0) b.append(el('span', 'rh-menu-n', 'on the page'));
      node.append(b);
    }
  });
  function closeMenu() { swapSlot = -1; document.querySelectorAll('#swap-menu').forEach((m) => { m.hidden = true; }); }
  function openMenu(slot, x, y) {
    swapSlot = slot;
    dash.draw('swapmenu');
    document.querySelectorAll('#swap-menu').forEach((m) => {
      m.hidden = false;
      const host = m.offsetParent || document.querySelector('.rh');
      const pr = host && host.getBoundingClientRect ? host.getBoundingClientRect() : { left: 0, top: 0, width: 9999 };
      const w = m.offsetWidth || 240;
      m.style.left = Math.max(0, Math.min(x - pr.left, (pr.width || 9999) - w)) + 'px';
      m.style.top = Math.max(0, y - pr.top) + 'px';
    });
  }
  function pick(id) {
    const r = dash.data('projects'); if (r.status !== 'ok' || swapSlot < 0) return;
    const sorted = r.data.filter((p) => !p.off).sort((a, b) => (+a.order || 99) - (+b.order || 99));
    const grid = document.querySelector('[data-draw="projects"]');
    const n = Math.max(1, parseInt(grid && grid.getAttribute('data-slots'), 10) || 3);
    const cur = slotIds(sorted, n);
    const outId = cur[swapSlot];
    const a = sorted.find((p) => p.id === id), b = sorted.find((p) => p.id === outId);
    if (!a || !b || a === b) { closeMenu(); return; }
    const writes = [];
    if (cur.indexOf(id) >= 0) {
      // Both on the front: trade places.
      const ao = a.order, bo = b.order;
      a.order = bo; b.order = ao;
      writes.push([a.id, { order: bo }], [b.id, { order: ao }]);
    } else {
      // Bring a card in: it takes the slot's place, and the card it replaces leaves the front (it can come back the same way).
      a.order = b.order; a.hidden = false; b.hidden = true;
      writes.push([a.id, { order: b.order, hidden: false }], [b.id, { hidden: true }]);
    }
    closeMenu();
    dash.draw('projects');
    Promise.all(writes.map(([k, f]) => saveCard(k, f))).then((oks) => { if (oks.some((x) => !x)) document.querySelectorAll('#swap-fail').forEach((m) => { m.hidden = false; }); });
  }
  window.RH.on(document, 'contextmenu', (ev) => {
    const c = ev.target && ev.target.closest ? ev.target.closest('.rh-card[data-slot]') : null;
    if (!c) return;
    ev.preventDefault();
    openMenu(parseInt(c.getAttribute('data-slot'), 10) || 0, ev.clientX, ev.clientY);
  });
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    const sw = t.closest('[data-swap]');
    if (sw) { ev.preventDefault(); ev.stopPropagation(); const b = sw.getBoundingClientRect(); openMenu(parseInt(sw.getAttribute('data-swap'), 10) || 0, b.left, b.bottom + 6); return; }
    const pk = t.closest('[data-pick]');
    if (pk) { ev.preventDefault(); pick(pk.getAttribute('data-pick')); return; }
    if (!t.closest('#swap-menu')) closeMenu();
  }, true);
  window.RH.on(document, 'keydown', (ev) => { if (ev.key === 'Escape') closeMenu(); });

  dash.draw('projects', (node) => {
    const r = dash.data('projects');
    unskel(node, r);
    node.replaceChildren();
    if (r.status === 'error') { node.append(el('p', 'rh-fail', 'Cards didn’t load.')); return; }
    if (r.status !== 'ok') { node.textContent = '—'; return; }
    const o0 = dash.data('outreach'); const nowRow0 = (o0.status === 'ok' && o0.data && o0.data.length ? o0.data[0] : null) || {};
    const sorted = r.data.filter((p) => !p.off).sort((a, b) => (+a.order || 99) - (+b.order || 99));
    const nSlots = Math.max(1, parseInt(node.getAttribute('data-slots'), 10) || 3);
    const list = slotIds(sorted, nSlots).map((id) => sorted.find((p) => p.id === id)).filter(Boolean);
    const showAll = node.classList.contains('rh-all');
    let shown = 0;
    for (const p of list) {
      const card = el('article', 'rh-card');
      shown++;
      card.id = 'p-' + p.id;
      card.setAttribute('data-slot', String(shown - 1));
      card.dataset.lv = p.level || 'muted';
      const top = el('div', 'rh-card-top');
      const nm = el('h3', 'rh-card-name');
      const open = el('a', 'rh-card-open', p.name || p.id);
      open.href = '#card-' + p.id; open.setAttribute('data-open-card', p.id);
      nm.append(open);
      const sw = el('button', 'rh-swap', '▾');
      sw.type = 'button'; sw.setAttribute('data-swap', String(shown - 1)); sw.setAttribute('aria-label', 'Change this card');
      nm.append(sw);
      const si = srcInfo(p);
      const pill = el('span', 'rh-pill', si && si.stale ? (si.when ? 'Not checked since ' + si.when.split(',')[0] : 'Not checked yet') : (p.status || ''));
      if (si && si.stale) pill.setAttribute('data-stale', '');
      if (si && si.tier && !si.stale) { const tg = el('span', 'rh-pill-tier', TIERS[si.tier][0]); tg.title = TIERS[si.tier][1]; pill.textContent = ''; pill.append(tg); if (/sample/i.test(String(p.status || ''))) pill.append(el('span', 'rh-pill-tier rh-pill-sample', 'Sample')); pill.setAttribute('data-tiered', ''); }
      pill.dataset.lv = p.level || 'muted';
      top.append(nm, pill);
      const byHand = p.numManual != null && p.numManual !== '';
      const figure = byHand ? p.numManual : p.num;
      if (figure != null && figure !== '') {
        const nb = el('div', 'rh-card-num');
        nb.id = 'num-' + p.id;
        if (byHand) nb.setAttribute('data-by-hand', '');
        nb.append(el('span', 'rh-card-fig', window.RH.fmtFig(figure)), el('span', 'rh-card-cap', (p.numLabel || '') + (byHand ? ' · by hand' : '')));
        top.append(nb);
      }
      card.append(top);
      if (p.summary) card.append(el('p', 'rh-card-sum', p.summary));
      let items = p.items;
      if (!Array.isArray(items) || !items.length) {
        items = String(p.bullets || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => { const k = s.indexOf('|'); return k < 0 ? { label: s, value: '' } : { label: s.slice(0, k).trim(), value: s.slice(k + 1).trim() }; });
      }
      // A line marked on this card's own page hides the bullet about the same thing here (matched by its name).
      const lineOf = (it) => (String((it && it.label) || '') + ' ' + String((it && it.value) || '')).trim();
      items = items.filter((it) => !RH.isDismissed(nowRow0, lineOf(it)) && !RH.isDismissedOn(nowRow0, p.id, it && it.label));
      if (items.length) {
        const ul = el('ul', 'rh-items');
        for (const it of items.slice(0, 8)) {
          const li = el('li', 'rh-item');
          li.append(el('span', 'rh-item-l', String((it && it.label) || '')), el('span', 'rh-item-v', String((it && it.value) || '')));
          ul.append(li);
        }
        card.append(ul);
      }
      if (p.next) {
        const nx = el('div', 'rh-next');
        nx.append(el('span', 'rh-next-lbl', 'Next'), el('span', 'rh-next-txt', p.next));
        const n = daysUntil(p.nextDate);
        if (n != null) nx.append(el('span', 'rh-count', fmtDay(p.nextDate) + ' · ' + inWords(n)));
        card.append(nx);
      }
      const links = el('div', 'rh-links');
      for (const [k, label] of LINKS) {
        const u = safeUrl(p[k]);
        if (!u) continue;
        const a = el('a', 'rh-link', p[k + 'Label'] || label || 'Open');
        a.href = u; a.target = '_blank'; a.rel = 'noopener';
        links.append(a);
      }
      if (links.childNodes.length) card.append(links);
      const age = p.lastUpdated ? -daysUntil(p.lastUpdated) : null;
      const upd = si && si.tier ? el('span', 'rh-upd rh-tierline', si.short) : el('span', 'rh-upd', p.lastUpdated ? 'Section updated ' + fmtDay(p.lastUpdated) + (p.owner ? ' by the ' + p.owner + ' chat' : '') : 'Section has no update date' + (p.owner ? ' (' + p.owner + ' chat)' : ''));
      if (si && si.tier ? si.stale : (!p.lastUpdated || age > 1)) upd.setAttribute('data-stale', '');
      card.append(upd);
      node.append(card);
    }
  });

  const TIERS = {
    manual: ['Manual', 'You keep this card up to date yourself: type in the notepad, use Edit text, or tell Claude. It never goes out of date on its own.'],
    browser: ['Browser', 'Claude reads this through the browser on your computer, where you are signed in. It updates only when your computer is on with the Claude app open.'],
    connector: ['Connector', 'Claude reads this through a direct connection to the service. It updates on schedule, even with your computer off.']
  };
  function tierOf(p) { const k = String(p.tier || '').toLowerCase(); return TIERS[k] ? k : ''; }
  function srcInfo(p) {
    const tier = tierOf(p);
    const kind = tier === 'manual' ? 'hand' : String(p.sourceKind || (tier ? 'scheduled' : ''));
    const name = String(p.source || '');
    if (!kind && !name && !tier) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(p.checkedAt || ''));
    let when = '', stale = false;
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
      const h = d.getHours(), mi = String(d.getMinutes()).padStart(2, '0');
      when = fmtDay(m[1] + '-' + m[2] + '-' + m[3]) + ', ' + ((h % 12) || 12) + ':' + mi + (h < 12 ? ' AM' : ' PM');
      stale = kind !== 'hand' && (Date.now() - d.getTime()) > 26 * 3600 * 1000;
    } else if (kind === 'scheduled' || kind === 'live') stale = true;
    const how = kind === 'hand' ? 'Entered by hand' : kind === 'live' ? 'Read live when the page opens' : kind === 'scheduled' ? 'Checked on a schedule' : '';
    const parts = [];
    if (tier) parts.push(TIERS[tier][0]);
    if (name) parts.push(kind === 'hand' || tier ? name : 'From ' + name);
    if (when) parts.push((kind === 'hand' ? 'entered ' : 'checked ') + when);
    else if (kind !== 'hand') parts.push('never checked');
    if (how && !tier) parts.push(how);
    const short = [];
    if (tier) short.push(TIERS[tier][0]);
    if (name) short.push(name.split(',')[0]);
    if (when) short.push((kind === 'hand' ? 'entered ' : 'checked ') + when);
    else if (kind !== 'hand') short.push('never checked');
    return { text: parts.join(' · '), short: short.join(' · '), stale, when, tier };
  }
  let pageId = '';
  let editing = false, edBlocks = [];
  const localPages = {};
  const ED = {
    title: ['Headline', [['a', 'Headline', 0]]],
    lead: ['Lead', [['a', 'One or two sentences under the headline', 1]]],
    num: ['Number', [['a', '12', 0, 'rh-ed-s'], ['b', 'what it counts', 0]]],
    h: ['Section', [['a', 'Section title', 0]]],
    item: ['Entry', [['a', 'Name', 0, 'rh-ed-m'], ['b', 'Small tag (optional)', 0, 'rh-ed-m'], ['c', 'A sentence or two', 1]]],
    time: ['Dated line', [['a', 'When', 0, 'rh-ed-m'], ['b', 'What', 0]]],
    li: ['List row', [['a', 'Label', 0, 'rh-ed-m'], ['b', 'Text', 0]]],
    p: ['Paragraph', [['a', 'Text', 1]]],
    link: ['Link', [['a', 'Label', 0, 'rh-ed-m'], ['b', 'https://…', 0]]],
    card: ['Another card', [['a', '', 2]]],
  };
  function clean(s) { return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim(); }
  function bar(s) { return clean(s).replace(/\|/g, '/'); }
  function serialize(blocks) {
    const out = [];
    for (const b of blocks) {
      const a = clean(b.a), b2 = clean(b.b), c = clean(b.c);
      if (b.t === 'title') { if (a) out.push('# ' + a); }
      else if (b.t === 'lead') { if (a) out.push('> ' + a); }
      else if (b.t === 'num') { if (a) out.push('= ' + bar(b.a) + '|' + b2); }
      else if (b.t === 'h') { if (a) out.push('## ' + a); }
      else if (b.t === 'item') { if (a) out.push('* ' + bar(b.a) + '|' + bar(b.b) + '|' + c); }
      else if (b.t === 'time') { if (a || b2) out.push('@ ' + bar(b.a) + '|' + b2); }
      else if (b.t === 'li') { if (a || b2) out.push('- ' + bar(b.a) + '|' + b2); }
      else if (b.t === 'link') { if (b2) out.push('~ ' + bar(b.a) + '|' + b2); }
      else if (b.t === 'card') { if (a) out.push('+ ' + a); }
      else if (a) out.push(/^(# |## |> |= |- |@ |~ |\+ |\* )/.test(a) ? ' ' + a : a);
    }
    return out.join('\n');
  }
  let designing = false, dz = null, selBox = -1, dzBlocks = null, dzTextChanged = false, workDirty = false;
  const localLayouts = {};
  dash.onData(() => { const r = dash.data('projects'); if (r.status !== 'ok') return; (r.data || []).forEach((q) => { if (!q || !q.id) return; if (localLayouts[q.id] != null && String(q.layout || '') === localLayouts[q.id]) delete localLayouts[q.id]; if (localPages[q.id] != null && String(q.page || '') === localPages[q.id]) delete localPages[q.id]; }); try { pinSync(); } catch (e) {} });
  const CW = 1200;
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section'; }
  function readLayout(p) {
    const raw = localLayouts[p.id] != null ? localLayouts[p.id] : p.layout;
    if (!raw) return null;
    try { const v = JSON.parse(String(raw)); return v && v.v === 2 && Array.isArray(v.boxes) && v.boxes.length ? v : null; } catch (e) { return null; }
  }
  function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : d; }
  function applyCanvas(node, layout, design) {
    const head = [], secs = {}, order = [], names = {}, extra = [];
    let nums = null;
    for (const ch of Array.from(node.childNodes)) {
      const cl = ch.classList;
      if (cl && cl.contains('rh-pg-nums') && !nums) nums = ch;
      else if (cl && cl.contains('rh-pg-secs')) {
        for (const s of Array.from(ch.children)) {
          const h = s.querySelector('.rh-pg-h');
          let id = slug(h ? h.textContent : '');
          while (secs[id]) id += '-2';
          secs[id] = s; names[id] = h ? h.textContent : 'Section'; order.push(id);
        }
      } else if (!nums && !order.length) head.push(ch);
      else extra.push(ch);
    }
    const nr = node.getBoundingClientRect ? node.getBoundingClientRect() : { left: 0, top: 0, width: 0 };
    const width = nr.width || node.clientWidth || 0;
    const s = width ? width / CW : 1;
    const narrow = !!(window.matchMedia && window.matchMedia('(max-width:820px)').matches);
    const rectOf = (els) => {
      let l = Infinity, tp = Infinity, rgt = -Infinity, bt = -Infinity;
      for (const e of els) { if (!e.getBoundingClientRect) continue; const q = e.getBoundingClientRect(); if (!q.width && !q.height) continue; l = Math.min(l, q.left); tp = Math.min(tp, q.top); rgt = Math.max(rgt, q.right); bt = Math.max(bt, q.bottom); }
      if (!isFinite(l)) return null;
      return { x: Math.round((l - nr.left) / s), y: Math.round((tp - nr.top) / s), w: Math.round((rgt - l) / s), h: Math.round((bt - tp) / s) };
    };
    const lay = { v: 2, W: CW, boxes: (layout && Array.isArray(layout.boxes) ? layout.boxes : []).filter((b) => b && typeof b === 'object' && typeof b.k === 'string').map((b) => Object.assign({}, b)) };
    let fallY = lay.boxes.reduce((m, b) => Math.max(m, num(b.y, 0) + num(b.h, 120)), 0);
    const place = (k, id, els, full) => {
      if (lay.boxes.some((b) => b.k === k && (id == null || b.id === id))) return;
      const q = rectOf(els);
      const b = q && layout == null ? { k, x: full ? 0 : Math.max(0, q.x - 12), y: Math.max(0, q.y - 10), w: full ? CW : Math.min(CW, Math.max(120, q.w + 24)), h: Math.max(40, q.h + 20) } : { k, x: 0, y: fallY + 24, w: CW, h: 200 };
      if (!(q && layout == null)) fallY = b.y + b.h;
      if (id != null) b.id = id;
      lay.boxes.push(b);
    };
    place('head', null, head, true);
    if (nums) place('nums', null, [nums], true);
    for (const id of order) place('sec', id, [secs[id]], false);
    const cv = el('div', 'rh-cv' + (design ? ' rh-cv-design' : '') + (narrow ? ' rh-cv-stack' : ''));
    const LABEL = { head: 'Headline', nums: 'Numbers', text: 'Text box', rule: 'Line', vline: 'Line' };
    const idx = lay.boxes.map((b, i) => i);
    if (narrow) idx.sort((a, b2) => num(lay.boxes[a].y, 0) - num(lay.boxes[b2].y, 0) || num(lay.boxes[a].x, 0) - num(lay.boxes[b2].x, 0));
    for (const i of idx) {
      const b = lay.boxes[i];
      if (b.k === 'sec' && !secs[b.id]) continue;
      if (b.k === 'nums' && !nums) continue;
      if (b.off && !design) continue;
      const line = b.k === 'rule' || b.k === 'vline';
      const box = el('div', 'rh-cbox rh-cbox-' + b.k);
      box.setAttribute('data-box', String(i));
      if (!narrow) {
        box.style.left = Math.round(num(b.x, 0) * s) + 'px';
        box.style.top = Math.round(num(b.y, 0) * s) + 'px';
        box.style.width = Math.max(b.k === 'vline' ? 2 : 40, Math.round(num(b.w, 200) * s)) + 'px';
        if (b.k === 'vline') box.style.height = Math.max(20, Math.round(num(b.h, 200) * s)) + 'px';
        else if (!line && b.h) box.style.minHeight = Math.round(num(b.h, 0) * s) + 'px';
      }
      if (b.b) box.classList.add('rh-box-b');
      if (b.off) box.classList.add('rh-box-off');
      if (design && selBox === i) box.classList.add('rh-sel');
      if (num(b.w, CW) <= 700) box.classList.add('rh-box-n');
      if (num(b.w, CW) <= 360) box.classList.add('rh-box-xn');
      if (design) {
        const barEl = el('div', 'rh-box-bar'); barEl.setAttribute('data-box-drag', String(i));
        barEl.append(el('span', 'rh-box-name', b.k === 'sec' ? names[b.id] : LABEL[b.k] || 'Box'));
        const acts = b.k === 'rule' || b.k === 'vline' ? [['thick', 'Thick', !!b.thick], ['turn', 'Turn', false]] : [['border', 'Box', !!b.b]];
        for (const [act, label, on] of acts) { const bt = el('button', 'rh-box-bt', label); bt.type = 'button'; bt.setAttribute('data-box-act', act); bt.setAttribute('data-box-i', String(i)); bt.setAttribute('aria-pressed', on ? 'true' : 'false'); barEl.append(bt); }
        const custom = b.k === 'text' || line;
        const del = el('button', 'rh-box-bt', custom ? '×' : (b.off ? 'Show' : 'Hide')); del.type = 'button'; del.setAttribute('data-box-act', 'del'); del.setAttribute('data-box-i', String(i)); del.setAttribute('aria-label', custom ? 'Remove this box' : (b.off ? 'Show this box' : 'Hide this box'));
        barEl.append(del);
        box.append(barEl);
      }
      const body = el('div', 'rh-box-body');
      if (b.k === 'head') head.forEach((n) => body.append(n));
      else if (b.k === 'nums') body.append(nums);
      else if (b.k === 'sec') { const sc = secs[b.id]; sc.classList.remove('rh-pg-full'); body.append(sc); }
      else if (b.k === 'text') {
        if (design) {
          const ti = el('input', 'rh-ed-in'); ti.type = 'text'; ti.value = b.title || ''; ti.placeholder = 'Title (optional)'; ti.setAttribute('data-box-f', 'title'); ti.setAttribute('data-box-i', String(i)); ti.setAttribute('aria-label', 'Text box title');
          const ta = el('textarea', 'rh-ed-in rh-ed-ta'); ta.rows = 3; ta.value = b.text || ''; ta.placeholder = 'Your text'; ta.setAttribute('data-box-f', 'text'); ta.setAttribute('data-box-i', String(i)); ta.setAttribute('aria-label', 'Text box text');
          const wrap = el('div', 'rh-ed-fields'); wrap.append(ti, ta); body.append(wrap);
        } else {
          if (b.title) body.append(el('h3', 'rh-pg-cname', String(b.title)));
          if (b.text) body.append(el('p', 'rh-pg-p', String(b.text)));
        }
      }
      else if (b.k === 'rule') body.append(el('div', 'rh-rule' + (b.thick ? ' rh-rule-t' : '')));
      else if (b.k === 'vline') body.append(el('div', 'rh-vrule' + (b.thick ? ' rh-rule-t' : '')));
      box.append(body);
      if (design && !narrow) {
        for (const m of (b.k === 'rule' ? ['l', 'r'] : b.k === 'vline' ? ['t', 'b'] : ['l', 'r', 't', 'b', 'tl', 'tr', 'bl', 'br'])) { const rz = el('span', 'rh-cz rh-cz-' + m); rz.setAttribute('data-box-rz', String(i)); rz.setAttribute('data-rz-m', m); rz.setAttribute('aria-hidden', 'true'); box.append(rz); }
      }
      cv.append(box);
    }
    node.replaceChildren(cv);
    extra.forEach((n) => node.append(n));
    if (!narrow) {
      let maxB = 0;
      for (const bx of Array.from(cv.children)) maxB = Math.max(maxB, (bx.offsetTop || 0) + (bx.offsetHeight || 0));
      if (!maxB) maxB = lay.boxes.reduce((m, b) => Math.max(m, (num(b.y, 0) + num(b.h, 120)) * s), 0);
      cv.style.height = Math.round(maxB + (design ? 260 : 30)) + 'px';
    }
    return lay;
  }
  function startDesign() {
    const p = cardRow(); if (!p) return;
    dz = readLayout(p); selBox = -1;
    const text0 = localPages[p.id] != null ? localPages[p.id] : p.page;
    let b0 = parsePage(text0);
    if (!b0.length) b0 = autoPage(p);
    if (!b0.some((b) => b.t === 'title')) b0.unshift({ t: 'title', a: String(p.name || p.id) });
    dzBlocks = b0.map((b) => ({ t: b.t, a: b.a || '', b: b.b || '', c: b.c || '' })); dzTextChanged = false;
    designing = true; editing = false; workDirty = false;
    document.querySelectorAll('#dz-bad').forEach((n) => { n.hidden = true; });
    showEdit(); dash.draw('page');
  }
  async function saveDesign() {
    const p = cardRow(); if (!p || !dz) return;
    const R = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(num(v, lo))));
    const keep = dz.boxes.map((b) => { const o = { k: b.k, x: R(b.x, 0, CW - 20), y: R(b.y, 0, 20000), w: R(b.w, 2, CW), h: R(b.h, 0, 20000) }; if (b.id) o.id = String(b.id); if (b.b) o.b = 1; if (b.off) o.off = 1; if (b.thick) o.thick = 1; if (b.k === 'text') { o.title = clean(b.title).slice(0, 200); o.text = clean(b.text).slice(0, 2000); } return o; });
    const text = JSON.stringify({ v: 2, W: CW, boxes: keep });
    let ok = true;
    const fields = { layout: text, layoutEditedAt: new Date().toISOString() };
    const pageText = dzTextChanged && dzBlocks ? serialize(dzBlocks) : null;
    if (pageText != null) { fields.page = pageText; fields.pageEditedAt = fields.layoutEditedAt; fields.pageEditedOnPage = true; }
    try { const db = await claude.use('db'); await window.RH.wt(db.doc('data/hub/projects/' + p.id).update(fields)); } catch (e) { ok = false; }
    if (!ok) { document.querySelectorAll('#dz-bad').forEach((n) => { n.hidden = false; }); return; }
    localLayouts[p.id] = text;
    if (pageText != null) { localPages[p.id] = pageText; delete unpinned[p.id]; }
    dzBlocks = null; dzTextChanged = false; workDirty = false;
    designing = false; showEdit(); dash.draw('page');
  }
  let grab = null;
  const SNAP = 5;
  window.RH.on(document, 'pointerdown', (ev) => {
    if (!designing || !dz || !ev.target || !ev.target.closest) return;
    const box = ev.target.closest('.rh-cv-design [data-box]');
    if (!box) { if (selBox >= 0 && !ev.target.closest('#dz')) { selBox = -1; document.querySelectorAll('.rh-sel').forEach((n) => n.classList.remove('rh-sel')); } return; }
    const rz = ev.target.closest('[data-box-rz]');
    const i = +box.getAttribute('data-box');
    const b = dz.boxes[i]; if (!b) return;
    document.querySelectorAll('.rh-sel').forEach((n) => n.classList.remove('rh-sel'));
    selBox = i; box.classList.add('rh-sel');
    if (!rz && ev.target.closest('button,input,textarea,select,[data-bi]')) return;
    const cv = box.closest('.rh-cv'); if (!cv) return;
    const width = cv.getBoundingClientRect().width || cv.clientWidth || 0;
    const s = width ? width / CW : 1;
    grab = { i, box, mode: rz ? rz.getAttribute('data-rz-m') : 'move', sx: ev.clientX, sy: ev.clientY, x: num(b.x, 0), y: num(b.y, 0), w: num(b.w, 200), h: num(b.h, 0) || Math.round((box.offsetHeight || 120) / s), s, moved: false };
    ev.preventDefault();
  });
  window.RH.on(document, 'pointermove', (ev) => {
    if (!grab || !dz) return;
    const b = dz.boxes[grab.i]; if (!b) return;
    if (!grab.moved) { if (Math.abs(ev.clientX - grab.sx) + Math.abs(ev.clientY - grab.sy) < 3) return; grab.moved = true; grab.box.classList.add('rh-box-moving'); }
    const dx = (ev.clientX - grab.sx) / grab.s, dy = (ev.clientY - grab.sy) / grab.s;
    const sn = (v) => Math.round(v / SNAP) * SNAP;
    const m = grab.mode, st = grab.box.style, minW = b.k === 'rule' ? 20 : b.k === 'vline' ? 2 : 80, minH = 20;
    if (m === 'move') {
      b.x = Math.max(0, Math.min(CW - Math.min(num(b.w, 200), CW), sn(grab.x + dx)));
      b.y = Math.max(0, sn(grab.y + dy));
    } else {
      const right = grab.x + grab.w, bottom = grab.y + grab.h;
      if (m.indexOf('r') >= 0) b.w = Math.max(minW, Math.min(CW - grab.x, sn(grab.w + dx)));
      if (m.indexOf('l') >= 0) { const nx = Math.max(0, Math.min(right - minW, sn(grab.x + dx))); b.x = nx; b.w = right - nx; }
      if (m.indexOf('b') >= 0) b.h = Math.max(minH, sn(grab.h + dy));
      if (m.indexOf('t') >= 0) { const ny = Math.max(0, Math.min(bottom - minH, sn(grab.y + dy))); b.y = ny; b.h = bottom - ny; }
    }
    st.left = Math.round(num(b.x, 0) * grab.s) + 'px'; st.top = Math.round(num(b.y, 0) * grab.s) + 'px';
    if (m !== 'move') {
      st.width = Math.max(b.k === 'vline' ? 2 : 40, Math.round(num(b.w, 200) * grab.s)) + 'px';
      if (m.indexOf('t') >= 0 || m.indexOf('b') >= 0) { if (b.k === 'vline') st.height = Math.round(b.h * grab.s) + 'px'; else if (b.k !== 'rule') st.minHeight = Math.round(b.h * grab.s) + 'px'; }
    }
  });
  window.RH.on(document, 'pointerup', () => {
    if (!grab) return;
    const g = grab; grab = null;
    if (!g.moved) return;
    if (dz && g.mode === 'move' && dz.boxes[g.i]) { const it = dz.boxes.splice(g.i, 1)[0]; dz.boxes.push(it); selBox = dz.boxes.length - 1; }
    dash.draw('page');
  });
  window.RH.on(window, 'resize', () => { if (pageId && pageId[0] !== '~') dash.draw('page'); });
  window.RH.on(document, 'input', (ev) => {
    const t = ev.target; if (!t || !t.getAttribute || !designing) return;
    const bi = t.getAttribute('data-bi');
    if (bi != null && dzBlocks && dzBlocks[+bi]) { dzBlocks[+bi][t.getAttribute('data-bf')] = String(t.textContent || '').replace(/\s+/g, ' ').trim(); dzTextChanged = true; return; }
    if (!dz) return;
    const f = t.getAttribute('data-box-f'); if (!f) return;
    const b = dz.boxes[+t.getAttribute('data-box-i')]; if (b) b[f] = t.value;
  });
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-box-act],[data-dz-add],[data-dz-save],[data-dz-cancel],[data-dz-reset],[data-dz-words]') : null;
    if (!t) return;
    ev.preventDefault();
    if (t.hasAttribute('data-dz-save')) { saveDesign(); return; }
    if (t.hasAttribute('data-dz-cancel')) { designing = false; workDirty = false; showEdit(); dash.draw('page'); return; }
    if (t.hasAttribute('data-dz-words')) { designing = false; dash.draw('page'); startEdit(false); return; }
    if (t.hasAttribute('data-dz-reset')) { dz = null; selBox = -1; dash.draw('page'); return; }
    if (!dz) return;
    if (t.hasAttribute('data-dz-add')) {
      const k = t.getAttribute('data-dz-add');
      dz.boxes.push(k === 'text' ? { k: 'text', x: 40, y: 20, w: 380, h: 160, b: 1, title: '', text: '' } : k === 'vline' ? { k: 'vline', x: 600, y: 20, w: 2, h: 300 } : { k: 'rule', x: 40, y: 20, w: 500, h: 2 });
      selBox = dz.boxes.length - 1; workDirty = true;
      dash.draw('page');
      if (k === 'text') { const ta = document.querySelector('[data-box-f="text"][data-box-i="' + selBox + '"]'); if (ta && ta.focus) ta.focus(); else if (t.blur) t.blur(); } else if (t.blur) t.blur();
      return;
    }
    const i = +t.getAttribute('data-box-i'); const b = dz.boxes[i]; if (!b) return;
    const act = t.getAttribute('data-box-act');
    if (act === 'border') b.b = b.b ? 0 : 1;
    else if (act === 'thick') b.thick = b.thick ? 0 : 1;
    else if (act === 'turn') { if (b.k === 'rule') { b.k = 'vline'; b.h = Math.max(60, num(b.w, 300)); b.w = 2; } else { b.k = 'rule'; b.w = Math.max(60, Math.min(CW - num(b.x, 0), num(b.h, 300))); b.h = 2; } }
    else if (act === 'del') { if (b.k === 'text' || b.k === 'rule' || b.k === 'vline') { dz.boxes.splice(i, 1); selBox = -1; } else b.off = b.off ? 0 : 1; }
    dash.draw('page');
  });
  window.RH.on(document, 'keydown', (ev) => { const t = ev.target; if (t && t.getAttribute && t.getAttribute('data-bi') != null && ev.key === 'Enter') { ev.preventDefault(); t.blur(); } });
  window.RH.on(document, 'paste', (ev) => { const t = ev.target && ev.target.closest ? ev.target.closest('[data-bi]') : null; if (!t) return; ev.preventDefault(); const txt = (ev.clipboardData && ev.clipboardData.getData('text/plain')) || ''; try { document.execCommand('insertText', false, txt.replace(/\s+/g, ' ')); } catch (e) {} });
  function cardRow() { const r = dash.data('projects'); return r.status === 'ok' ? r.data.find((x) => x.id === pageId) : null; }
  function startEdit(fromCard) {
    const p = cardRow(); if (!p) return;
    const text = localPages[p.id] != null ? localPages[p.id] : p.page;
    let blocks = fromCard ? [] : parsePage(text);
    if (!blocks.length) { blocks = autoPage(p); blocks.unshift({ t: 'title', a: String(p.name || p.id) }); }
    edBlocks = blocks.map((b) => ({ t: b.t, a: b.a || '', b: b.b || '', c: b.c || '' }));
    editing = true; workDirty = false;
    document.querySelectorAll('#ed-bad').forEach((n) => { n.hidden = true; });
    showEdit();
  }
  const unpinned = {};
  function pinSync() {
    const isCard = !!pageId && pageId[0] !== '~';
    const pr = isCard ? cardRow() : null; const pinned = !!pr && !unpinned[pr.id] && (localPages[pr.id] != null || pr.pageEditedOnPage === true || /^true$/i.test(String(pr.pageEditedOnPage || '')));
    document.querySelectorAll('#pin-note').forEach((n) => { n.hidden = !(pinned && !editing && !designing); });
  }
  window.RH.on(document, 'click', async (ev) => {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-unpin]') : null; if (!t) return;
    ev.preventDefault(); const p = cardRow(); if (!p) return;
    let ok = true;
    try { const db = await claude.use('db'); await window.RH.wt(db.doc('data/hub/projects/' + p.id).update({ pageEditedOnPage: false })); } catch (e) { ok = false; }
    if (ok) { unpinned[p.id] = true; showEdit(); }
    if (window.RH.toast) window.RH.toast(ok ? 'Done. The next refresh rewrites this page.' : 'Couldn’t save that. Try again.');
  });
  function showEdit() {
    const isCard = !!pageId && pageId[0] !== '~';
    document.querySelectorAll('#ed').forEach((n) => { n.hidden = !(editing && isCard); });
    document.querySelectorAll('#pagebody').forEach((n) => { n.hidden = editing && isCard; });
    document.querySelectorAll('#ed-open').forEach((n) => { n.hidden = !isCard || editing || designing; });
    document.querySelectorAll('#dz').forEach((n) => { n.hidden = !(designing && isCard); });
    pinSync();
    if (!editing) document.querySelectorAll('#ed-bad').forEach((n) => { n.hidden = true; });
    dash.draw('editor');
  }
  dash.draw('editor', (node) => {
    node.replaceChildren();
    if (!editing) return;
    const r = dash.data('projects');
    edBlocks.forEach((b, i) => {
      const def = ED[b.t] || ED.p;
      const row = el('div', 'rh-ed-row rh-ed-' + b.t);
      row.append(el('span', 'rh-ed-kind', def[0]));
      const fields = el('div', 'rh-ed-fields');
      for (const [f, ph, kind, cls] of def[1]) {
        let inp;
        if (kind === 2) {
          inp = el('select', 'rh-ed-in');
          if (r.status === 'ok') for (const c of r.data.filter((x) => !x.off && x.id !== pageId)) { const o = el('option', '', c.name || c.id); o.value = c.id; if (c.id === b[f]) o.selected = true; inp.append(o); }
          if (!b[f] && inp.options && inp.options.length) b[f] = inp.options[0].value;
        } else if (kind === 1) { inp = el('textarea', 'rh-ed-in rh-ed-ta'); inp.rows = 2; inp.value = b[f] || ''; inp.placeholder = ph; }
        else { inp = el('input', 'rh-ed-in' + (cls ? ' ' + cls : '')); inp.type = 'text'; inp.value = b[f] || ''; inp.placeholder = ph; }
        inp.setAttribute('data-ed-i', String(i)); inp.setAttribute('data-ed-f', f); inp.setAttribute('aria-label', def[0] + ': ' + (ph || 'card'));
        fields.append(inp);
      }
      row.append(fields);
      const ctl = el('span', 'rh-ed-ctl');
      for (const [act, label, name] of [['up', '↑', 'Move up'], ['down', '↓', 'Move down'], ['del', '×', 'Remove']]) {
        const bt = el('button', 'rh-ed-cb', label); bt.type = 'button'; bt.setAttribute('data-ed-' + act, String(i)); bt.setAttribute('aria-label', name + ': ' + def[0]);
        if ((act === 'up' && i === 0) || (act === 'down' && i === edBlocks.length - 1)) bt.disabled = true;
        ctl.append(bt);
      }
      row.append(ctl);
      node.append(row);
    });
    if (!edBlocks.length) node.append(el('p', 'rh-pg-p', 'The page is empty. Add a piece below.'));
  });
  async function saveEdit() {
    const p = cardRow(); if (!p) return;
    const text = serialize(edBlocks);
    let ok = true;
    try { const db = await claude.use('db'); await window.RH.wt(db.doc('data/hub/projects/' + p.id).update({ page: text, pageEditedAt: new Date().toISOString(), pageEditedOnPage: true })); } catch (e) { ok = false; }
    if (!ok) { document.querySelectorAll('#ed-bad').forEach((n) => { n.hidden = false; }); return; }
    localPages[p.id] = text; workDirty = false; delete unpinned[p.id];
    editing = false; showEdit(); dash.draw('page');
  }
  window.RH.on(document, 'input', (ev) => {
    const t = ev.target; if (!t || !t.getAttribute) return;
    const i = t.getAttribute('data-ed-i'); if (i == null) return;
    const b = edBlocks[+i]; if (b) b[t.getAttribute('data-ed-f')] = t.value;
  });
  window.RH.on(document, 'change', (ev) => {
    const t = ev.target; if (!t || !t.getAttribute) return;
    const i = t.getAttribute('data-ed-i'); if (i == null) return;
    const b = edBlocks[+i]; if (b) b[t.getAttribute('data-ed-f')] = t.value;
  });
  window.RH.on(document, 'click', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-ed-open],[data-ed-save],[data-ed-cancel],[data-ed-auto],[data-ed-add],[data-ed-up],[data-ed-down],[data-ed-del]') : null;
    if (!t) return;
    ev.preventDefault();
    if (t.hasAttribute('data-ed-open')) { startDesign(); return; }
    if (t.hasAttribute('data-ed-save')) { saveEdit(); return; }
    if (t.hasAttribute('data-ed-cancel')) { editing = false; workDirty = false; showEdit(); return; }
    if (t.hasAttribute('data-ed-auto')) { startEdit(true); return; }
    if (t.hasAttribute('data-ed-add')) { edBlocks.push({ t: t.getAttribute('data-ed-add'), a: '', b: '', c: '' }); dash.draw('editor'); return; }
    const mv = (i, j) => { if (j < 0 || j >= edBlocks.length) return; const x = edBlocks[i]; edBlocks[i] = edBlocks[j]; edBlocks[j] = x; };
    if (t.hasAttribute('data-ed-up')) { const i = +t.getAttribute('data-ed-up'); mv(i, i - 1); }
    else if (t.hasAttribute('data-ed-down')) { const i = +t.getAttribute('data-ed-down'); mv(i, i + 1); }
    else if (t.hasAttribute('data-ed-del')) { edBlocks.splice(+t.getAttribute('data-ed-del'), 1); }
    dash.draw('editor');
  });
  let tlFilter = '';
  let calDay = '';
  function pair(s) { const k = s.indexOf('|'); return k < 0 ? [s.trim(), ''] : [s.slice(0, k).trim(), s.slice(k + 1).trim()]; }
  function parsePage(text) {
    const out = [];
    for (const raw of String(text || '').split('\n')) {
      const s = raw.trim(); if (!s) continue;
      if (s.indexOf('## ') === 0) out.push({ t: 'h', a: s.slice(3).trim() });
      else if (s.indexOf('# ') === 0) out.push({ t: 'title', a: s.slice(2).trim() });
      else if (s.indexOf('> ') === 0) out.push({ t: 'lead', a: s.slice(2).trim() });
      else if (s.indexOf('= ') === 0) { const [a, b] = pair(s.slice(2)); out.push({ t: 'num', a, b }); }
      else if (s.indexOf('- ') === 0) { const [a, b] = pair(s.slice(2)); out.push({ t: 'li', a, b }); }
      else if (s.indexOf('@ ') === 0) { const [a, b] = pair(s.slice(2)); out.push({ t: 'time', a, b }); }
      else if (s.indexOf('~ ') === 0) { const [a, b] = pair(s.slice(2)); out.push({ t: 'link', a, b }); }
      else if (s.indexOf('+ ') === 0) out.push({ t: 'card', a: s.slice(2).trim() });
      else if (s.indexOf('* ') === 0) { const parts = s.slice(2).split('|'); out.push({ t: 'item', a: (parts[0] || '').trim(), b: (parts[1] || '').trim(), c: parts.slice(2).join('|').trim() }); }
      else out.push({ t: 'p', a: s });
    }
    return out;
  }
  function autoPage(p) {
    const out = [];
    if (p.summary) out.push({ t: 'lead', a: String(p.summary) });
    const lines = String(p.bullets || '').split('\n').map((s) => s.trim()).filter(Boolean).map(pair);
    const nums = [];
    const byHand = p.numManual != null && p.numManual !== '';
    const figure = byHand ? p.numManual : p.num;
    if (figure != null && figure !== '') nums.push([window.RH.fmtFig(figure), String(p.numLabel || '') + (byHand ? ' · set by hand' : '')]);
    for (const [, v] of lines) {
      const m = /^(\$?\d[\d,.]*)\s+([^,;]+)/.exec(v);
      if (m && nums.length < 4 && !nums.some((n) => n[0] === m[1] && n[1].indexOf(m[2].trim()) >= 0) && !(nums[0] && nums[0][0] === m[1])) nums.push([m[1], m[2].trim()]);
    }
    for (const n of nums) out.push({ t: 'num', a: n[0], b: n[1] });
    if (lines.length) { out.push({ t: 'h', a: 'In detail' }); for (const [a, b] of lines) out.push({ t: 'item', a, b: '', c: b }); }
    if (p.next) { out.push({ t: 'h', a: 'What happens next' }); out.push({ t: 'time', a: p.nextDate ? fmtDay(p.nextDate) : 'Next', b: String(p.next) }); }
    return out;
  }
  function linkRow(p) {
    const links = el('div', 'rh-links');
    for (const [k, label] of LINKS) {
      const u = safeUrl(p[k]); if (!u) continue;
      const a = el('a', 'rh-link', p[k + 'Label'] || label || 'Open');
      a.href = u; a.target = '_blank'; a.rel = 'noopener';
      links.append(a);
    }
    return links;
  }
  dash.draw('page', (node) => {
    const r = dash.data('projects');
    unskel(node, r);
    node.replaceChildren();
    if (!pageId) return;
    if (r.status === 'error') { node.append(el('p', 'rh-fail', 'This page didn’t load.')); return; }
    if (r.status !== 'ok') { node.textContent = '—'; return; }
    let p, blocks;
    if (pageId === '~calendar') {
      const RH = window.RH, ev = dash.data('events');
      const kick = el('p', 'rh-pg-kicker'); kick.append(el('span', 'rh-pg-kname', 'Calendar')); node.append(kick);
      node.append(el('h1', 'rh-pg-title', 'What’s coming'));
      node.append(el('p', 'rh-pg-lead', 'Click a day to see what is on it. Add anything with the form at the bottom.'));
      const evs = ev.status === 'ok' ? ev.data.filter((e) => RH.parseDay(e.date)) : [];
      const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const starts = {}, spans = {}, onDay = {};
      for (const e of evs) {
        const a = RH.parseDay(e.date), b = RH.parseDay(e.endDate) || a;
        starts[iso(a)] = true;
        for (let d = new Date(a), i = 0; d <= b && i < 370; d.setDate(d.getDate() + 1), i++) { const k = iso(d); spans[k] = true; (onDay[k] = onDay[k] || []).push(e); }
      }
      const now = RH.today(), todayKey = iso(now);
      {
        const upc = evs.filter((e) => { const n = RH.daysUntil(e.endDate || e.date); return n == null || n >= 0; });
        const dn = upc.map((e) => RH.daysUntil(e.date)).filter((n) => n != null && n >= 0).sort((a, b) => a - b);
        const wk = upc.filter((e) => { const n = RH.daysUntil(e.date); return n != null && n <= 7; }).length;
        const nums = el('div', 'rh-pg-nums');
        for (const [a, b] of [[upc.length, 'things coming up'], [wk, 'in the next 7 days'], [dn.length ? dn[0] : '–', dn.length && dn[0] === 1 ? 'day to the next one' : 'days to the next one'], [evs.length - upc.length, 'already past']]) { const d = el('div', 'rh-pg-num'); d.append(el('span', 'rh-pg-fig', String(a)), el('span', 'rh-pg-cap', b)); nums.append(d); }
        node.append(nums);
      }
      const months = el('div', 'rh-cal-months');
      for (let mi = 0; mi < 2; mi++) {
        const first = new Date(now.getFullYear(), now.getMonth() + mi, 1);
        const box = el('section', 'rh-cal-m');
        box.append(el('h3', 'rh-cal-mh', first.toLocaleString('en-US', { month: 'long' }) + ' ' + first.getFullYear()));
        const g = el('div', 'rh-cal-g');
        for (const wd of ['S', 'M', 'T', 'W', 'T', 'F', 'S']) g.append(el('span', 'rh-cal-wd', wd));
        for (let i = 0; i < first.getDay(); i++) g.append(el('span', 'rh-cal-x'));
        const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
        for (let dn = 1; dn <= last; dn++) {
          const k = iso(new Date(first.getFullYear(), first.getMonth(), dn));
          const b = el('button', 'rh-cal-d', String(dn));
          b.type = 'button'; b.setAttribute('data-cal-day', k);
          if (starts[k]) b.setAttribute('data-has', '');
          if (spans[k]) b.setAttribute('data-range', '');
          if (k === todayKey) b.setAttribute('data-today', '');
          b.setAttribute('aria-pressed', calDay === k ? 'true' : 'false');
          b.setAttribute('aria-label', RH.fmtDay(k) + (onDay[k] ? ', ' + onDay[k].length + (onDay[k].length === 1 ? ' item' : ' items') : ''));
          g.append(b);
        }
        box.append(g); months.append(box);
      }
      node.append(months);
      const line = (e) => {
        const li = el('li', 'rh-pg-ti');
        const n = RH.daysUntil(e.date);
        const what = el('span', 'rh-pg-what');
        what.append(el('span', 'rh-tl-txt', String(e.title || '') + (e.note ? '. ' + e.note : '')), el('span', 'rh-tl-proj', [e.project, n == null ? '' : n < 0 ? 'under way' : RH.inWords(n)].filter(Boolean).join(' · ')));
        li.append(el('span', 'rh-pg-when', RH.fmtDay(e.date) + (e.endDate ? ' to ' + RH.fmtDay(e.endDate) : '')), what);
        return li;
      };
      const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
      if (calDay) {
        node.append(el('h2', 'rh-pg-h', RH.fmtDay(calDay)));
        const list = (onDay[calDay] || []).slice().sort(byDate);
        if (!list.length) node.append(el('p', 'rh-pg-p', 'Nothing on this day.'));
        else { const ul = el('ul', 'rh-pg-time'); for (const e of list) ul.append(line(e)); node.append(ul); }
      }
      node.append(el('h2', 'rh-pg-h', 'Coming up'));
      const up = evs.filter((e) => { const n = RH.daysUntil(e.endDate || e.date); return n == null || n >= 0; }).sort(byDate);
      if (!up.length) node.append(el('p', 'rh-pg-p', ev.status === 'error' ? 'The calendar didn’t load.' : 'Nothing dated coming up.'));
      else { const ul = el('ul', 'rh-pg-time rh-2col'); for (const e of up) ul.append(line(e)); node.append(ul); }
      return;
    }
    if (pageId === '~timeline') {
      const f = dash.data('feed'), lib = dash.data('library');
      const kick = el('p', 'rh-pg-kicker'); kick.append(el('span', 'rh-pg-kname', 'Timeline')); node.append(kick);
      node.append(el('h1', 'rh-pg-title', 'Everything that happened, in order'));
      node.append(el('p', 'rh-pg-lead', 'Every development on record, newest first. Filter by project, or open the full records at the bottom.'));
      const rows = f.status === 'ok' ? f.data.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))) : [];
      const counts = {};
      for (const x of rows) { const k = String(x.project || 'Other'); counts[k] = (counts[k] || 0) + 1; }
      const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
      if (tlFilter && names.indexOf(tlFilter) < 0) tlFilter = '';
      const KEEP = ['Log', 'Master doc', 'Tracker', 'Project doc'];
      const recs = lib.status === 'ok' ? lib.data.filter((x) => KEEP.indexOf(String(x.kind)) >= 0 && safeUrl(x.url)).sort((a, b) => KEEP.indexOf(String(a.kind)) - KEEP.indexOf(String(b.kind)) || String(a.title || '').localeCompare(String(b.title || ''))) : [];
      const dayCount = Object.keys(rows.reduce((m, x) => { m[String(x.at || '').slice(0, 10)] = 1; return m; }, {})).length;
      const nums = el('div', 'rh-pg-nums');
      for (const [a, b] of [[rows.length, 'developments on record'], [names.length, 'projects and areas'], [dayCount, dayCount === 1 ? 'day covered' : 'days covered'], [recs.length, 'records and logs']]) { const d = el('div', 'rh-pg-num'); d.append(el('span', 'rh-pg-fig', String(a)), el('span', 'rh-pg-cap', b)); nums.append(d); }
      node.append(nums);
      const bar = el('div', 'rh-tl-bar');
      for (const nme of [''].concat(names)) {
        const b = el('button', 'rh-tl-f', nme || 'All');
        b.type = 'button'; b.setAttribute('data-tl-filter', nme);
        if (tlFilter === nme) b.setAttribute('aria-pressed', 'true');
        b.append(el('span', 'rh-tl-n', String(nme ? counts[nme] : rows.length)));
        bar.append(b);
      }
      node.append(bar);
      let day = '', ul = null;
      for (const x of rows) {
        if (tlFilter && String(x.project || 'Other') !== tlFilter) continue;
        const dkey = String(x.at || '').slice(0, 10);
        if (dkey !== day || !ul) { day = dkey; node.append(el('h2', 'rh-pg-h', fmtDay(dkey) || 'Undated')); ul = el('ul', 'rh-pg-time rh-tl-rows'); node.append(ul); }
        const li = el('li', 'rh-pg-ti');
        li.append(el('span', 'rh-pg-when', String(x.time || '')), el('span', 'rh-tl-txt', String(x.text || '')), el('span', 'rh-tl-proj', String(x.project || '')));
        ul.append(li);
      }
      if (!rows.length) node.append(el('p', 'rh-pg-p', f.status === 'error' ? 'The timeline didn’t load.' : 'Nothing on record yet.'));
      if (recs.length) {
        node.append(el('h2', 'rh-pg-h', 'Records and logs'));
        const rl = el('ul', 'rh-pg-list rh-2col');
        for (const x of recs) {
          const li = el('li', 'rh-pg-li');
          const a = el('a', 'rh-link', String(x.title || 'Open')); a.href = safeUrl(x.url); a.target = '_blank'; a.rel = 'noopener';
          const c1 = el('span', 'rh-tl-rec'); c1.append(a);
          li.append(c1, el('span', 'rh-pg-liv', [x.kind, x.project, x.updated ? 'updated ' + fmtDay(x.updated) : ''].filter(Boolean).join(' · ')));
          rl.append(li);
        }
        node.append(rl);
      }
      return;
    }
    if (pageId === '~summary') {
      const o = dash.data('outreach');
      const now = (o.status === 'ok' && o.data.length ? o.data[0] : null) || {};
      p = { id: '~summary', name: 'Where things stand', status: now.writtenAt ? 'Written ' + now.writtenAt : '' };
      blocks = RH.rankBlocks(parsePage(now.story), now).filter((b) => !((b.t === 'item' && RH.isDismissed(now, b.c || b.a)) || ((b.t === 'time' || b.t === 'li') && RH.isDismissed(now, b.b))));
      blocks = blocks.filter((b, i) => !(b.t === 'h' && (i + 1 >= blocks.length || blocks[i + 1].t === 'h')));
      FPX.setSummaryNow(now);
      if (!blocks.length) {
        for (const s of String(now.detail || '').split('\n').map((x) => x.trim()).filter(Boolean)) {
          const k = s.indexOf('|');
          if (k > 0 && k < 40) { blocks.push({ t: 'h', a: s.slice(0, k).trim() }); blocks.push({ t: 'p', a: s.slice(k + 1).trim() }); }
          else blocks.push({ t: 'p', a: s });
        }
      }
      if (!blocks.some((b) => b.t === 'title') && now.headline) blocks.unshift({ t: 'title', a: String(now.headline) });
    } else {
      p = r.data.find((x) => x.id === pageId);
      if (!p) { node.append(el('p', 'rh-pg-lead', 'There is no page here yet.')); const eo = document.getElementById('ed-open'); if (eo) eo.hidden = true; return; }
      blocks = parsePage(localPages[p.id] != null ? localPages[p.id] : p.page);
      if (!blocks.length) blocks = autoPage(p);
      if (designing && dzBlocks) blocks = dzBlocks;
      else if (!designing) {
        const o2 = dash.data('outreach'); const now2 = (o2.status === 'ok' && o2.data && o2.data.length ? o2.data[0] : null) || {};
        blocks = blocks.filter((b) => !((b.t === 'item' && RH.isDismissed(now2, b.c || b.a)) || (b.t === 'time' && RH.isDismissed(now2, b.b))));
      }
    }
    const canMark = pageId === '~summary' || (pageId[0] !== '~' && !designing);
    const kick = el('p', 'rh-pg-kicker');
    kick.append(el('span', 'rh-pg-kname', p.name || p.id));
    if (p.status) kick.append(el('span', 'rh-pg-kstat', p.status));
    if (p.lastUpdated) kick.append(el('span', 'rh-pg-kstat', 'Updated ' + fmtDay(p.lastUpdated)));
    node.append(kick);
    if (pageId === '~summary') {
      const rb = el('button', 'rh-rank-btn', RH.state.rankOpen ? 'Done' : 'Edit topics');
      rb.type = 'button'; rb.setAttribute('data-rank-toggle', ''); rb.setAttribute('aria-expanded', RH.state.rankOpen ? 'true' : 'false');
      kick.append(rb);
      if (RH.state.rankOpen) node.append(FPX.rankPanel(FPX.getSummaryNow()));
    }
    const si = pageId[0] === '~' ? null : srcInfo(p);
    if (!blocks.some((b) => b.t === 'title')) node.append(el('h1', 'rh-pg-title', p.name || p.id));
    const srcLine = si ? el('p', 'rh-pg-src', (si.stale ? 'Out of date. ' : '') + si.text) : null;
    if (srcLine && si.stale) srcLine.setAttribute('data-stale', '');
    if (srcLine && si.tier) { const tn = el('span', 'rh-pg-tiernote', TIERS[si.tier][1]); srcLine.append(tn); }
    let srcPlaced = false;
    let group = null, kind = '', host = node, secs = null;
    const fullAt = {};
    for (let bi = 0; bi < blocks.length; bi++) {
      if (blocks[bi].t !== 'h') continue;
      let full = false;
      for (let k = bi + 1; k < blocks.length && blocks[k].t !== 'h'; k++) if (blocks[k].t === 'card' || blocks[k].t === 'item') full = true;
      fullAt[bi] = full;
    }
    const into = (k, tag, cls) => { if (kind !== k || !group) { group = el(tag, cls); host.append(group); kind = k; } return group; };
    let bIndex = -1;
    const typing = designing && pageId[0] !== '~' && blocks === dzBlocks;
    // In Customize, the page's own words can be typed in place; each piece knows which line of the page text it came from.
    const ed = (elm, f, ph) => { if (typing) { elm.setAttribute('data-bi', String(bIndex)); elm.setAttribute('data-bf', f); elm.setAttribute('contenteditable', 'plaintext-only'); elm.setAttribute('spellcheck', 'true'); elm.setAttribute('data-ph', ph || 'Type here'); elm.classList.add('rh-typable'); } return elm; };
    for (const b of blocks) {
      bIndex++;
      if (srcLine && !srcPlaced && b.t !== 'title' && b.t !== 'lead') { node.append(srcLine); srcPlaced = true; kind = ''; }
      if (b.t === 'title') { kind = ''; node.append(ed(el('h1', 'rh-pg-title', b.a), 'a', 'Title')); }
      else if (b.t === 'lead') { kind = ''; node.append(ed(el('p', 'rh-pg-lead', b.a), 'a', 'Summary')); }
      else if (b.t === 'h') {
        kind = '';
        if (!secs) { secs = el('div', 'rh-pg-secs'); node.append(secs); }
        const sec = el('section', 'rh-pg-sec');
        if (fullAt[bIndex]) sec.classList.add('rh-pg-full');
        sec.append(ed(el('h2', 'rh-pg-h', b.a), 'a', 'Section'));
        secs.append(sec); host = sec;
      }
      else if (b.t === 'p') { kind = ''; host.append(ed(el('p', 'rh-pg-p', b.a), 'a', 'Text')); }
      else if (b.t === 'num') { const d = el('div', 'rh-pg-num'); d.append(ed(el('span', 'rh-pg-fig', b.a), 'a', 'Number'), ed(el('span', 'rh-pg-cap', b.b), 'b', 'Label')); into('num', 'div', 'rh-pg-nums').append(d); }
      else if (b.t === 'li') { const li = el('li', 'rh-pg-li'); li.append(ed(el('span', 'rh-item-l', b.a), 'a', 'Label'), ed(el('span', 'rh-pg-liv', b.b), 'b', 'Text')); into('li', 'ul', 'rh-pg-list').append(li); }
      else if (b.t === 'time') { const li = el('li', 'rh-pg-ti'); li.append(ed(el('span', 'rh-pg-when', b.a), 'a', 'When'), ed(el('span', 'rh-pg-what', b.b), 'b', 'What')); const tul = into('time', 'ul', 'rh-pg-time'); if (canMark && b.b) { FPX.markLine(li, b.b); tul.setAttribute('role', 'group'); } tul.append(li); }
      else if (b.t === 'link') { const u = safeUrl(b.b); if (u) { const a = el('a', 'rh-link', b.a || 'Open'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; into('link', 'div', 'rh-links rh-pg-links').append(a); } }
      else if (b.t === 'item') {
        const box = el('section', 'rh-pg-card');
        box.append(ed(el('h3', 'rh-pg-cname', b.a), 'a', 'Name'));
        if (b.b || typing) box.append(ed(el('p', 'rh-pg-cstat', b.b), 'b', 'Status'));
        if (b.c || typing) box.append(ed(el('p', 'rh-pg-p', b.c), 'c', 'Text'));
        if (canMark) FPX.markLine(box, b.c || b.a, pageId[0] !== '~' ? { card: pageId, title: b.a } : null);
        into('card', 'div', 'rh-pg-cards').append(box);
      }
      else if (b.t === 'card') {
        const c = r.data.find((x) => x.id === b.a); if (!c) continue;
        const box = el('section', 'rh-pg-card');
        const h = el('h3', 'rh-pg-cname');
        const a = el('a', 'rh-pg-copen', c.name || c.id); a.href = '#card-' + c.id; a.setAttribute('data-open-card', c.id);
        h.append(a); box.append(h);
        if (c.status) box.append(el('p', 'rh-pg-cstat', c.status));
        if (c.summary) box.append(el('p', 'rh-pg-p', c.summary));
        if (c.next) { const nx = el('p', 'rh-pg-cnext'); nx.append(el('span', 'rh-pg-nlbl', 'Next'), el('span', 'rh-pg-ntxt', c.next)); box.append(nx); }
        const lk = linkRow(c); if (lk.childNodes.length) box.append(lk);
        into('card', 'div', 'rh-pg-cards').append(box);
      }
    }
    if (srcLine && !srcPlaced) node.append(srcLine);
    if (pageId !== '~summary' && !blocks.some((b) => b.t === 'link' || b.t === 'card' || b.t === 'item')) { const lk = linkRow(p); if (lk.childNodes.length) node.append(lk); }
    if (pageId[0] !== '~') { if (designing) dz = applyCanvas(node, dz, true); else { const L = readLayout(p); if (L) applyCanvas(node, L, false); } }
  });
  ['input', 'pointerup', 'keyup'].forEach((evn) => window.RH.on(document, evn, (ev) => {
    if (!(designing || editing) || !ev.target || !ev.target.closest) return;
    if (ev.target.closest('[data-dz-cancel],[data-ed-cancel],[data-dz-save],[data-ed-save],[data-ed-open]')) return;
    if (evn === 'input' ? ev.target.closest('#pageview,#dz,#ed') : ev.target.closest('.rh-cv-design,[data-dz-add],[data-dz-reset],[data-box-act],[data-ed-add],[data-ed-up],[data-ed-down],[data-ed-del],[data-ed-auto]')) workDirty = true;
  }, true));
  function setPage(id) {
    const samePage = (id || '') === pageId;
    if (!samePage && (designing || editing) && workDirty) {
      const want = pageId[0] === '~' ? pageId.slice(1) : 'card-' + pageId;
      try { if (String(location.hash).replace(/^#/, '') !== want) location.hash = want; } catch (e) {}
      if (window.RH.toast) window.RH.toast('Save or cancel your changes first.');
      return;
    }
    pageId = id || '';
    document.querySelectorAll('.rh').forEach((n) => n.classList.toggle('rh-paged', !!pageId));
    document.querySelectorAll('#pageview').forEach((n) => { n.hidden = !pageId; });
    document.querySelectorAll('#cal-form').forEach((n) => { n.hidden = pageId !== '~calendar'; });
    if (!samePage) { editing = false; designing = false; }
    showEdit();
    dash.draw('page');
  }
  function route() {
    const h = String(location.hash || '').replace(/^#/, '');
    setPage(h === 'summary' ? '~summary' : h === 'timeline' ? '~timeline' : h === 'calendar' ? '~calendar' : h.indexOf('card-') === 0 ? h.slice(5) : '');
  }
  window.RH.on(document, 'click', (ev) => {
    if (designing && ev.target && ev.target.closest && ev.target.closest('.rh-cv-design')) { if (ev.target.closest('a')) ev.preventDefault(); return; }
    const tf = ev.target && ev.target.closest ? ev.target.closest('[data-tl-filter]') : null;
    if (tf) { tlFilter = tf.getAttribute('data-tl-filter') || ''; dash.draw('page'); return; }
    const cd = ev.target && ev.target.closest ? ev.target.closest('[data-cal-day]') : null;
    if (cd) {
      const k = cd.getAttribute('data-cal-day') || '';
      calDay = calDay === k ? '' : k;
      document.querySelectorAll('#cal-date').forEach((n) => { if (calDay) n.value = calDay; });
      dash.draw('page'); return;
    }
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-open-card],[data-go-front],[data-open-summary],[data-open-timeline],[data-open-calendar]') : null;
    if (!t) return;
    ev.preventDefault();
    if (t.hasAttribute('data-rank-open')) RH.state.rankOpen = true;
    const id = t.hasAttribute('data-open-summary') ? '~summary' : t.hasAttribute('data-open-timeline') ? '~timeline' : t.hasAttribute('data-open-calendar') ? '~calendar' : (t.getAttribute('data-open-card') || '');
    try { location.hash = id === '~summary' ? 'summary' : id === '~timeline' ? 'timeline' : id === '~calendar' ? 'calendar' : id ? 'card-' + id : 'front'; } catch (e) {}
    setPage(id);
    try { const top = document.getElementById('top'); if (id && top && top.scrollIntoView) top.scrollIntoView(); } catch (e) {}
  });
  document.querySelectorAll('#cal-form').forEach((form) => {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const g = (id) => { const n = form.querySelector(id); return n ? String(n.value || '').trim() : ''; };
      const date = g('#cal-date'), title = g('#cal-title'), project = g('#cal-proj');
      const okIn = /^\d{4}-\d{2}-\d{2}$/.test(date) && !!title;
      form.querySelectorAll('#cal-need').forEach((n) => { n.hidden = okIn; });
      if (!okIn) { form.querySelectorAll('#cal-ok,#cal-bad').forEach((n) => { n.hidden = true; }); return; }
      if (form.__busy) return;
      form.__busy = true;
      let ok = true;
      try {
        const db = await claude.use('db');
        await window.RH.wt(db.collection('data/hub/events').add({ date, endDate: '', title: title.slice(0, 200), project: project.slice(0, 60), note: '', addedAt: new Date().toISOString(), addedOnPage: true }));
      } catch (e) { ok = false; }
      form.__busy = false;
      if (ok) form.querySelectorAll('#cal-title').forEach((n) => { n.value = ''; });
      form.querySelectorAll('#cal-ok').forEach((n) => { n.hidden = !ok; });
      form.querySelectorAll('#cal-bad').forEach((n) => { n.hidden = ok; });
    });
  });
  window.RH.on(window, 'hashchange', () => { const was = pageId; route(); if (pageId && pageId !== was) { try { const top = document.getElementById('top'); if (top && top.scrollIntoView) top.scrollIntoView(); } catch (e) {} } });
  route();
  dash.onData(() => { const r = dash.data('library'); document.querySelectorAll('#library').forEach((n) => { n.classList.toggle('rh-lib-empty', r.status === 'ok' && !r.data.length); }); });
})();
