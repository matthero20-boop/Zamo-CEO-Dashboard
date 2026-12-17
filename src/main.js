import './style.css';
import { parseCSV, flattenGraphQL } from './csv.js';

// Which dataset goes on which tab (same tabs as the original ZAMO HQ dashboard).
const TABS = [
  { id: 'today', label: 'Today', sets: ['moves', 'insights'] },
  { id: 'shopify', label: 'Shopify', sets: ['orders', 'weekly_sales', 'top_products', 'sessions_daily', 'inventory'] },
  { id: 'khazenly', label: 'Khazenly', sets: ['khazenly', 'khz_requests', 'khz_log', 'payouts', 'stock'] },
  { id: 'ads', label: 'Meta Ads', sets: ['ads'] },
  { id: 'instagram', label: 'Instagram', sets: ['social', 'reels'] },
  { id: 'content', label: 'Content', sets: ['content_rules', 'content_plan', 'content_shots', 'content_choices', 'content_credits', 'story_links'] },
  { id: 'sources', label: 'Order sources', sets: ['order_sources', 'traffic'] },
  { id: 'ops', label: 'Ops · Karim', sets: ['ops_kpis', 'ops_calls', 'ops_audit', 'ops_notes', 'ops_checks'] },
];

const LOCAL_NOTES = 'zamo-hq:call-notes';
const RESULTS = ['Reached: will receive', 'Reached: wants to cancel', 'No answer', 'Number busy / unreachable', 'Other'];
const REASONS = ['Not home', 'Wanted to open the parcel first', "Courier didn't call first", 'Wrong address or phone', 'Changed her mind', 'Courier problem', 'Not known yet', 'Other'];

const state = { datasets: {}, notes: [], checks: [], cache: {} };
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) n.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : String(k));
  return n;
};
const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };
const cairo = iso => iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

async function boot() {
  const [sets, meta, notes, checks] = await Promise.all([
    json('/data/datasets.json'), json('/data/meta.json'), json('/data/call_notes.json'), json('/data/checks.json'),
  ]);
  for (const s of sets) state.datasets[s.id] = s.data;
  state.notes = notes.map(n => n.data);
  state.checks = checks.map(c => c.data);
  document.getElementById('title').textContent = meta.title || 'ZAMO HQ';
  document.title = meta.title || 'ZAMO HQ';
  const nav = document.getElementById('tabs');
  for (const t of TABS) nav.append(el('a', { href: `#${t.id}`, 'data-tab': t.id }, t.label));
  addEventListener('hashchange', render);
  render();
}

function render() {
  const id = location.hash.slice(1) || 'today';
  const tab = TABS.find(t => t.id === id) || TABS[0];
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab.id));
  const view = document.getElementById('view');
  view.replaceChildren();
  if (tab.id === 'ops') view.append(callLogPanel());
  for (const sid of tab.sets) if (state.datasets[sid]) view.append(panel(sid, state.datasets[sid]));
}

function stale(def) {
  const at = def.updated?.at || def.edit?.at;
  if (!at || !def.staleAfterHours) return null;
  return (Date.now() - new Date(at)) / 36e5 > def.staleAfterHours;
}

function panel(id, def) {
  const s = def.source || {};
  const isStale = stale(def);
  const body = el('div', { class: 'body' }, el('p', { class: 'muted' }, 'Loading…'));
  const card = el('section', { class: 'card' },
    el('div', { class: 'head' },
      el('h2', {}, def.title || id),
      el('span', { class: 'meta' },
        (def.updated?.at || def.edit?.at) ? `Updated ${cairo(def.updated?.at || def.edit?.at)}${def.updated?.by ? ` by ${def.updated.by}` : ''}` : '',
        isStale ? el('span', { class: 'pill red' }, 'Stale') : null)),
    def.description ? el('p', { class: 'desc' }, def.description) : null,
    def.schedule ? el('p', { class: 'muted small' }, def.schedule) : null,
    body);
  loadData(id, def).then(d => body.replaceChildren(d ? table(d) : missing(id, s)))
    .catch(e => body.replaceChildren(el('p', { class: 'muted' }, String(e.message || e))));
  return card;
}

async function loadData(id, def) {
  if (state.cache[id]) return state.cache[id];
  const s = def.source || {};
  let d = null;
  if (s.kind === 'file' && s.name) {
    const r = await fetch(`/data/csv/${s.name}`);
    if (r.ok && !(r.headers.get('content-type') || '').includes('text/html')) d = parseCSV(await r.text());
  } else if (s.kind === 'call') {
    const r = await fetch(`/data/live/${id}.json`);
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) d = flattenGraphQL(await r.json());
  } else if (s.kind === 'store') {
    if (s.path === 'data/ops/call_notes') d = notesTable(allNotes());
    if (s.path === 'data/ops/checks') d = { columns: ['date', 'block', 'done', 'note', 'saved'], rows: state.checks.map(c => ({ ...c, done: c.done ? 'Yes' : 'No', saved: cairo(c.at) })) };
  }
  if (d && d.rows.length) state.cache[id] = d;
  return d && d.rows.length ? d : null;
}

