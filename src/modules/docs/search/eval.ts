import type { Config } from '@/config/index.ts';
import type { Pool } from '@/db/pool.ts';
import { search, tuning } from '@/modules/docs/search/index.ts';

/** Real-user wording → page ids that answer it (any one counts as a hit). */
export const CASES: { q: string; want: string[] }[] = [
  { q: 'how to add a custom field to sales invoice', want: ['erpnext__custom-field', 'erpnext__customize-form'] },
  { q: 'set up approval workflow for purchase order', want: ['erpnext__workflow', 'erpnext__workflows', 'erpnext__workflow-state', 'erpnext__workflow-actions'] },
  { q: 'stop users from editing submitted documents', want: ['framework__doctypes__docstatus', 'framework__doctypes__allow-on-submit'] },
  { q: 'customer cannot see item price on website', want: ['erpnext__e_commerce_settings', 'erpnext__website_item'] },
  { q: 'customize print format with letterhead', want: ['erpnext__letter-head', 'framework__user__en__printing__letter-head', 'erpnext__print-format', 'erpnext__print-format-builder', 'framework__user__en__printing__print-format-editor'] },
  { q: 'add server script to validate a doctype', want: ['framework__user__en__desk__scripting__server-script'] },
  { q: 'how do I record payment against an invoice', want: ['erpnext__payment-entry', 'erpnext__payment-reconciliation'] },
  { q: 'change the color theme or branding of erpnext', want: ['erpnext__website-theme'] },
  { q: 'how to make a field mandatory only for some users', want: ['erpnext__perm-levels', 'erpnext__customize-form'] },
  { q: 'customer credit limit block sales order', want: ['erpnext__credit-limit'] },
  { q: 'how to set up multi currency pricing', want: ['erpnext__multi-currency-setup'] },
  { q: 'item variant with size and color', want: ['erpnext__item-variants'] },
  { q: 'batch and serial number tracking', want: ['erpnext__serial-and-batch', 'erpnext__serial-and-batch-bundle'] },
  { q: 'auto email invoice to customer on submit', want: ['erpnext__notifications', 'framework__notifications'] },
  { q: 'why is stock value negative', want: ['erpnext__why-is-my-valuation-rate-or-stock-value-negative-or-abnormally-high'] },
  { q: 'difference between sales order and sales invoice', want: ['erpnext__sales-order', 'erpnext__sales-invoice'] },
  { q: 'send recurring invoice every month', want: ['erpnext__auto-repeat', 'erpnext__auto-repeat-recurring-orders-and-invoices'] },
  { q: 'give 10% discount on item for a customer group', want: ['erpnext__pricing-rule'] },
  { q: 'restrict a user to see only their own territory', want: ['erpnext__user-permissions', 'erpnext__user-permission-based-on-hierarchy'] },
  { q: 'run javascript when a field changes on the form', want: ['erpnext__client-scripts', 'framework__user__en__desk__scripting__client-script'] },
  { q: 'how to import items from excel', want: ['erpnext__data-import'] },
  { q: 'count physical stock and adjust quantities', want: ['erpnext__stock-reconciliation'] },
  { q: 'change invoice numbering prefix', want: ['erpnext__naming-series'] },
  { q: 'auto assign leads to sales people', want: ['erpnext__assignment-rule'] },
  { q: 'make a recipe for a manufactured item', want: ['erpnext__bill-of-materials'] },
  { q: 'transfer stock between warehouses', want: ['erpnext__stock-entry', 'erpnext__stock-entry-purpose', 'erpnext__material-request'] },
  { q: 'build a home page with shortcuts and charts for sales team', want: ['framework__user__en__desk__navigation__workspace'] },
  { q: 'email account invalid credentials error', want: ['framework__help__email-account-shows-invalid-credentials-or-an-smtpimap-authentication-error', 'erpnext__email-account'] },
  { q: 'payment entry says already fully paid', want: ['erpnext__payment-entry-outstanding-and-currency-problems'] },
  { q: 'set a budget for a cost center', want: ['erpnext__budget', 'erpnext__cost-center-and-budgeting'] },
];

export interface EvalResult {
  hit1: number;
  hit5: number;
  mrr: number;
  misses: { q: string; got: string[] }[];
}

export async function runEval(pool: Pool, config: Config): Promise<EvalResult> {
  let hit1 = 0;
  let hit5 = 0;
  let rr = 0;
  const misses: EvalResult['misses'] = [];
  for (const c of CASES) {
    // Cohere trial keys allow 10 rerank calls/min.
    if (tuning.rerank && config.cohereApiKey) await new Promise((r) => setTimeout(r, 6500));
    const res = await search(pool, config, { queries: [c.q], limit: 8 });
    const pages = [...new Set(res.map((r) => r.sectionId.split('#')[0]!))];
    const rank = pages.findIndex((p) => c.want.includes(p)) + 1;
    if (rank === 1) hit1++;
    if (rank >= 1 && rank <= 5) hit5++;
    if (rank >= 1) rr += 1 / rank;
    if (rank === 0 || rank > 5) misses.push({ q: c.q, got: pages.slice(0, 5) });
  }
  const n = CASES.length;
  return { hit1: hit1 / n, hit5: hit5 / n, mrr: rr / n, misses };
}
