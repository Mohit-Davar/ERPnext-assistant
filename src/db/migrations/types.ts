import type { Config } from '@/config/index.ts';

export interface Migration {
  id: number;
  name: string;
  sql: (config: Config) => string;
}
