/** Drop undefined keys so payloads only carry what the user set. */
export const clean = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Optional boolean → Frappe Check (0/1). */
export const check = (v?: boolean) => (v === undefined ? undefined : v ? 1 : 0);

/** Random block id like the workspace editor makes (10 chars). */
export const blockId = (seed: string, i: number) =>
  `${seed.replace(/[^A-Za-z0-9]/g, '').slice(0, 6)}${i.toString(36).padStart(4, '0')}`;