function missing(id, s) {
  if (s.kind === 'file') return el('p', { class: 'hint' }, 'No data yet. Put ', el('code', {}, s.name), ' in ', el('code', {}, 'public/data/csv/'), '.');
  if (s.kind === 'call') return el('div', { class: 'hint' },
    el('p', {}, 'Live Shopify data. Run ', el('code', {}, 'npm run fetch:shopify'), ' to save it to ', el('code', {}, `public/data/live/${id}.json`), '.'),
    s.args?.query ? el('details', {}, el('summary', {}, 'GraphQL query'), el('pre', {}, s.args.query)) : null);
  return el('p', { class: 'hint' }, 'Nothing saved here yet.');
}

function table({ columns, rows }) {
  let sortKey = null, dir = 1, q = '';
  const wrap = el('div');
  const search = el('input', { type: 'search', placeholder: `Filter ${rows.length} rows…`, oninput: e => { q = e.target.value.toLowerCase(); draw(); } });
  const holder = el('div', { class: 'tablewrap' });
  const draw = () => {
    let list = q ? rows.filter(r => columns.some(c => String(r[c]).toLowerCase().includes(q))) : rows.slice();
    if (sortKey) list.sort((a, b) => {
      const x = a[sortKey], y = b[sortKey], nx = parseFloat(String(x).replace(/,/g, '')), ny = parseFloat(String(y).replace(/,/g, ''));
      return (isNaN(nx) || isNaN(ny) ? String(x).localeCompare(String(y)) : nx - ny) * dir;
    });
    holder.replaceChildren(el('table', {},
      el('thead', {}, el('tr', {}, columns.map(c => el('th', { onclick: () => { dir = sortKey === c ? -dir : 1; sortKey = c; draw(); } }, c, sortKey === c ? (dir > 0 ? ' ↑' : ' ↓') : '')))),
      el('tbody', {}, list.slice(0, 500).map(r => el('tr', {}, columns.map(c => el('td', {}, r[c])))))));
  };
  draw();
  wrap.append(rows.length > 8 ? search : '', holder);
  return wrap;
}

// ---- Ops · Karim: call log -------------------------------------------------
const localNotes = () => { try { return JSON.parse(localStorage.getItem(LOCAL_NOTES) || '[]'); } catch { return []; } };
const allNotes = () => [...state.notes, ...localNotes()].sort((a, b) => (a.at || '').localeCompare(b.at || ''));
const notesTable = notes => ({
  columns: ['logged', 'order', 'result', 'reason', 'new_day', 'note'],
  rows: notes.slice().reverse().map(n => ({ ...n, logged: cairo(n.at) })),
});

function callLogPanel() {
  const notes = allNotes();
  const byOrder = new Map();
  for (const n of notes) {
    const o = byOrder.get(n.order) || { order: n.order, calls: 0, last: null };
    o.calls++; o.last = n; byOrder.set(n.order, o);
  }
  const latest = [...byOrder.values()].sort((a, b) => (b.last.at || '').localeCompare(a.last.at || ''));
  const reasons = {};
  const since = Date.now() - 14 * 864e5;
  for (const n of notes) if (new Date(n.at) >= since) (reasons[n.reason || '—'] ||= new Set()).add(n.order);

  const form = el('form', { class: 'form', onsubmit: e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const order = String(f.get('order') || '').trim();
    if (!order) return;
    const now = new Date();
    const note = {
      at: now.toISOString(),
      date: now.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }),
      order: order.startsWith('#') ? order : `#${order}`,
      result: f.get('result'), reason: f.get('reason'), new_day: f.get('new_day') || '', note: String(f.get('note') || '').replace(/\s*\n\s*/g, ' / '),
    };
    localStorage.setItem(LOCAL_NOTES, JSON.stringify([...localNotes(), note]));
    state.cache = {};
    render();
  } },
    el('input', { name: 'order', placeholder: 'Order, e.g. #1184', required: '' }),
    el('select', { name: 'result' }, RESULTS.map(r => el('option', {}, r))),
    el('select', { name: 'reason' }, REASONS.map(r => el('option', {}, r))),
    el('input', { name: 'new_day', type: 'date', title: 'New delivery day' }),
    el('input', { name: 'note', placeholder: 'What she said, what you asked Sara for', class: 'grow' }),
    el('button', { type: 'submit' }, 'Save'));

  const exportBtn = el('button', { class: 'ghost', onclick: () => {
    const blob = new Blob([JSON.stringify(allNotes(), null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'call_notes.json' }); a.click();
  } }, 'Download all notes (JSON)');

  return el('section', { class: 'card' },
    el('div', { class: 'head' }, el('h2', {}, "Karim's calls"), el('span', { class: 'meta' }, `${notes.length} notes · ${byOrder.size} orders`)),
    el('p', { class: 'desc' }, 'Log a call below. New notes are kept in this browser; download them to commit into public/data/call_notes.json. No phone numbers or addresses here.'),
    form, el('div', { class: 'row' }, exportBtn),
    el('h3', {}, 'Latest note per order'),
    table({ columns: ['order', 'calls', 'logged', 'result', 'reason', 'new_day', 'note'],
      rows: latest.map(o => ({ order: o.order, calls: o.calls, logged: cairo(o.last.at), result: o.last.result, reason: o.last.reason, new_day: o.last.new_day, note: o.last.note })) }),
    el('h3', {}, "Why orders weren't delivered (last 14 days)"),
    table({ columns: ['reason', 'orders', 'list'],
      rows: Object.entries(reasons).sort((a, b) => b[1].size - a[1].size).map(([r, s]) => ({ reason: r, orders: s.size, list: [...s].join(', ') })) }));
}

boot().catch(e => { document.getElementById('view').textContent = `Could not load data: ${e.message}`; });
