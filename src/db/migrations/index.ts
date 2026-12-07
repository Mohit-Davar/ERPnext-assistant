import { m001 } from '@/db/migrations/001_docs.ts';
import { m002 } from '@/db/migrations/002_nav.ts';
import { m003 } from '@/db/migrations/003_changelog.ts';
import { m004 } from '@/db/migrations/004_decisions.ts';
import type { Migration } from '@/db/migrations/types.ts';

/** Ordered list. New migration = new file + one line here. */
export const MIGRATIONS: Migration[] = [m001, m002, m003, m004];
