// Runs the GraphQL query of every "live Shopify" dataset in public/data/datasets.json
// and saves each result to public/data/live/<dataset id>.json.
//
// Needs a Shopify custom app with read_orders, read_products, read_inventory
// (and read_reports for sessions) Admin API scopes:
//   SHOPIFY_STORE=zamo-9592.myshopify.com SHOPIFY_ADMIN_TOKEN=shpat_... npm run fetch:shopify
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const store = process.env.SHOPIFY_STORE;
const token = process.env.SHOPIFY_ADMIN_TOKEN;
const version = process.env.SHOPIFY_API_VERSION || '2025-10';
if (!store || !token) {
  console.error('Set SHOPIFY_STORE and SHOPIFY_ADMIN_TOKEN (see .env.example).');
  process.exit(1);
}

const sets = JSON.parse(await readFile(new URL('../public/data/datasets.json', import.meta.url)));
const outDir = new URL('../public/data/live/', import.meta.url);
await mkdir(outDir, { recursive: true });

let failed = 0;
for (const { id, data } of sets) {
  const s = data.source || {};
  if (s.kind !== 'call' || s.connector !== 'Shopify' || !s.args?.query) continue;
  const res = await fetch(`https://${store}/admin/api/${version}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query: s.args.query }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    failed++;
    console.error(`✗ ${id}: ${res.status} ${JSON.stringify(body.errors || body).slice(0, 300)}`);
    continue;
  }
  await writeFile(new URL(`${id}.json`, outDir), JSON.stringify(body, null, 2));
  console.log(`✓ ${id}`);
}
process.exit(failed ? 1 : 0);
