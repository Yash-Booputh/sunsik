// Categories (v40, v42 seamless updates): our plan for Odoo's till buttons (pos.category) and product categories (product.category).
// Nothing here changes Odoo. The plan waits until it is uploaded, with Yash's OK. Every change is in History and can be undone.
// Odoo 18: a till button has a name, a parent, an order and a colour (0-11), and a photo it shows at 128 px. A product category has a
// name and a parent only (Odoo shows them A to Z, no photo). Odoo puts products without a product category in "All".
export const COLORS = [['#ffffff', 'White'], ['#ff9b9b', 'Red'], ['#f7c698', 'Orange'], ['#fde388', 'Yellow'], ['#bbd7f8', 'Light blue'], ['#d9a8cc', 'Purple'],
  ['#f8d6c8', 'Peach'], ['#89e1db', 'Teal'], ['#97a6f9', 'Blue'], ['#ff9ecc', 'Pink'], ['#b7edbe', 'Green'], ['#cdb6ee', 'Violet']];
const KIND = {
  pos: { name: 'Till buttons', one: 'till button', what: 'The buttons cashiers tap on the till to find products. Each product is under one button.', other: 'Product category' },
  product: { name: 'Product categories', one: 'product category', what: 'Odoo\u2019s list for stock and sales reports. Cashiers do not see it. Odoo shows them A to Z.', other: 'Till button' }
};
const SNAP = 'backup of 19 Dec 2026';

