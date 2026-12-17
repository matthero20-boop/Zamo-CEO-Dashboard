// Small RFC 4180 CSV parser: quoted fields, escaped quotes, commas and newlines inside quotes.
export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const clean = rows.filter(r => r.some(v => v.trim() !== ''));
  if (!clean.length) return { columns: [], rows: [] };
  const [columns, ...body] = clean;
  return { columns, rows: body.map(r => Object.fromEntries(columns.map((c, j) => [c, r[j] ?? '']))) };
}

// Turn a Shopify GraphQL response into flat rows: finds the first `nodes` list and
// flattens nested objects to dotted keys (lists of nodes become "a; b; c").
export function flattenGraphQL(json) {
  const findNodes = o => {
    if (!o || typeof o !== 'object') return null;
    if (Array.isArray(o.nodes)) return o.nodes;
    for (const v of Object.values(o)) { const n = findNodes(v); if (n) return n; }
    return null;
  };
  const nodes = findNodes(json.data ?? json) ?? [];
  const flat = (o, pre = '', out = {}) => {
    for (const [k, v] of Object.entries(o ?? {})) {
      const key = pre ? `${pre}.${k}` : k;
      if (v && typeof v === 'object' && Array.isArray(v.nodes)) {
        out[key] = v.nodes.map(n => Object.values(flat(n)).filter(x => x !== '' && x != null).join(' ')).join('; ');
      } else if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, key, out);
      else out[key] = v ?? '';
    }
    return out;
  };
  const rows = nodes.map(n => flat(n));
  const columns = [...new Set(rows.flatMap(r => Object.keys(r)))];
  return { columns, rows };
}
