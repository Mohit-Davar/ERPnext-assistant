/**
 * User wording → ERPNext terminology. A match adds the ERPNext term as an extra
 * search query (fused with the original), fixing vocabulary-mismatch misses such as
 * "auto email on submit" → Notification. Expand toward doc terms only, to avoid drift.
 */
const SYNONYMS: [RegExp, string][] = [
  [/\b(auto(matic(ally)?)?[- ]?(e-?mail|mail|alert|message)|e-?mail (alert|on submit|when))/i, 'Notification'],
  [/\b(recurring|repeat(ing)? (invoice|order)|subscription billing|every month)\b/i, 'Auto Repeat'],
  [/\b(approv(al|e|er)|sign[- ]?off|review before submit)\b/i, 'Workflow'],
  [/\b(discount|scheme|offer|buy \d+ get|price rule|special price)\b/i, 'Pricing Rule'],
  [/\b(hide|show|read[- ]?only|mandatory|required|rename|change label)\b.*\bfield\b|\bfield\b.*\b(hide|hidden|read[- ]?only|mandatory|required)\b/i, 'Customize Form'],
  [/\b(add|new|extra) (a )?(field|column)\b/i, 'Custom Field'],
  [/\b(restrict (a |the )?(user|access)|only see|see only|only (their|own))\b/i, 'User Permissions'],
  [/\b(field|section)[- ]level (access|permission)|some users\b/i, 'Perm Levels'],
  [/\b(stop|prevent|block|lock)\b.*\b(edit|change|modify)/i, 'Docstatus Allow on Submit'],
  [/\b(validat\w*|before sav\w*|on sav\w*|python (code|script)|backend script)\b/i, 'Server Script'],
  [/\b(javascript|js|form script|on (field )?change|button on form)\b/i, 'Client Script'],
  [/\b(invoice|print) (layout|template|design)|pdf (layout|template)|custom print\b/i, 'Print Format'],
  [/\b(letterhead|logo on (print|pdf)|header on (print|pdf))\b/i, 'Letter Head'],
  [/\b(theme|colou?rs?|branding|look and feel)\b/i, 'Website Theme'],
  [/\b(dashboard|home ?page|shortcut|sidebar|module page)\b/i, 'Workspace'],
  [/\b(assign (automatically|to)|round robin|auto[- ]?assign)\b/i, 'Assignment Rule'],
  [/\b(receive|record|enter|log) (a )?payment\b|\bpaid\b/i, 'Payment Entry'],
  [/\b(match|knock off|allocate) payments?\b|\bunreconciled\b/i, 'Payment Reconciliation'],
  [/\b(stock count|physical (count|stock)|adjust stock|opening stock)\b/i, 'Stock Reconciliation'],
  [/\b(move|transfer|issue) (stock|items?|material)\b/i, 'Stock Entry'],
  [/\b(recipe|bom|raw materials? for)\b/i, 'Bill Of Materials'],
  [/\b(size|colou?r|variant)s?\b.*\bitems?\b|\bitems?\b.*\b(size|colou?r)s?\b/i, 'Item Variants'],
  [/\b(expiry|lot|serial)\b/i, 'Serial and Batch'],
  [/\b(numbering|invoice number|document number|prefix)\b/i, 'Naming Series'],
  [/\b(import|upload|bulk (create|update)|excel|csv)\b/i, 'Data Import'],
  [/\b(price (not )?(showing|visible)|see (the )?price|hide price)\b/i, 'E Commerce Settings Website Item'],
  [/\b(overdue|outstanding) (limit|amount) (block|stop)|credit (limit|control)\b/i, 'Credit Limit'],
  [/\b(foreign currency|multi[- ]?currency|exchange rate)\b/i, 'Multi Currency Setup'],
  [/\b(negative stock|stock value negative|wrong valuation)\b/i, 'valuation rate negative'],
];

export function expandQueries(queries: string[]): string[] {
  const out = [...queries];
  const seen = new Set(queries.map((q) => q.toLowerCase()));
  for (const q of queries) {
    for (const [re, term] of SYNONYMS) {
      if (!re.test(q) || q.toLowerCase().includes(term.toLowerCase())) continue;
      if (!seen.has(term.toLowerCase())) {
        seen.add(term.toLowerCase());
        out.push(term);
      }
    }
  }
  return out.slice(0, 6);
}