export function initCats(X) {
  const { rpc, api, toast, num, money, pic, who, me, URL_, openItem, $ } = X;
  const h = (tag, p = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(p || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'style') n.style.cssText = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat(9)) if (c != null && c !== false) n.append(c); return n; };
  const fill = (el, ...k) => el.replaceChildren(...k.flat(9).filter(c => c != null && c !== false));
  const btn = (text, onclick, cls, extra = {}) => h('button', { type: 'button', class: cls, onclick, ...extra }, text);
  const S = { kind: sessionStorage.getItem('sunsik-ck') === 'product' ? 'product' : 'pos', view: 'plan', data: {}, idx: {}, sel: { pos: null, product: null }, open: { pos: new Set(), product: new Set() },
    q: '', health: {}, last: null, list: null, busy: false, helped: false };
  const D = () => S.data[S.kind], I = () => S.idx[S.kind], odooView = () => S.view === 'odoo';
  const fail = e => { toast(e.message || String(e)); };

  // ---------- data ----------
  function index(d, kind) {
    const by = new Map(); for (const n of d.nodes) by.set(n.id, Object.assign(n, { kids: [] }));
    for (const n of d.nodes) by.get(n.parent)?.kids.push(n);
    const sort = list => kind === 'product' ? list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })) : list;
    const walk = (n, depth, path) => { n.depth = depth; n.path = path ? path + ' \u203a ' + n.name : n.name; sort(n.kids); n.total = n.n + n.kids.reduce((a, k) => a + walk(k, depth + 1, n.path), 0); n.soldAll = n.sold + n.kids.reduce((a, k) => a + k.soldAll, 0); return n.total; };
    const tops = sort(d.nodes.filter(n => !by.has(n.parent))); tops.forEach(n => walk(n, 1, ''));
    const oby = new Map(); for (const o of d.odoo) oby.set(o.id, Object.assign(o, { kids: [] }));
    for (const o of d.odoo) oby.get(o.parent)?.kids.push(o);
    const owalk = (o, depth, path) => { o.depth = depth; o.path = path ? path + ' / ' + o.name : o.name; sort(o.kids); o.total = o.n + o.kids.reduce((a, k) => a + owalk(k, depth + 1, o.path), 0); return o.total; };
    const otops = sort(d.odoo.filter(o => !oby.has(o.parent))); otops.forEach(o => owalk(o, 1, ''));
    return { by, tops, oby, otops };
  }
  const status = n => {
    if (n.odoo == null) return ['new', 'New, not in Odoo yet'];
    const o = n.o, s = []; if (!o) return null;
    if (o.name !== n.name) s.push('renamed (in Odoo: ' + o.name + ')');
    if ((o.parent ?? null) !== (n.parent ?? null)) s.push('moved');
    if (S.kind === 'pos' && (o.color !== n.color || (o.image || null) !== (n.image || null))) s.push(o.color !== n.color ? 'new colour' : 'new photo');
    return s.length ? ['changed', 'Changed: ' + s.join(', ')] : null;
  };
  function changes() {
    const d = D(), x = I(), c = { new: [], renamed: [], moved: [], look: [], order: [], gone: d.gone || [], products: d.moved || 0 };
    for (const n of d.nodes) { if (n.odoo == null) { c.new.push(n); continue; } const o = n.o; if (!o) continue; if (o.name !== n.name) c.renamed.push(n); if ((o.parent ?? null) !== (n.parent ?? null)) c.moved.push(n); if (S.kind === 'pos' && (o.color !== n.color || (o.image || null) !== (n.image || null))) c.look.push(n); }
    if (S.kind === 'pos') { const groups = [{ name: 'the first buttons', kids: x.tops }, ...d.nodes.filter(n => n.kids.length)];
      for (const g of groups) { const both = g.kids.filter(k => k.o), a = both.map(k => k.id).join(), b = [...both].sort((p, q) => p.o.seq - q.o.seq || p.o.name.localeCompare(q.o.name) || p.odoo - q.odoo).map(k => k.id).join(); if (a !== b) c.order.push(g); } }
    c.count = c.new.length + c.renamed.length + c.moved.length + c.look.length + c.order.length + c.gone.length + (c.products ? 1 : 0);
    return c;
  }
  async function load(kind = S.kind) {
    const d = await rpc('cat_tree', { p_kind: kind });
    S.data[kind] = d; S.idx[kind] = index(d, kind); if (d.last && (!S.last || d.last.id > S.last)) S.last = d.last.id;
    const sel = S.sel[kind]; if (typeof sel === 'number' && !S.idx[kind].by.has(sel)) S.sel[kind] = null;
    if (typeof sel === 'string' && sel.startsWith('o') && !S.idx[kind].oby.has(+sel.slice(1))) S.sel[kind] = null;
    rpc('cat_health', { p_kind: kind }).then(r => { S.health[kind] = r; if (kind === S.kind) badges(); }).catch(() => {});
  }
  // After a change: reload, and offer Undo when the newest change is ours.
  // soft: keep the page where it is and only update what changed (counts, the tree, the moved rows). A soft value {pairs: [[product, category]]} slides the moved rows out of the list.
  async function done(msg, soft) {
    try { await load(); } catch (e) { fail(e); }
    soft ? refreshSoft(soft) : render();
    let v = null; try { v = await rpc('cat_version'); } catch { /* only for Undo */ }
    if (v) S.last = v.id;
    toast(msg, v && v.by === me() ? () => undo(v.id) : null);
  }
  async function undo(id) { try { const what = await rpc('cat_undo', { p_log: id }); await load(); refreshSoft(true); toast('Undone: ' + what); } catch (e) { fail(e); try { await load(); refreshSoft(true); } catch { /* */ } } }
  const call = async (name, args, msg, soft) => {
    if (S.busy) return false; S.busy = true;
    if (soft === true && name === 'cat_assign_set') soft = { pairs: args.p_ids.map(i => [i, args.p_node]) };
    try { await rpc(name, args); await done(msg, soft); return true; } catch (e) { fail(e); try { await load(); soft ? refreshSoft(true) : render(); } catch { /* */ } return false; } finally { S.busy = false; } };
  function refreshSoft(x) {
    const sel = S.sel[S.kind];
    if (sel === 'edit' && D() && S.editRefresh && $('c-main').querySelector('.c-editall')) { badges(); special(); tree(); S.editRefresh(); return; }
    if (!D() || (typeof sel === 'number' && !I().by.has(sel)) || !S.list?.box?.isConnected) return render();
    badges(); special(); tree(); S.head?.();
    if (x?.pairs) S.list.applied(x.pairs); else S.list.reload(true);
  }

  // ---------- page frame ----------
  const root = $('cats');
  fill(root, 
    h('div', { class: 'c-top' },
      h('div', { class: 'c-kinds', role: 'tablist', 'aria-label': 'Kind of category' },
        ...['pos', 'product'].map(k => h('button', { type: 'button', role: 'tab', id: 'c-k-' + k, onclick: () => setKind(k) }, h('span', { text: KIND[k].name }), h('small', { text: k === 'pos' ? 'What cashiers tap' : 'For stock and reports' }))),
        h('div', { class: 'c-views', role: 'group', 'aria-label': 'Show' }, btn('Our plan', () => setView('plan'), '', { id: 'c-v-plan' }), btn('Odoo now', () => setView('odoo'), '', { id: 'c-v-odoo' }))),
      h('div', { class: 'c-acts' },
        btn(['Check-up ', h('b', { id: 'c-n-check', class: 'badge', hidden: true })], () => checkup(), 'c-act'),
        btn(['To upload ', h('b', { id: 'c-n-odoo', class: 'badge soft-badge', hidden: true })], () => forOdoo(), 'c-act'),
        btn('Till preview', () => tillPreview(), 'c-act primary'), btn('History', () => history(), 'c-act'), btn('How it works', () => help(), 'c-act'))),
    h('p', { id: 'c-banner', class: 'c-banner', hidden: true }),
    h('div', { class: 'c-body' },
      h('aside', { class: 'c-side' },
        h('div', { class: 'c-find' }, h('input', { id: 'c-q', type: 'search', placeholder: 'Find a category', 'aria-label': 'Find a category', autocomplete: 'off', oninput: e => { S.q = e.target.value.trim().toLowerCase(); tree(); } }),
          btn('New', () => makeNew(), 'primary', { id: 'c-new', title: 'Make a new category' })),
        h('div', { id: 'c-special', class: 'c-special' }),
        h('div', { class: 'c-treebar' }, h('span', { text: 'Categories' }), btn('Close all', () => { S.open[S.kind].clear(); tree(); $('c-tree').scrollTop = 0; }, 'c-link c-closeall', { title: 'Close every open category in the list' })),
        h('div', { id: 'c-drop-top', class: 'c-drop-top', hidden: true, text: 'Drop here to make it a first button' }),
        h('div', { id: 'c-tree', class: 'c-tree', role: 'tree', 'aria-label': 'Categories', onscroll: () => moreHint() }),
        btn('\u2193 More below', () => { const t = $('c-tree'); t.scrollBy({ top: t.clientHeight * .8, behavior: 'smooth' }); }, 'c-more', { id: 'c-more', hidden: true, tabindex: -1 })),
      h('div', { id: 'c-main', class: 'c-main' })));
  const dlg = h('dialog', { id: 'c-dlg', class: 'c-dlg', 'aria-labelledby': 'c-dlg-t' }), pickDlg = h('dialog', { id: 'c-pick', class: 'c-dlg c-pickdlg', 'aria-labelledby': 'c-pick-t' }), phDlg = h('dialog', { id: 'c-ph', class: 'c-dlg', 'aria-labelledby': 'c-ph-t' });
  document.body.append(dlg, pickDlg, phDlg);
  for (const d of [dlg, pickDlg, phDlg]) d.addEventListener('click', e => { if (e.target === d) d.close(); });

  // ---------- till preview (v50) ----------
  // Looks like the Odoo 18 till: the category buttons on top (colour, picture = a third of the button, name beside it,
  // max 13.5rem high), the products of the tapped button below. Uses OUR PLAN, so we can try it before Odoo is changed.
  const tillDlg = h('dialog', { id: 'c-till', class: 'c-till', 'aria-labelledby': 'c-till-t' });
  document.body.append(tillDlg); tillDlg.addEventListener('click', e => { if (e.target === tillDlg) tillDlg.close(); });
  async function tillPreview() {
    try { if (!S.idx.pos) await load('pos'); } catch (e) { return fail(e); }
    const x = S.idx.pos; let sel = null, asked = 0, q = '';
    const cats = h('div', { class: 't-cats' }), prods = h('div', { class: 't-prods' }), say = h('p', { class: 'soft small t-say' });
    const find = h('input', { type: 'search', placeholder: 'Search products...', 'aria-label': 'Search products', autocomplete: 'off', oninput: () => { clearTimeout(find.t); find.t = setTimeout(() => { q = find.value.trim(); goods(); }, 300); } });
    const path = id => { const out = []; let n = x.by.get(id); while (n) { out.unshift(n); n = x.by.get(n.parent); } return out; };
    const button = (n, look) => { const b = h('button', { type: 'button', class: 't-cat ' + look, title: n.path + ': ' + num(n.total) + ' products', onclick: () => go(n.id === sel ? x.by.get(n.parent)?.id ?? null : n.id) },
      n.image ? h('span', { class: 't-img' }, h('img', { src: n.image, alt: '', class: 'no-zoom' })) : null, h('span', { class: 't-name', text: n.name }));
      b.style.setProperty('--c', COLORS[n.color]?.[0] || '#fff'); return b; };
    function go(id) {
      sel = id; const p = sel ? path(sel) : [], on = new Set(p.map(n => n.id)), list = [];
      // like Odoo: the first buttons always, faded when another one is open; then the buttons inside the open ones
      for (const n of x.tops) list.push(button(n, on.has(n.id) ? 'on' : sel ? 'off' : 'kid'));
      for (const a of p) for (const k of a.kids) list.push(button(k, on.has(k.id) ? 'on' : a.id === sel ? 'kid' : 'off'));
      fill(cats, ...list); cats.scrollTop = sel ? cats.scrollHeight : 0; goods();
    }
    async function goods() {
      const mine = ++asked, cur = sel ? x.by.get(sel) : null;
      say.textContent = 'Loading...';
      try {
        const r = await rpc('cat_products', { p_kind: 'pos', p_mode: cur ? 'in' : 'all', p_node: cur ? cur.id : null, p_sub: true, p_q: q, p_sort: 'sold', p_from: 0, p_limit: 60 });
        if (mine !== asked) return;
        say.textContent = (cur ? cur.path + ': ' : 'No button tapped: ') + num(r.count) + ' products' + (q ? ' match \u201c' + q + '\u201d' : '') + (r.count > 60 ? ', best sellers first (60 shown)' : '') + '. Click a product to open it.';
        fill(prods, ...(r.rows.length ? r.rows.map(p => h('button', { type: 'button', class: 't-prod', onclick: () => { tillDlg.close(); openItem(p.id); } },
          h('span', { class: 't-pimg' }, p.image ? h('img', { src: p.image, alt: '', loading: 'lazy', class: 'no-zoom' }) : null), h('span', { class: 't-pname', text: p.name }), h('b', { class: 't-price', text: money(p.price) }))) : [h('p', { class: 'soft', text: 'No products here.' })]));
        prods.scrollTop = 0;
      } catch (e) { if (mine === asked) say.textContent = e.message; }
    }
    fill(tillDlg, h('div', { class: 't-head' }, h('h2', { id: 'c-till-t', text: 'Till preview' }), h('span', { class: 'soft small', text: 'Our plan, as the Odoo 18 till will show it. Tap a button; tap it again to go back.' }), find, btn('\u00d7', () => tillDlg.close(), 'x', { 'aria-label': 'Close' })),
      cats, say, prods);
    if (!tillDlg.open) tillDlg.showModal(); go(null);
  }

  function setKind(k) { if (S.kind === k) return; S.kind = k; sessionStorage.setItem('sunsik-ck', k); show(); X.nav?.({ tab: 'cats', kind: k, sel: S.sel[k] ?? null }); }
  function setView(v) { S.view = v; S.sel[S.kind] = null; render(); }
  function select(sel) { S.sel[S.kind] = sel; if (typeof sel === 'number') { let n = I().by.get(sel); while (n && (n = I().by.get(n.parent))) S.open[S.kind].add(n.id); } render(); $('c-main').scrollIntoView({ block: 'nearest' }); scrollTo({ top: 0 }); X.nav?.({ tab: 'cats', kind: S.kind, sel }); }
  function badges() {
    const hl = S.health[S.kind], c = D() ? changes() : null;
    const issues = hl ? hl.same.length + hl.empty.length + hl.names.length + (hl.none ? 1 : 0) : 0;
    $('c-n-check').hidden = !issues; $('c-n-check').textContent = issues; $('c-n-odoo').hidden = !c?.count; $('c-n-odoo').textContent = c?.count || '';
  }
  function render(soft) {
    for (const k of ['pos', 'product']) $('c-k-' + k).setAttribute('aria-selected', S.kind === k);
    $('c-v-plan').setAttribute('aria-pressed', !odooView()); $('c-v-odoo').setAttribute('aria-pressed', odooView());
    $('c-new').hidden = odooView();
    $('c-banner').hidden = !odooView(); $('c-banner').textContent = 'This is Odoo as it is now (' + SNAP + '). Nothing can be changed here: switch to Our plan to make changes.';
    if (!D()) { fill($('c-tree'), h('p', { class: 'soft', text: 'Loading...' })); return; }
    badges(); special(); tree();
    if (soft && (S.list?.picked?.size || document.activeElement?.closest?.('#c-main') && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return;
    main();
  }
  async function show() {
    render();
    try { await load(); } catch (e) { fill($('c-tree'), h('p', { class: 'error', text: e.message })); return; }
    render();
    if (!S.helped && !localStorage.getItem('sunsik-cats-help-' + me())) { S.helped = true; help(true); }
  }

  // ---------- left side: the tree ----------
  function special() {
    const d = D(), sel = S.sel[S.kind], row = (key, label, count, title) => {
      const r = h('div', { class: 'c-item c-sp', role: 'treeitem', tabindex: 0, 'aria-selected': sel === key, title, onclick: () => select(key), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(key); } } }, h('span', { class: 'c-name', text: label }), h('b', { class: 'c-n', text: typeof count === 'number' ? num(count) : count }));
      if (key === 'none' && !odooView()) dropTarget(r, null, true);
      return r; };
    fill($('c-special'), odooView()
      ? row('onone', S.kind === 'pos' ? 'No till button' : 'In "All" (not sorted)', d.odoo_none, 'Products with no category in Odoo now')
      : row('none', 'Not sorted yet', d.none, S.kind === 'pos' ? 'Products with no till button: cashiers can only find them by search' : 'Products with no product category: Odoo keeps them in "All"'),
      odooView() ? null : row('all', 'All products', d.total, 'Every active product, to find where one is'),
      odooView() ? null : row('edit', 'Edit all categories', '\u270e', 'Change names, pictures, colours and places of every category in one table'));
  }
  function tree() {
    if (!D()) return;
    const x = I(), list = odooView() ? x.otops : x.tops, sel = S.sel[S.kind], q = S.q, out = [];
    const hit = n => !q || n.name.toLowerCase().includes(q), keep = n => hit(n) || n.kids.some(keep);
    // Search: a category whose name matches shows with everything inside it (its sub-categories, closed unless they match too).
    const add = (n, inHit) => {
      if (q && !inHit && !keep(n)) return;
      const open = q ? hit(n) || n.kids.some(keep) || S.open[S.kind].has(n.id) : S.open[S.kind].has(n.id), key = odooView() ? 'o' + n.id : n.id, st = odooView() ? null : status(n);
      const tog = n.kids.length ? btn(open ? '\u25be' : '\u25b8', e => { e.stopPropagation(); S.open[S.kind][open ? 'delete' : 'add'](n.id); tree(); }, 'c-tog', { 'aria-label': (open ? 'Close ' : 'Open ') + n.name, tabindex: -1 }) : h('span', { class: 'c-tog' });
      const it = h('div', { class: 'c-item' + (q && hit(n) ? ' c-hit' : ''), role: 'treeitem', tabindex: 0, 'data-key': String(key), 'aria-level': n.depth, 'aria-selected': sel === key, 'aria-expanded': n.kids.length ? String(open) : null, style: null, onclick: () => select(key),
        onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(key); } else if (e.key === 'ArrowRight' && n.kids.length && !open) { S.open[S.kind].add(n.id); tree(); } else if (e.key === 'ArrowLeft' && open) { S.open[S.kind].delete(n.id); tree(); } } },
        tog, S.kind === 'pos' ? h('i', { class: 'c-sw', style: 'background:' + COLORS[n.color]?.[0], title: COLORS[n.color]?.[1] }) : null,
        n.image ? h('img', { class: 'c-th no-zoom', src: n.image, alt: '' }) : null,
        h('span', { class: 'c-name', text: n.name }), st ? h('i', { class: 'c-st c-st-' + st[0], title: st[1], 'aria-label': st[1] }) : null, h('b', { class: 'c-n', text: num(n.total) }));
      it.style.paddingLeft = (n.depth - 1) * 18 + 4 + 'px';
      if (!odooView()) { dragSource(it, n); dropTarget(it, n); }
      out.push(it); if (open) n.kids.forEach(k => add(k, inHit || (q && hit(n))));
    };
    list.forEach(n => add(n, false));
    const keepTop = $('c-tree').scrollTop, fk = $('c-tree').contains(document.activeElement) ? document.activeElement.dataset?.key : null;
    S.afterTree = () => { $('c-tree').scrollTop = keepTop; if (fk) $('c-tree').querySelector('[data-key="' + fk + '"]')?.focus({ preventScroll: true }); };
    fill($('c-tree'), ...(out.length ? out : [h('p', { class: 'soft c-empty', text: q ? 'No category has \u201c' + S.q + '\u201d in its name.' : 'No categories yet. Press New to make the first one.' })]));
    S.afterTree(); moreHint();
  }
  // The list on the left scrolls: when there is more below, it fades out at the bottom and a "More below" button shows.
  function moreHint() { const t = $('c-tree'); if (!t) return; const more = t.scrollHeight - t.scrollTop - t.clientHeight > 12; t.classList.toggle('c-fade', more); $('c-more').hidden = !more; }
  addEventListener('resize', () => moreHint());

  // ---------- drag and drop: categories onto categories, products onto categories ----------
  let drag = null;
  function dragSource(it, n) {
    it.draggable = true;
    it.ondragstart = e => { drag = { node: n }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.name); it.classList.add('c-dragging'); if (n.parent != null) $('c-drop-top').hidden = false; };
    it.ondragend = () => { drag = null; it.classList.remove('c-dragging'); $('c-drop-top').hidden = true; clearDrop(); };
  }
  const clearDrop = () => document.querySelectorAll('.drop-in,.drop-before,.drop-after').forEach(x => x.classList.remove('drop-in', 'drop-before', 'drop-after'));
  function zone(e, it, n) {
    if (drag?.products) return n === null || !n ? 'in' : 'in';
    if (!drag?.node || !n || drag.node.id === n.id) return null;
    let p = n; while (p) { if (p.id === drag.node.id) return null; p = I().by.get(p.parent); }   // not into itself
    if (S.kind !== 'pos') return 'in';
    const r = it.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
    return y < .28 ? 'before' : y > .72 ? 'after' : 'in';
  }
  function dropTarget(it, n, isNone) {
    it.ondragover = e => { if (!drag) return; const z = isNone ? (drag.products ? 'in' : null) : zone(e, it, n); if (!z) return; e.preventDefault(); clearDrop(); it.classList.add('drop-' + z); };
    it.ondragleave = () => it.classList.remove('drop-in', 'drop-before', 'drop-after');
    it.ondrop = async e => {
      e.preventDefault(); const z = [...it.classList].find(c => c.startsWith('drop-'))?.slice(5); clearDrop(); const dd = drag; drag = null; $('c-drop-top').hidden = true; if (!z || !dd) return;
      if (dd.products) { const node = isNone ? null : n.id; await call('cat_assign_set', { p_kind: S.kind, p_ids: dd.products, p_node: node }, (dd.products.length === 1 ? '1 product' : dd.products.length + ' products') + (node ? ' put in ' + n.name : ' taken out (not sorted)'), true); return; }
      await moveNode(dd.node, z === 'in' ? n.id : n.parent ?? null, z === 'in' ? null : { target: n, after: z === 'after' });
    };
  }
  const top = $('c-drop-top');
  top.ondragover = e => { if (drag?.node && drag.node.parent != null) { e.preventDefault(); top.classList.add('drop-in'); } };
  top.ondragleave = () => top.classList.remove('drop-in');
  top.ondrop = async e => { e.preventDefault(); top.classList.remove('drop-in'); const dd = drag; drag = null; top.hidden = true; if (dd?.node) await moveNode(dd.node, null, null); };
  // Move a category into a new place; with `near`, also put it just before or after that category (till buttons only).
  async function moveNode(n, parent, near) {
    if (S.busy) return;
    if ((n.parent ?? null) !== (parent ?? null)) {
      const where = parent == null ? 'the first buttons' : '\u201c' + I().by.get(parent).name + '\u201d';
      if (!near) { await call('cat_save', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p: { parent } }, 'Moved ' + n.name + ' into ' + where); if (parent != null) S.open[S.kind].add(parent); render(); return; }
      S.busy = true; try { await rpc('cat_save', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p: { parent } }); await load(); } catch (e) { S.busy = false; fail(e); await load().catch(() => {}); render(); return; } S.busy = false;
    }
    if (!near) return;
    const sib = (parent == null ? I().tops : I().by.get(parent).kids).map(k => k.id).filter(id => id !== n.id), at = sib.indexOf(near.target.id);
    sib.splice(near.after ? at + 1 : at, 0, n.id);
    await call('cat_order', { p_kind: S.kind, p_parent: parent, p_ids: sib }, 'Moved ' + n.name);
  }

  // ---------- right side ----------
  function main() {
    const sel = S.sel[S.kind], m = $('c-main'); S.head = null;
    const back = () => btn('\u2190 Back to ' + (odooView() ? 'Odoo now: ' : '') + KIND[S.kind].name, () => select(null), 'c-back');
    S.editRefresh = null;
    if (sel === 'edit') return fill(m, back(), editAllMain());
    if (sel === 'none' || sel === 'all') return fill(m, back(), specialMain(sel));
    if (sel === 'onone') return fill(m, back(), odooNoneMain());
    if (typeof sel === 'string' && sel.startsWith('o')) { const o = I().oby.get(+sel.slice(1)); if (o) return fill(m, back(), odooMain(o)); }
    if (typeof sel === 'number') { const n = I().by.get(sel); if (n) return fill(m, nodeMain(n)); }
    fill(m, overview());
  }
  function overview() {
    const d = D(), x = I(), k = KIND[S.kind], c = changes(), hl = S.health[S.kind], sorted = d.total - d.none, ov = odooView();
    const tops = ov ? x.otops : x.tops;
    const card = (title, big, sub, go, label) => h('article', { class: 'h-card c-card' }, h('h3', { text: title }), h('p', { class: 'h-num', text: big }), h('p', { class: 'soft small', text: sub }), go ? btn(label, go, 'c-link') : null);
    const cards = ov ? h('div', { class: 'h-cards c-cards' },
        card('Categories in Odoo', num(d.odoo.length), num(x.otops.length) + ' at the first level'),
        card(S.kind === 'pos' ? 'No till button' : 'In "All" (not sorted)', num(d.odoo_none), 'of ' + num(d.total) + ' active products', () => select('onone'), 'See them'),
        card('Our plan', num(d.nodes.length) + ' categories', c.count ? c.count + ' kinds of changes waiting for Odoo' : 'Same as Odoo now', () => setView('plan'), 'Go to Our plan'))
      : h('div', { class: 'h-cards c-cards' },
        card('Sorted', d.total ? Math.floor(sorted / d.total * 100) + '%' : '0%', num(sorted) + ' of ' + num(d.total) + ' active products have a ' + k.one),
        card('Not sorted yet', num(d.none), S.kind === 'pos' ? 'Cashiers can only find these by search' : 'Odoo keeps these in \u201cAll\u201d', d.none ? () => select('none') : null, 'Sort them'),
        card('Categories', num(d.nodes.length), num(x.tops.length) + ' at the first level' + (hl ? ' \u00b7 ' + (hl.same.length + hl.empty.length + hl.names.length) + ' to tidy in Check-up' : ''), () => checkup(), 'Open Check-up'));
    const tiles = tops.map(n => { const t = h('button', { type: 'button', class: 'c-tile', title: n.name + ': ' + num(n.total) + ' products', onclick: () => select(ov ? 'o' + n.id : n.id) },
        n.image ? h('img', { src: n.image, alt: '', class: 'no-zoom' }) : null, h('span', { text: n.name }), h('small', { text: num(n.total) }));
      if (S.kind === 'pos') t.style.background = COLORS[n.color]?.[0] || '#fff';
      if (!ov) { t.draggable = true;
        t.ondragstart = e => { S.tdrag = n; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.name); t.classList.add('dragging'); };
        t.ondragend = () => { S.tdrag = null; t.classList.remove('dragging'); document.querySelectorAll('.c-tile.drop-b,.c-tile.drop-a').forEach(x => x.classList.remove('drop-b', 'drop-a')); };
        const after = e => { const r = t.getBoundingClientRect(); return e.clientX > r.left + r.width / 2; };
        t.ondragover = e => { if (!S.tdrag || S.tdrag === n) return; e.preventDefault(); const a = after(e); t.classList.toggle('drop-a', a); t.classList.toggle('drop-b', !a); };
        t.ondragleave = () => t.classList.remove('drop-b', 'drop-a');
        t.ondrop = e => { e.preventDefault(); const m = S.tdrag, a = after(e); t.classList.remove('drop-b', 'drop-a'); S.tdrag = null; if (m && m !== n) moveNode(m, null, { target: n, after: a }); }; }
      return t; });
    return h('div', { class: 'c-over' },
      h('h2', { text: (ov ? 'Odoo now: ' : '') + k.name }), h('p', { class: 'soft', text: k.what }), cards,
      h('h3', { class: 'h-title', text: S.kind === 'pos' ? (ov ? 'What the till shows now, before a button is tapped' : 'What the till will show first') : 'First level' }),
      h('p', { class: 'soft small', text: S.kind === 'pos' ? 'Same colours and order as on the till. Click one to open it.' + (ov ? '' : ' To change the order, drag a button to its new place (or use the arrows in Edit all categories).') : 'Click one to open it.' }),
      h('div', { class: 'c-tiles' + (S.kind === 'pos' ? ' till' : '') }, ...tiles));
  }
  function nodeMain(n) {
    const x = I(), st = status(n), k = KIND[S.kind], d = D();
    const chain = []; let p = x.by.get(n.parent); while (p) { chain.unshift(p); p = x.by.get(p.parent); }
    const crumbs = h('p', { class: 'c-crumbs' }, btn('\u2190 ' + k.name, () => select(null), 'c-back'), ...chain.map(a => [' \u203a ', btn(a.name, () => select(a.id), 'c-link')]));
    const photo = S.kind === 'pos' ? h('button', { type: 'button', class: 'c-photo', title: n.image ? 'Change the photo' : 'Add a photo', onclick: () => photoDlg(cur()) }, n.image ? h('img', { src: n.image, alt: 'Photo of ' + n.name, class: 'no-zoom' }) : h('span', { text: 'Add photo' })) : null;
    const cur = () => I().by.get(n.id) || n;   // the newest copy: other changes may have happened since this was drawn
    const mkFacts = c => h('p', { class: 'c-facts' }, h('b', { text: num(c.total) + (c.total === 1 ? ' product' : ' products') }),
      ' \u00b7 ', h('b', { text: num(c.soldAll) }), ' sold in 12 months');
    // what is inside: cards that look like the till buttons (picture, name, how many products); click one to open it
    const mkKids = c => h('section', { class: 'c-inside', hidden: !c.kids.length }, h('h3', { class: 'c-sec', text: 'Inside ' + c.name + ' (' + c.kids.length + ' ' + (S.kind === 'pos' ? (c.kids.length === 1 ? 'button' : 'buttons') : (c.kids.length === 1 ? 'sub-category' : 'sub-categories')) + ')' }),
      h('div', { class: 'c-kidgrid' }, ...c.kids.map(k => { const b = h('button', { type: 'button', class: 'c-kid', title: 'Open ' + k.name, onclick: () => select(k.id) },
        S.kind === 'pos' ? h('span', { class: 'c-kidimg' }, k.image ? h('img', { src: k.image, alt: '', class: 'no-zoom' }) : null) : null,
        h('span', { class: 'c-kidtext' }, h('span', { class: 'c-kidname', text: k.name }), h('small', { text: num(k.total) + (k.total === 1 ? ' product' : ' products') })));
        if (S.kind === 'pos') b.style.setProperty('--c', COLORS[k.color]?.[0] || '#fff'); return b; })),
      c.n ? h('p', { class: 'soft small', text: num(c.n) + (c.n === 1 ? ' product is' : ' products are') + ' on ' + c.name + ' itself, not inside one of these.' }) : null);
    let facts = mkFacts(n), kids = mkKids(n);
    const odoo = h('p', { class: 'c-odoo' }, n.odoo == null ? h('span', { class: 'c-tag new', text: 'New: not in Odoo yet' }) : st ? h('span', { class: 'c-tag changed', text: st[1].replace('Changed: ', 'Changed here: ') + ', waiting for Odoo' }) : h('span', { class: 'c-tag same', text: 'Same as Odoo' }),
      n.odoo == null && n.by ? h('small', { class: 'soft', text: ' Made by ' + who(n.by) }) : null);
    const form = catForm({ node: n });
    const acts = h('div', { class: 'c-btns c-more' },
      btn(S.kind === 'pos' ? 'Add a button inside it' : 'Add a sub-category', () => formDlg({ parent: cur() }), '', { disabled: n.depth >= 3, title: n.depth >= 3 ? 'At most 3 levels' : null }),
      btn('Merge into\u2026', () => mergeDlg(cur())), btn('Delete', () => deleteDlg(cur()), 'c-danger'));
    const list = listBox({ sel: n.id, node: n });
    // everything that changes the category is in one panel, closed until someone asks for it
    const editOpen = () => sessionStorage.getItem('sunsik-cedit') === '1';
    const edit = h('section', { class: 'c-edit', id: 'c-edit', hidden: !editOpen() }, h('h3', { class: 'c-sec', text: 'Change ' + n.name }), form.box, h('h3', { class: 'c-sec c-moresec', text: 'More' }), acts);
    const editBtn = btn(editOpen() ? 'Close changes' : 'Change this category', () => { const o = edit.hidden; edit.hidden = !o; sessionStorage.setItem('sunsik-cedit', o ? '1' : ''); editBtn.textContent = o ? 'Close changes' : 'Change this category'; editBtn.setAttribute('aria-expanded', o); if (o) edit.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 'c-editbtn', { 'aria-expanded': editOpen(), 'aria-controls': 'c-edit' });
    S.head = () => { const c = cur(), f = mkFacts(c), k = mkKids(c); facts.replaceWith(f); facts = f; kids.replaceWith(k); kids = k;
 S.list?.setTabs?.(); };
    return h('div', { class: 'c-node' }, crumbs, h('div', { class: 'c-head' }, photo, h('div', { class: 'c-headtext' }, h('h2', { text: n.name }), facts, odoo), editBtn), edit, kids,
      h('h3', { class: 'c-sec c-prodsec', text: 'Products in ' + n.name }), list.box);
  }
  function dots(now, pick) {
    return h('div', { class: 'c-dots', role: 'group', 'aria-label': 'Colour' }, ...COLORS.map(([c, name], i) => h('button', { type: 'button', class: 'c-dot', style: 'background:' + c, title: name, 'aria-label': name, 'aria-pressed': now === i, onclick: () => { if (now !== i) pick(i); } })));
  }
  function specialMain(sel) {
    const d = D(), none = sel === 'none';
    const head = h('div', {}, h('h2', { text: none ? 'Not sorted yet' : 'All products' }),
      h('p', { class: 'soft', text: none ? (S.kind === 'pos' ? 'These have no till button, so cashiers can only find them by search. ' : 'These have no product category: Odoo keeps them in \u201cAll\u201d. ') + 'A suggestion is shown when one is found: check it, then press Put there, or tick several and use the buttons at the bottom. You can also drag products onto a category on the left.'
        : 'Every active product, with its ' + KIND[S.kind].one + '. Type a name to find where a product is.' }));
    return h('div', {}, head, listBox({ sel, mode: none ? 'none' : 'all' }).box);
  }
  function odooMain(o) {
    const plan = D().nodes.find(n => n.odoo === o.id);
    return h('div', {}, h('p', { class: 'c-crumbs soft small', text: 'Odoo now \u203a ' + o.path }), h('div', { class: 'c-head' },
      S.kind === 'pos' ? h('div', { class: 'c-photo', style: 'background:' + COLORS[o.color]?.[0] }, o.image ? h('img', { src: o.image, alt: '', class: 'no-zoom' }) : null) : null,
      h('div', { class: 'c-headtext' }, h('h2', { text: o.name }), h('p', { class: 'c-facts' }, h('b', { text: num(o.total) + ' products' }), o.kids.length ? ' (' + num(o.n) + ' here)' : ''),
        h('p', { class: 'soft small' }, plan ? ['In our plan: ', btn(plan.path, () => { S.view = 'plan'; select(plan.id); }, 'c-link')] : 'Not in our plan any more: it will be removed from Odoo when the plan is uploaded.'))),
      listBox({ sel: 'o' + o.id, mode: 'odoo', odoo: o.id }).box);
  }
  function odooNoneMain() {
    return h('div', {}, h('h2', { text: S.kind === 'pos' ? 'No till button in Odoo now' : 'In \u201cAll\u201d in Odoo now' }), h('p', { class: 'soft', text: 'As Odoo is now (' + SNAP + ').' }), listBox({ sel: 'onone', mode: 'odoo', odoo: null }).box);
  }

  // ---------- product list ----------
  function listBox(cfg) {
    const n = cfg.node, L = { sel: cfg.sel, tab: n ? (S.list?.sel === cfg.sel ? S.list.tab : 'in') : cfg.mode, sub: true, q: '', rows: [], count: 0, picked: new Set(), asked: 0, from: 0 };
    const ro = cfg.mode === 'odoo';
    const tabs = n ? h('div', { class: 'c-tabs', role: 'tablist' }) : null;
    const q = h('input', { type: 'search', placeholder: 'Filter by name', 'aria-label': 'Filter products', autocomplete: 'off', oninput: () => { clearTimeout(q.t); q.t = setTimeout(() => { L.q = q.value.trim(); reload(); }, 300); } });
    const sub = n && n.kids.length ? h('label', { class: 'c-check' }, h('input', { type: 'checkbox', checked: true, onchange: e => { L.sub = e.target.checked; reload(); } }), ' Include the buttons inside') : null;
    const all = h('input', { type: 'checkbox', 'aria-label': 'Choose all on this page', onchange: e => { for (const r of L.rows) e.target.checked ? L.picked.add(r.id) : L.picked.delete(r.id); paint(); bar(); } });
    const body = h('tbody'), more = h('div', { class: 'c-loadmore soft small', hidden: true, text: 'Loading more...' }), info = h('p', { class: 'soft small c-count' });
    const table = h('table', { class: 'b-table c-table' }, h('thead', {}, h('tr', {}, ro ? null : h('th', { class: 'c-ck' }, all), h('th', { text: 'Product' }), h('th', { class: 'num', text: 'Sold in 12 months' }), h('th', { class: 'num', text: 'Price' }))), body);
    const bulk = h('div', { class: 'c-bulk', hidden: true });
    const box = h('div', { class: 'c-list' }, tabs, h('div', { class: 'c-lfilters' }, q, sub), info, table, more, bulk);
    // Endless list: when the end of the list comes near the bottom of the screen, the next 50 load by themselves.
    const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) next(); }, { rootMargin: '0px 0px 600px 0px' });
    seen.observe(more);
    function next() { if (!box.isConnected) { if (L.rows.length) seen.disconnect(); return; } if (more.hidden || L.busy) return; fetchRows(true); }
    L.box = box; L.reload = reload; L.setTabs = () => setTabs(); S.list = L;
    const cn = () => n ? I().by.get(n.id) || n : null;
    function setTabs() {
      if (!tabs) return;
      const t = (key, label) => h('button', { type: 'button', role: 'tab', 'aria-selected': L.tab === key, onclick: () => { if (L.tab !== key) { L.tab = key; L.picked.clear(); setTabs(); reload(); } } }, label);
      fill(tabs, t('in', ['In this category ', h('b', { text: num(cn().total) })]), t('match', cn().words.trim() ? ['Suggested by words', h('b', { id: 'c-nmatch', text: '' })] : 'Suggested by words'));
    }
    const mode = () => n ? L.tab : cfg.mode;
    async function fetchRows(more_, quiet) {
      if (more_ && (L.busy || L.fresh)) return;
      if (!more_) { L.fresh = true; if (!quiet) more.hidden = true; }
      const mine = ++L.asked, from = more_ ? L.rows.length : 0, limit = quiet && !more_ ? Math.min(200, Math.max(50, L.rows.length)) : 50;
      let anchor = null, focus = null;
      if (quiet && !more_) { anchor = [...body.children].filter(t => t.dataset.id && t.getBoundingClientRect().bottom > 80).slice(0, 12).map(t => ({ id: t.dataset.id, top: t.getBoundingClientRect().top }));
        const a = document.activeElement; if (a && body.contains(a)) focus = { id: a.closest('tr')?.dataset.id, ck: a.matches('input') }; }
      if (!more_ && !quiet) { fill(body, h('tr', {}, h('td', { colspan: 4, class: 'soft', text: 'Loading...' }))); info.textContent = ''; }
      if (n && L.tab === 'match' && !cn().words.trim()) { fill(body, h('tr', {}, h('td', { colspan: 4, class: 'soft c-hint', text: 'It has no words yet. Press \u201cChange this category\u201d, type words that are in its products\u2019 names (for example pen, gel pen) and save: products with those words that are not in it yet show here, ready to add.' }))); more.hidden = true; L.fresh = false; return; }
      L.busy = !!more_; try {
        const r = await rpc('cat_products', { p_kind: S.kind, p_mode: mode(), p_node: n ? n.id : cfg.odoo ?? null, p_sub: L.sub, p_q: L.q, p_sort: 'sold', p_from: from, p_limit: limit });
        if (mine !== L.asked || !box.isConnected) return;
        if (!more_) L.fresh = false;
        if (more_) { const have = new Set(L.rows.map(x => x.id)); r.rows = r.rows.filter(x => !have.has(x.id)); }
        L.count = r.count; L.rows = more_ ? [...L.rows, ...r.rows] : r.rows;
        if (!more_ && !quiet) L.picked.clear(); else if (quiet) { const here = new Set(r.rows.map(x => x.id)); for (const id of [...L.picked]) if (!here.has(id)) L.picked.delete(id); }
        const rows = r.rows.map(row);
        more_ ? body.append(...rows) : fill(body, ...(rows.length ? rows : [h('tr', {}, h('td', { colspan: 4, class: 'soft', text: L.q ? 'Nothing matches \u201c' + L.q + '\u201d.' : mode() === 'none' ? 'Every product is sorted. Well done.' : mode() === 'match' ? 'Every product these words find is already in it.' : 'No products here yet. Add them from Not sorted, from Suggested by words, or drag them here.' }))]));
        say();
        if (anchor?.length) { for (const a of anchor) { const tr = [...body.children].find(t => t.dataset.id === a.id); if (tr) { scrollBy(0, tr.getBoundingClientRect().top - a.top); break; } } }
        if (focus?.id) { const tr = [...body.children].find(t => t.dataset.id === focus.id); (focus.ck ? tr?.querySelector('input') : tr?.querySelector('.c-pname'))?.focus({ preventScroll: true }); }
        more.hidden = L.rows.length >= r.count; all.checked = false; bar();
        L.busy = false; if (!more.hidden) requestAnimationFrame(() => { if (more.getBoundingClientRect().top < innerHeight + 600) next(); });
      } catch (e) { if (mine !== L.asked) return; L.busy = false; L.fresh = false;
        if (more_) { more.hidden = true; body.append(h('tr', {}, h('td', { colspan: 4, class: 'error' }, e.message + ' ', btn('Try again', ev => { ev.target.closest('tr').remove(); more.hidden = false; fetchRows(true); }, 'c-mini')))); }
        else fill(body, h('tr', {}, h('td', { colspan: 4, class: 'error', text: e.message }))); }
    }
    function say() {
      info.textContent = num(L.count) + (L.count === 1 ? ' product' : ' products') + (L.q ? ' match \u201c' + L.q + '\u201d' : '') + (mode() === 'match' ? ' have its words but are not in it' : '') + '. Best sellers first.';
      const nm = $('c-nmatch'); if (nm && mode() === 'match') nm.textContent = ' ' + num(L.count);
    }
    function reload(quiet) { L.from = 0; fetchRows(false, quiet); }
    // After products were moved: rows that no longer belong here fade out, the others show their new category. The page does not jump.
    L.applied = pairs => {
      const m = mode(), inside = new Set(); if (n) { const walk = c => { inside.add(c.id); if (L.sub || m === 'match') c.kids.forEach(walk); }; walk(cn()); }
      const stays = node => m === 'none' ? node == null : m === 'all' ? true : m === 'in' ? inside.has(node) : m === 'match' ? !inside.has(node) : true;
      for (const [id, node] of pairs) {
        L.picked.delete(id); const tr = [...body.children].find(t => +t.dataset.id === id), p = L.rows.find(r => r.id === id); if (!tr || !p) continue;
        if (stays(node)) { p.node = node; p.path = node ? I().by.get(node)?.path || null : null; p.sug = null; tr.replaceWith(row(p)); }
        else { L.rows = L.rows.filter(r => r.id !== id); L.count = Math.max(0, L.count - 1); tr.classList.add('c-gone'); setTimeout(() => tr.remove(), 260); }
      }
      all.checked = false; bar(); say(); more.hidden = L.rows.length >= L.count;
      if (L.count > L.rows.length) setTimeout(() => { if (more.getBoundingClientRect().top < innerHeight + 600) next(); }, 300);
      else if (!L.count) setTimeout(() => fetchRows(false, true), 300);
    };
    function row(p) {
      const ck = ro ? null : h('input', { type: 'checkbox', 'aria-label': 'Choose ' + p.name, checked: L.picked.has(p.id), onchange: e => { e.target.checked ? L.picked.add(p.id) : L.picked.delete(p.id); bar(); } });
      const where = [];
      if (mode() === 'all' || mode() === 'match' || (mode() === 'in' && L.sub && n?.kids.length)) where.push(p.path ? 'In ' + p.path : 'Not sorted');
      if (!ro) where.push(KIND[S.kind].other + ': ' + (p.other || 'not sorted'));
      if (mode() === 'none' && p.odoo) where.push('In Odoo now: ' + p.odoo);
      const sug = p.sug && !ro ? h('div', { class: 'c-sug' }, h('span', {}, 'Suggested: ', h('b', { text: p.sug.path }), h('small', { text: ' \u00b7 ' + p.sug.why })), btn('Put there', e => { e.stopPropagation(); call('cat_assign_set', { p_kind: S.kind, p_ids: [p.id], p_node: p.sug.node }, p.name + ' put in ' + p.sug.path, true); }, 'c-mini')) : null;
      const add = !ro && mode() === 'match' ? btn('Add', e => { e.stopPropagation(); call('cat_assign_set', { p_kind: S.kind, p_ids: [p.id], p_node: n.id }, p.name + ' added to ' + n.name, true); }, 'c-mini') : null;
      const name = h('div', { class: 'b-name' }, pic(p.image), h('span', {}, h('button', { type: 'button', class: 'c-pname', onclick: () => openItem(p.id), text: p.name }), where.length ? h('small', { text: where.join(' \u00b7 ') }) : null, sug), add);
      const tr = h('tr', { class: L.picked.has(p.id) ? 'c-picked' : '' }, ro ? null : h('td', { class: 'c-ck' }, ck), h('td', {}, name), h('td', { class: 'num', text: num(p.q12) }), h('td', { class: 'num price', text: money(p.price) }));
      if (!ro) { tr.draggable = true; tr.ondragstart = e => { const ids = L.picked.has(p.id) ? [...L.picked] : [p.id]; drag = { products: ids }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ids.length + ' products'); }; tr.ondragend = () => { drag = null; clearDrop(); }; }
      tr.dataset.id = p.id; return tr;
    }
    function paint() { for (const tr of body.children) { const id = +tr.dataset.id, ck = tr.querySelector('input'); if (ck) ck.checked = L.picked.has(id); tr.classList.toggle('c-picked', L.picked.has(id)); } }
    function bar() {
      for (const tr of body.children) tr.classList.toggle('c-picked', L.picked.has(+tr.dataset.id));
      const ids = [...L.picked], c = ids.length; bulk.hidden = !c || ro; if (!c) return;
      const sugs = L.rows.filter(r => L.picked.has(r.id) && r.sug);
      fill(bulk, h('b', { text: c + ' chosen' }),
        mode() === 'match' ? btn('Add to ' + n.name, () => call('cat_assign_set', { p_kind: S.kind, p_ids: ids, p_node: n.id }, c + ' products added to ' + n.name, true), 'primary') : null,
        sugs.length ? btn('Use the suggestions (' + sugs.length + ')', () => useSugs(sugs), mode() !== 'match' ? 'primary' : '') : null,
        btn('Move to\u2026', async () => { const to = await pick({ title: 'Put ' + c + ' products in', allowNone: true }); if (to === undefined) return; call('cat_assign_set', { p_kind: S.kind, p_ids: ids, p_node: to }, c + ' products ' + (to ? 'put in ' + I().by.get(to).name : 'taken out (not sorted)'), true); }),
        mode() === 'in' ? btn('Take out', () => call('cat_assign_set', { p_kind: S.kind, p_ids: ids, p_node: null }, c + ' products taken out (not sorted)', true)) : null,
        btn('Clear', () => { L.picked.clear(); paint(); bar(); all.checked = false; }, 'c-link'));
    }
    async function useSugs(sugs) {
      if (S.busy) return; S.busy = true; const groups = new Map(); for (const r of sugs) { if (!groups.has(r.sug.node)) groups.set(r.sug.node, []); groups.get(r.sug.node).push(r.id); }
      let n_ = 0; try { for (const [node, ids] of groups) n_ += await rpc('cat_assign_set', { p_kind: S.kind, p_ids: ids, p_node: node }); } catch (e) { fail(e); }
      S.busy = false; await done(n_ + ' products put where suggested' + (groups.size > 1 ? ' (' + groups.size + ' categories, each one is in History)' : ''), { pairs: [...groups].flatMap(([node, ids]) => ids.map(i => [i, node])) });
    }
    setTabs(); reload();
    return L;
  }

  // ---------- dialogs ----------
  function open(d, title, ...body) { fill(d, btn('\u00d7', () => d.close(), 'x', { 'aria-label': 'Close' }), h('h2', { id: d.id + '-t', text: title }), ...body); if (!d.open) d.showModal(); return d; }
  const errLine = () => h('p', { class: 'error', role: 'alert' });
  function pick({ title, allowTop, allowNone, exclude, maxDepth }) {
    return new Promise(res => {
      let done_ = false; const finish = v => { if (done_) return; done_ = true; pickDlg.close(); res(v); };
      const x = I(), q = h('input', { type: 'search', placeholder: 'Find a category', 'aria-label': 'Find a category', autocomplete: 'off' }), list = h('div', { class: 'c-picklist', role: 'listbox' });
      const draw = () => { const t = q.value.trim().toLowerCase(), out = [];
        if (allowTop && !t) out.push(btn(S.kind === 'pos' ? 'A first button (top level)' : 'Top level', () => finish(null), 'c-pickrow c-pickspecial'));
        if (allowNone && !t) out.push(btn('Not sorted (no ' + KIND[S.kind].one + ')', () => finish(null), 'c-pickrow c-pickspecial'));
        const walk = n => { const bad = exclude?.has(n.id) || (maxDepth && n.depth > maxDepth), ok = !t || n.path.toLowerCase().includes(t);
          if (ok) { const b = btn([h('span', { text: n.name }), h('small', { text: (n.depth > 1 ? n.path.slice(0, n.path.lastIndexOf(' \u203a ')) + ' \u00b7 ' : '') + num(n.total) })], () => finish(n.id), 'c-pickrow', { disabled: bad }); b.style.paddingLeft = (t ? 0 : (n.depth - 1) * 20) + 12 + 'px'; out.push(b); }
          if (!exclude?.has(n.id)) n.kids.forEach(walk); };
        x.tops.forEach(walk); fill(list, ...(out.length ? out : [h('p', { class: 'soft', text: 'Nothing found.' })])); };
      q.oninput = draw; q.onkeydown = e => { if (e.key === 'Enter') { const b = list.querySelector('button:not(:disabled)'); if (b) { e.preventDefault(); b.click(); } } };
      pickDlg.onclose = () => finish(undefined);
      open(pickDlg, title, q, list); draw(); q.focus();
    });
  }
  // ---------- one form for a category (v52): change it, or make a new one ----------
  // Picture, name, where it sits, colour and words in one place, saved together with one button.
  function catForm({ node, parent }) {
    const pos = S.kind === 'pos', x = I(), latest = () => (node && I().by.get(node.id)) || node;
    let par, color, image, blob, asked = 0;
    const err = errLine(), warn = h('p', { class: 'small c-warn' }), wsay = h('p', { class: 'soft small c-wsay' });
    const name = h('input', { type: 'text', maxlength: 50, 'aria-label': 'Name', autocomplete: 'off', spellcheck: 'true' });
    const words = h('input', { type: 'text', maxlength: 400, placeholder: 'For example: pen, gel pen, ballpoint', 'aria-label': 'Words that suggest products', autocomplete: 'off', spellcheck: 'false' });
    const pic = pos ? h('button', { type: 'button', class: 'c-photo c-fpic', title: 'Change the picture' }) : null;
    const picBtns = pos ? h('div', { class: 'c-fpicbtns' }) : null;
    const where = h('p', { class: 'c-where' });
    const save = btn(node ? 'Save changes' : 'Make it', () => go(), 'primary'), cancel = btn(node ? 'Undo my edits' : 'Cancel', () => node ? reset() : dlg.close());
    let colorBox = pos ? h('span') : null;
    function reset() {
      const n = latest(); par = n ? n.parent ?? null : parent ? parent.id : null; color = n ? n.color : parent ? parent.color : 0; image = n ? n.image || null : null; blob = null;
      name.value = n ? n.name : ''; words.value = n ? n.words : ''; err.textContent = ''; drawPic(); drawWhere(); drawColor(); check(); count();
    }
    function drawPic() {
      if (!pos) return; pic.style.background = COLORS[color]?.[0] || '#fff';
      fill(pic, image ? h('img', { src: image, alt: 'Picture', class: 'no-zoom' }) : h('span', { text: 'Add a picture' }));
      fill(picBtns, btn(image ? 'Change picture' : 'Add picture', choosePic, 'c-mini'), image ? btn('Take it off', () => { image = null; blob = null; drawPic(); check(); }, 'c-mini') : null);
    }
    function choosePic() { photoDlg(latest() || { name: name.value.trim() || 'the new category', color }, b => { blob = b; image = URL.createObjectURL(b); drawPic(); check(); }); }
    function drawWhere() {
      fill(where, h('b', { text: par == null ? (pos ? 'A first button on the till' : 'Top level (first list)') : x.by.get(par)?.path || '?' }), ' ',
        btn('Change', async () => { const to = await pick({ title: 'Put it inside', allowTop: true, exclude: node ? new Set([node.id]) : null, maxDepth: 2 }); if (to !== undefined) { par = to; drawWhere(); check(); } }, 'c-link'));
    }
    function drawColor() { if (!pos) return; const nb = dots(color, c => { color = c; drawColor(); drawPic(); check(); }); colorBox.replaceWith(nb); colorBox = nb; }
    // only what was changed is sent
    function fields() {
      const n = latest(), p = {}, v = name.value.trim().replace(/\s+/g, ' ');
      if (!n || v !== n.name) p.name = v;
      if (!n || (par ?? null) !== (n.parent ?? null)) p.parent = par;
      if (pos && (!n || color !== n.color)) p.color = color;
      if (!n ? words.value.trim() : words.value.trim() !== n.words.trim()) p.words = words.value.trim();
      return p;
    }
    function check() {
      const v = name.value.trim().replace(/\s+/g, ' '), sibs = par == null ? x.tops : x.by.get(par)?.kids || [], same = v && sibs.find(s => s.name.toLowerCase() === v.toLowerCase() && s.id !== node?.id);
      const like = !same && v.length > 2 && D().nodes.filter(s => s.id !== node?.id && s.name.toLowerCase().replace(/(ies|es|s)$/, '') === v.toLowerCase().replace(/(ies|es|s)$/, ''));
      warn.textContent = !v ? 'Type a name.' : same ? 'There is already \u201c' + same.name + '\u201d in the same place.' : like?.length ? 'There is already a look-alike: ' + like.map(s => s.path).join(', ') + '. Use that one if it is the same thing.' : v === v.toLowerCase() && /[a-z]/.test(v) ? 'Tip: start each word with a capital, like the other names.' : '';
      warn.classList.toggle('error', !v || !!same);
      const p = fields(), dirty = Object.keys(p).length || blob || (node && (image || null) !== (latest().image || null));
      save.disabled = !v || !!same || !dirty; if (node) cancel.hidden = !dirty;
    }
    async function count() {
      const mine = ++asked, w = words.value.trim();
      if (!w) { wsay.textContent = 'No words: products are only added by hand.'; return; }
      if (!node) { wsay.textContent = 'After you make it, the products these words find show under \u201cSuggested by words\u201d.'; return; }
      wsay.textContent = 'Counting...';
      try { const r = await rpc('cat_words_count', { p_kind: S.kind, p_node: node.id, p_words: w }); if (mine !== asked) return;
        wsay.textContent = num(r.all) + ' products have these words. ' + (r.new ? num(r.new) + ' are not in it yet: after saving, they show under \u201cSuggested by words\u201d.' : 'All of them are in it already.'); }
      catch (e) { if (mine === asked) wsay.textContent = e.message; }
    }
    async function go() {
      save.disabled = true; err.textContent = ''; const p = fields(), v = name.value.trim();
      try {
        if (blob) { const sq = await square(blob), path = 'cat/' + crypto.randomUUID() + '.jpg';
          await api('/storage/v1/object/product-photos/' + path, { method: 'POST', body: sq, headers: { 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000' }, slow: true });
          p.image = URL_ + '/storage/v1/object/public/product-photos/' + path; }
        else if (node && !image && latest().image) p.image = null;
        const id = await rpc('cat_save', { p_kind: S.kind, p_id: node ? node.id : null, p_ver: node ? latest().ver : null, p });
        if (!node) { dlg.close(); S.sel[S.kind] = id; }
        if (par != null) S.open[S.kind].add(par);
        await done(node ? 'Saved ' + v : 'Made ' + v + (p.words ? '. Its suggested products are under \u201cSuggested by words\u201d.' : '. Now add its products.'));
        if (p.words && S.list?.box?.isConnected) { S.list.tab = 'match'; S.list.picked.clear(); S.list.setTabs(); S.list.reload(); }
      } catch (e) { err.textContent = e.message; save.disabled = false; if (/changed|deleted/.test(e.message)) { await load().catch(() => {}); render(); } }
    }
    name.oninput = check; name.onkeydown = e => { if (e.key === 'Enter' && !save.disabled) save.click(); };
    words.oninput = () => { check(); clearTimeout(count.t); count.t = setTimeout(count, 350); };
    if (pic) pic.onclick = choosePic;
    const field = (label, ...body) => h('div', { class: 'c-field' }, h('span', { class: 'c-label', text: label }), ...body);
    const box = h('div', { class: 'c-form' + (pos ? '' : ' nopic') },
      pos ? h('div', { class: 'c-fpicbox' }, pic, picBtns, h('p', { class: 'soft small', text: 'The till shows it small, next to the name.' })) : null,
      h('div', { class: 'c-ffields' },
        field('Name', name, warn),
        field('Inside', where),
        pos ? field('Colour on the till', colorBox) : null,
        field('Words that suggest products (you can leave it empty)', words, wsay, h('p', { class: 'soft small', text: 'Separate with commas. pen also finds pens. A word with \u2212 in front keeps products out (\u2212pencil). Nothing moves by itself.' })),
        node && node.odoo != null && node.o?.name !== node.name ? h('p', { class: 'soft small', text: 'In Odoo it is still called \u201c' + node.o?.name + '\u201d until the plan is uploaded.' }) : null,
        err, h('div', { class: 'bar' }, save, cancel)));
    reset();
    return { box, focus: () => { name.focus(); if (!node) name.select(); } };
  }
  function formDlg({ parent }) {
    const f = catForm({ parent });
    open(dlg, 'New ' + KIND[S.kind].one + (parent ? ' inside \u201c' + parent.name + '\u201d' : ''), f.box);
    f.focus();
  }

  // ---------- edit all (v52): every category in one table, each change saves by itself ----------
  function editAllMain() {
    const pos = S.kind === 'pos', x = I(), rows = [], q = h('input', { type: 'search', placeholder: 'Find a category', 'aria-label': 'Find a category', autocomplete: 'off' });
    const body = h('tbody');
    function row(n) {
      const cur = () => I().by.get(n.id) || n, state = h('span', { class: 'c-estate small', role: 'status' });
      const saveP = async (p, rebuild) => {
        state.className = 'c-estate small'; state.textContent = 'Saving...';
        try { await rpc('cat_save', { p_kind: S.kind, p_id: n.id, p_ver: cur().ver, p }); await load(); try { S.last = (await rpc('cat_version'))?.id ?? S.last; } catch { /* */ }
          state.textContent = '\u2713 Saved'; state.classList.add('ok'); badges(); special(); tree(); rebuild ? main() : refresh(); }
        catch (e) { state.textContent = e.message; state.classList.add('error'); await load().catch(() => {}); refresh(); } };
      const name = h('input', { type: 'text', value: n.name, maxlength: 50, 'aria-label': 'Name of ' + n.name, autocomplete: 'off' });
      const commit = () => { const v = name.value.trim().replace(/\s+/g, ' '); if (!v) { name.value = cur().name; return; } if (v !== cur().name) saveP({ name: v }); };
      name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } if (e.key === 'Escape') { name.value = cur().name; name.blur(); } };
      name.onblur = commit;
      const pic = pos ? h('button', { type: 'button', class: 'c-epic', title: 'Change the picture of ' + n.name, onclick: () => photoDlg(cur()) }) : null;
      const sw = pos ? h('button', { type: 'button', class: 'c-esw', title: 'Change the colour', onclick: () => open(dlg, 'Colour of \u201c' + cur().name + '\u201d on the till', dots(cur().color, c => { dlg.close(); saveP({ color: c }); })) }) : null;
      const inside = h('span', { class: 'c-ein' });
      const move = btn('Change', async () => { const to = await pick({ title: 'Put \u201c' + cur().name + '\u201d inside', allowTop: true, exclude: new Set([n.id]), maxDepth: 2 }); if (to !== undefined && (to ?? null) !== (cur().parent ?? null)) saveP({ parent: to }, true); }, 'c-link');
      const sibs = () => { const c = cur(); return c.parent == null ? I().tops : I().by.get(c.parent)?.kids || []; };
      const step = d => { const list = sibs(), i = list.findIndex(k => k.id === n.id), t = list[i + d]; if (t) moveNode(cur(), cur().parent ?? null, { target: t, after: d > 0 }); };
      const up = btn('\u2191', () => step(-1), 'c-mini c-arrow', { 'aria-label': 'Show ' + n.name + ' earlier', title: 'Earlier on the till' }), down = btn('\u2193', () => step(1), 'c-mini c-arrow', { 'aria-label': 'Show ' + n.name + ' later', title: 'Later on the till' });
      const count = h('td', { class: 'num' });
      const tr = h('tr', { class: 'c-erow d' + n.depth }, pos ? h('td', {}, pic) : null, h('td', {}, h('div', { class: 'c-ename', style: 'margin-left:' + (n.depth - 1) * 26 + 'px' }, name), state),
        pos ? h('td', {}, sw) : null, h('td', {}, inside, ' ', move), h('td', { class: 'c-eord' }, up, down), count, h('td', {}, btn('Open', () => select(n.id), 'c-mini')));
      function refresh() { const c = cur(); if (pic) { pic.style.background = COLORS[c.color]?.[0] || '#fff'; fill(pic, c.image ? h('img', { src: c.image, alt: '', class: 'no-zoom' }) : h('span', { text: '+' })); }
        if (sw) { sw.style.background = COLORS[c.color]?.[0] || '#fff'; sw.textContent = COLORS[c.color]?.[1] || ''; }
        inside.textContent = c.parent == null ? (pos ? 'First button' : 'Top level') : I().by.get(c.parent)?.name || ''; count.textContent = num(c.total); const l = sibs(), i = l.findIndex(k => k.id === n.id); up.disabled = i <= 0; down.disabled = i < 0 || i >= l.length - 1; if (document.activeElement !== name) name.value = c.name; }
      refresh(); tr.refresh = refresh; tr.dataset.find = n.path.toLowerCase(); return tr;
    }
    const walk = n => { rows.push(row(n)); n.kids.forEach(walk); }; x.tops.forEach(walk);
    fill(body, ...rows);
    q.oninput = () => { const t = q.value.trim().toLowerCase(); for (const r of rows) r.hidden = !!t && !r.dataset.find.includes(t); };
    S.editRefresh = () => rows.forEach(r => r.refresh());
    return h('div', { class: 'c-editall' },
      h('h2', { text: 'Edit all ' + KIND[S.kind].name.toLowerCase() }),
      h('p', { class: 'soft', text: 'Change names, ' + (pos ? 'pictures, colours, ' : '') + 'where each one sits and the order (\u2191 \u2193). Indented rows are inside the row above. Each change saves by itself (press Enter after a name). Undo is in History.' }),
      h('div', { class: 'c-eabar' }, q, btn('New ' + KIND[S.kind].one, () => formDlg({ parent: null }), 'primary')),
      h('table', { class: 'b-table c-etable' }, h('thead', {}, h('tr', {}, pos ? h('th', { text: 'Picture' }) : null, h('th', { text: 'Name' }), pos ? h('th', { text: 'Colour' }) : null, h('th', { text: 'Inside' }), h('th', { text: 'Order' }), h('th', { class: 'num', text: 'Products' }), h('th', {}))), body));
  }

  async function makeNew() {
    const sel = S.sel[S.kind], n = typeof sel === 'number' ? I().by.get(sel) : null;
    formDlg({ parent: n && n.depth < 3 ? n : null });
  }
  async function moveDlg(n) {
    const ex = new Set([n.id]); const to = await pick({ title: 'Move \u201c' + n.name + '\u201d into', allowTop: true, exclude: ex, maxDepth: 2 });
    if (to === undefined || (to ?? null) === (n.parent ?? null)) return;
    await moveNode(n, to, null);
  }
  async function mergeDlg(n) {
    const to = await pick({ title: 'Merge \u201c' + n.name + '\u201d into', exclude: new Set([n.id]) }); if (to === undefined || to === null) return;
    const t = I().by.get(to), err = errLine();
    open(dlg, 'Merge \u201c' + n.name + '\u201d into \u201c' + t.name + '\u201d?',
      h('p', { text: 'Its ' + num(n.n) + (n.n === 1 ? ' product' : ' products') + (n.kids.length ? ' and ' + n.kids.length + ' sub-categories' : '') + ' go into ' + t.path + ', then \u201c' + n.name + '\u201d is gone. Use this when two categories are the same thing.' }),
      n.words.trim() ? h('p', { class: 'soft small', text: 'Its words (' + n.words + ') are not copied: add them to ' + t.name + ' if you want them.' }) : null, err,
      h('div', { class: 'bar' }, btn('Merge', async () => { try { await rpc('cat_remove', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p_into: to, p_products_to: null }); dlg.close(); S.sel[S.kind] = to; await done('Merged ' + n.name + ' into ' + t.name); } catch (e) { err.textContent = e.message; } }, 'primary'), btn('Cancel', () => dlg.close())));
  }
  function deleteDlg(n) {
    const x = I(), parent = x.by.get(n.parent); let to = parent ? parent.id : null;
    const err = errLine(), dest = h('p', { class: 'c-where' });
    const draw = () => fill(dest, 'Its ' + num(n.n) + (n.n === 1 ? ' product goes' : ' products go') + ' to: ', h('b', { text: to == null ? 'Not sorted' : x.by.get(to).path }), ' ',
      btn('Change', async () => { const t = await pick({ title: 'Put its products in', allowNone: true, exclude: new Set([n.id]) }); if (t !== undefined) { to = t; draw(); } }, 'c-link'));
    draw();
    open(dlg, 'Delete \u201c' + n.name + '\u201d?', n.n ? dest : h('p', { text: 'It has no products of its own.' }),
      n.kids.length ? h('p', { text: 'Its ' + n.kids.length + ' sub-categories (' + n.kids.map(k => k.name).join(', ') + ') move up to ' + (parent ? parent.name : 'the first level') + '.' }) : null,
      h('p', { class: 'soft small', text: n.odoo != null ? 'It goes from Odoo only when the plan is uploaded. You can undo this in History.' : 'You can undo this in History.' }), err,
      h('div', { class: 'bar' }, btn('Delete', async () => { try { await rpc('cat_remove', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p_into: null, p_products_to: to }); dlg.close(); S.sel[S.kind] = parent ? parent.id : null; await done('Deleted ' + n.name); } catch (e) { err.textContent = e.message; } }, 'primary c-dangerbtn'), btn('Cancel', () => dlg.close())));
  }
  // Category photo (till buttons): paste, a file, or the photo of one of its products. Odoo shows it at 128 px.
  function photoDlg(n, onBlob) {
    const dlg = phDlg;
    const err = errLine(), busyP = h('p', { class: 'soft small', role: 'status' }), file = h('input', { type: 'file', accept: 'image/*', hidden: true }), grid = h('div', { class: 'c-pgrid' });
    const use = async getBlob => { err.textContent = ''; busyP.textContent = onBlob ? 'Reading the photo...' : 'Saving the photo...';
      if (onBlob) { try { const b = await getBlob(); await square(b); dlg.close(); onBlob(b); } catch (e) { busyP.textContent = ''; err.textContent = e.message; } return; }
      try { const blob = await square(await getBlob()), path = 'cat/' + crypto.randomUUID() + '.jpg';
        await api('/storage/v1/object/product-photos/' + path, { method: 'POST', body: blob, headers: { 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000' }, slow: true });
        await rpc('cat_save', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p: { image: URL_ + '/storage/v1/object/public/product-photos/' + path } }); dlg.close(); await done('Photo saved for ' + n.name, true); }
      catch (e) { busyP.textContent = ''; err.textContent = e.message; } };
    file.onchange = () => { const f = file.files[0]; file.value = ''; if (f) use(async () => f); };
    dlg.onpaste = e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); use(async () => f); } };
    dlg.addEventListener('close', () => { dlg.onpaste = null; }, { once: true });
    open(dlg, 'Photo for \u201c' + n.name + '\u201d',
      h('div', { class: 'c-pnow' }, h('div', { class: 'c-photo big', style: 'background:' + COLORS[n.color][0] }, n.image ? h('img', { src: n.image, alt: '', class: 'no-zoom' }) : h('span', { text: 'No photo' })),
        h('div', {}, h('p', { text: 'Copy a photo and press Ctrl+V here, or choose a file. A simple picture works best: the till shows it small, next to the name.' }),
          h('div', { class: 'bar' }, btn('Choose a file', () => file.click(), 'primary'), !onBlob && n.image ? btn('Take the photo off', async () => { dlg.close(); await call('cat_save', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p: { image: null } }, 'Photo taken off ' + n.name, true); }) : null))),
      file, h('h3', { class: 'h-title', text: 'Or use the photo of one of its products' }), grid, busyP, err);
    if (!n.id) { fill(grid, h('p', { class: 'soft small', text: 'When it has products, you can also use one of their photos.' })); return; }
    rpc('cat_products', { p_kind: S.kind, p_mode: 'in', p_node: n.id, p_sub: true, p_q: '', p_sort: 'sold', p_from: 0, p_limit: 60 }).then(r => {
      const imgs = r.rows.filter(p => p.image).slice(0, 18);
      fill(grid, ...(imgs.length ? imgs.map(p => btn([h('img', { src: p.image, alt: '', class: 'no-zoom', loading: 'lazy' }), h('small', { text: p.name })], () => use(() => photoBlob(p.image)), 'c-pimg', { title: p.name })) : [h('p', { class: 'soft small', text: 'None of its products has a photo yet.' })]));
    }).catch(e => fill(grid, h('p', { class: 'error', text: e.message })));
  }
  async function photoBlob(url) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (r.ok) return await r.blob(); } catch { /* the site blocks us: ask our server */ }
    return api('/functions/v1/photo', { method: 'POST', body: JSON.stringify({ url }), slow: true, blob: true });
  }
  async function square(blob) {
    let bmp; try { bmp = await createImageBitmap(blob); } catch { throw new Error('This is not a photo the page can read. Try another one.'); }
    if (bmp.width < 40 || bmp.height < 40) throw new Error('This photo is too small.');
    const S_ = 256, c = document.createElement('canvas'); c.width = c.height = S_; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, S_, S_); g.imageSmoothingQuality = 'high';
    const k = Math.min((S_ - 12) / bmp.width, (S_ - 12) / bmp.height), w = bmp.width * k, hh = bmp.height * k; g.drawImage(bmp, (S_ - w) / 2, (S_ - hh) / 2, w, hh);
    return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not make the photo.')), 'image/jpeg', .9));
  }
  async function history() {
    const list = h('ul', { class: 'h-list c-log' }, h('li', { class: 'soft', text: 'Loading...' })), more = h('li', { class: 'soft small', hidden: true, text: 'Loading more...' }); let rows = [], busy = false;
    const draw = r => fill(list, ...(r.length ? r.map(l => h('li', { class: 'c-logrow' + (l.undone ? ' c-undone' : '') }, h('span', {}, h('strong', { text: l.what }), h('small', { text: who(l.by) + ' \u00b7 ' + X.dt(l.at) + (l.undone ? ' \u00b7 undone by ' + who(l.undone_by) : '') })),
      l.can && !l.undone ? btn('Undo', async () => { dlg.close(); await undo(l.id); }, 'c-mini') : null)) : [h('li', { class: 'soft', text: 'Nothing changed yet.' })]));
    // Endless list here too: the next 40 load when the end comes into view.
    const near = () => { if (more.hidden || !more.isConnected) return false; return more.getBoundingClientRect().top < dlg.getBoundingClientRect().bottom + 300; };
    const get = async () => { if (busy || !dlg.open || (rows.length && more.hidden)) return; busy = true;
      try { const r = await rpc('cat_log_list', { p_kind: S.kind, p_from: rows.length }); const have = new Set(rows.map(x => x.id)); rows = [...rows, ...r.filter(x => !have.has(x.id))]; draw(rows); more.hidden = r.length < 40; list.append(more); }
      catch (e) { fill(list, h('li', { class: 'error', text: e.message })); more.hidden = true; } finally { busy = false; }
      if (near()) get(); };
    const onScroll = () => { if (near()) get(); };
    dlg.addEventListener('scroll', onScroll, { passive: true }); dlg.addEventListener('close', () => dlg.removeEventListener('scroll', onScroll), { once: true });
    open(dlg, 'History: ' + KIND[S.kind].name, h('p', { class: 'soft', text: 'Every change, newest first. Undo works when nothing in it was changed again after.' }), list); get();
  }
  function forOdoo() {
    const c = changes(), sec = (title, items, line) => items.length ? h('div', { class: 'c-chg' }, h('h3', { text: title + ' (' + items.length + ')' }), h('ul', {}, ...items.slice(0, 40).map(i => h('li', { text: line(i) })), items.length > 40 ? h('li', { class: 'soft', text: 'and ' + (items.length - 40) + ' more' }) : null)) : null;
    open(dlg, 'Waiting for Odoo: ' + KIND[S.kind].name,
      h('p', { text: 'Nothing here is in Odoo yet. When the plan is ready, Claude uploads these changes, with Yash\u2019s OK, and reads them back.' }),
      c.count ? null : h('p', { class: 'notice', text: 'Our plan is the same as Odoo now. Nothing to upload.' }),
      sec('New categories', c.new, n => n.path), sec('Renamed', c.renamed, n => n.o.name + ' \u2192 ' + n.name), sec('Moved', c.moved, n => n.name + ' \u2192 now in ' + (I().by.get(n.parent)?.path || 'the first level')),
      sec('New colour or photo', c.look, n => n.path), sec('New order', c.order, g => 'Inside ' + (g.path || g.name)), sec('To delete in Odoo', c.gone, g => g.name),
      c.products ? h('div', { class: 'c-chg' }, h('h3', { text: 'Products in another category' }), h('p', { text: num(c.products) + ' products will change ' + KIND[S.kind].one + '.' })) : null);
  }
  function checkup() {
    const hl = S.health[S.kind], x = I();
    if (!hl) { toast('Still checking, try again in a moment.'); rpc('cat_health', { p_kind: S.kind }).then(r => { S.health[S.kind] = r; badges(); }).catch(() => {}); return; }
    const ignored = JSON.parse(localStorage.getItem('sunsik-cats-same') || '[]');
    const nm = id => x.by.get(id), go = id => () => { dlg.close(); select(id); };
    const sec = (title, why, items) => items.length ? h('div', { class: 'c-chg' }, h('h3', { text: title + ' (' + items.length + ')' }), h('p', { class: 'soft small', text: why }), h('ul', { class: 'c-issues' }, ...items)) : null;
    const same = hl.same.filter(([a, b]) => nm(a) && nm(b) && !ignored.includes(a + '-' + b)).map(([a, b]) => { const [big, small] = nm(a).total >= nm(b).total ? [nm(a), nm(b)] : [nm(b), nm(a)];
      return h('li', {}, h('span', {}, h('b', { text: small.path }), ' (' + num(small.total) + ') and ', h('b', { text: big.path }), ' (' + num(big.total) + ')'),
        btn('Merge into ' + big.name, async () => { dlg.close(); const err = null; try { await rpc('cat_remove', { p_kind: S.kind, p_id: small.id, p_ver: small.ver, p_into: big.id, p_products_to: null }); S.sel[S.kind] = big.id; await done('Merged ' + small.name + ' into ' + big.name); } catch (e) { fail(e); } }, 'c-mini primary'),
        btn('Not the same', () => { ignored.push(a + '-' + b); localStorage.setItem('sunsik-cats-same', JSON.stringify(ignored)); checkup(); }, 'c-mini')); });
    const empty = hl.empty.filter(nm).map(id => h('li', {}, h('span', { text: nm(id).path }), btn('Open', go(id), 'c-mini'), btn('Delete', () => { dlg.close(); deleteDlg(nm(id)); }, 'c-mini')));
    const title = s => s.toLowerCase().replace(/(^|[\s(\-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    const names = hl.names.filter(nm).map(id => { const n = nm(id), better = /\d{6,}/.test(n.name) ? n.name.replace(/\d{6,}/g, '').trim() : title(n.name);
      return h('li', {}, h('span', {}, h('b', { text: n.name }), better && better !== n.name ? [' \u2192 ', better] : null),
        better && better !== n.name && /[a-z]/i.test(better) ? btn('Use \u201c' + better + '\u201d', async () => { dlg.close(); await call('cat_save', { p_kind: S.kind, p_id: n.id, p_ver: n.ver, p: { name: better } }, 'Renamed to ' + better); }, 'c-mini primary') : null, btn('Rename', () => { dlg.close(); sessionStorage.setItem('sunsik-cedit', '1'); select(n.id); }, 'c-mini')); });
    const tiny = hl.tiny.filter(nm).map(id => h('li', {}, h('span', { text: nm(id).path + ' (' + num(nm(id).total) + ')' }), btn('Open', go(id), 'c-mini'), btn('Merge\u2026', () => { dlg.close(); mergeDlg(nm(id)); }, 'c-mini')));
    const big = hl.big.filter(nm).map(id => h('li', {}, h('span', { text: nm(id).path + ' (' + num(nm(id).n) + ')' }), btn('Open', go(id), 'c-mini')));
    const all = same.length + empty.length + names.length + (hl.none ? 1 : 0);
    open(dlg, 'Check-up: ' + KIND[S.kind].name,
      h('p', { class: 'soft', text: all ? 'Things that make the categories hard to use, worst first. Each one says what to do. Run it again after a new Odoo backup: workers make new categories in Odoo.' : 'Nothing to tidy. Well done.' }),
      hl.none ? h('div', { class: 'c-chg' }, h('h3', { text: 'Not sorted yet (' + num(hl.none) + ')' }), h('p', { class: 'soft small', text: S.kind === 'pos' ? 'Products with no till button: cashiers can only find them by search.' : 'Odoo keeps these in \u201cAll\u201d.' }), btn('Sort them', () => { dlg.close(); select('none'); }, 'c-mini primary')) : null,
      sec('Look like the same thing', 'Two names for one thing split the products. Merge the small one into the big one, or press Not the same.', same),
      sec('Empty', 'No products in them or in their sub-categories. Delete them, unless you are filling them now.', empty),
      sec('Names to fix', 'All small letters, ALL CAPITALS, or a barcode in the name.', names),
      sec('Very small', 'Only 1 or 2 products. Maybe merge them into a bigger one.', tiny),
      sec('Very big', 'More than 150 products and no sub-categories: think about splitting them.', big),
      S.kind === 'pos' && hl.top > 30 ? h('div', { class: 'c-chg' }, h('h3', { text: hl.top + ' first buttons' }), h('p', { class: 'soft small', text: 'The till shows all of them before anything is tapped. About 12 to 20 bigger groups, with sub-categories inside, are quicker to use.' })) : null,
      hl.odoo_new.length ? sec('Made in Odoo, not in our plan', 'A worker made these in Odoo after our copy. Make the same one here, or merge its products into one of ours.', hl.odoo_new.map(o => h('li', { text: o.name }))) : null);
  }
  function help(first) {
    if (first) localStorage.setItem('sunsik-cats-help-' + me(), '1');   // shown by itself only once
    open(dlg, 'Categories in 3 lines',
      h('ul', { class: 'c-help' },
        h('li', {}, h('b', { text: 'Till buttons' }), ' = what cashiers tap. ', h('b', { text: 'Product categories' }), ' = for stock and reports.'),
        h('li', {}, 'Click a category to see what is in it. ', h('b', { text: 'Change this category' }), ' edits it, ', h('b', { text: 'New' }), ' makes one, ', h('b', { text: 'Edit all categories' }), ' changes many at once.'),
        h('li', {}, 'This is only our plan: Odoo changes when Yash says OK. ', h('b', { text: 'History' }), ' can undo anything.')),
      h('div', { class: 'bar' }, btn('Got it', () => dlg.close(), 'primary')));
  }

  // Someone else changed something: refresh, keep what is open.
  // Live: every 4 seconds a tiny check; when the other person changed something, only the changed parts are redrawn.
  // Waits while a dialog is open, while dragging or while our own change is being saved, so nobody is disturbed.
  async function live() {
    if (S.polling || root.hidden || document.hidden || document.querySelector('dialog[open]') || S.busy || drag) return;
    S.polling = true;
    try { const v = await rpc('cat_version'); if (!v || v.id === S.last || S.busy || drag) return; const other = v.by && v.by !== me(); S.last = v.id;
      await load(); if (S.busy || drag) return; refreshSoft(null); if (other && v.kind === S.kind && $('toast').hidden) toast(who(v.by) + ': ' + v.what); }
    catch { /* try again in a moment */ } finally { S.polling = false; }
  }
  setInterval(live, 4000);
  for (const d of [dlg, pickDlg]) d.addEventListener('close', () => setTimeout(live, 300));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) live(); });

  // The product card: its till button and product category in our plan, with Change.
  async function card(id, box) {
    fill(box, );
    let c; try { c = await rpc('cat_of', { p_id: id }); } catch { return; }
    if (!c.active) return;
    const line = kind => { const v = c[kind];
      return h('div', { class: 'i-catrow' }, h('span', { class: 'soft', text: KIND[kind].one.replace(/^./, s => s.toUpperCase()) }), h('b', { text: v?.path || 'Not sorted' }),
        btn('Change', async () => { const was = S.kind; S.kind = kind; try { if (!S.data[kind]) await load(kind); const to = await pick({ title: 'Put it in', allowNone: true }); if (to === undefined) return;
          await rpc('cat_assign_set', { p_kind: kind, p_ids: [id], p_node: to }); card(id, box); toast('Changed. Undo is in Categories \u203a History.'); } catch (e) { fail(e); } finally { S.kind = was; }
          try { await load(kind); if (!root.hidden) render(true); } catch { /* shown next time */ } }, 'c-mini')); };
    box.append(h('p', { class: 'i-cathead', text: 'Categories (our plan, not in Odoo yet)' }), line('pos'), line('product'));
  }
  // From Home: open a kind, and optionally a list (none = Not sorted yet).
  function go(kind, sel) { S.kind = kind; sessionStorage.setItem('sunsik-ck', kind); S.view = 'plan'; S.sel[kind] = sel; }
  // Chrome Back/Forward: open the category that was open then
  function where() { return { kind: S.kind, sel: S.sel[S.kind] ?? null }; }
  function back(kind, sel) { if (S.kind !== kind) { S.kind = kind; sessionStorage.setItem('sunsik-ck', kind); } S.view = 'plan'; S.sel[kind] = sel; if (D()) { render(); scrollTo({ top: 0 }); } else show(); }
  return { show, card, go, where, back };
}
