import { consultModule } from '@/modules/consult/index.ts';
import { crudModule } from '@/modules/crud/index.ts';
import { customizeModule } from '@/modules/customize/index.ts';
import { docsModule } from '@/modules/docs/index.ts';
import { safetyModule } from '@/modules/safety/index.ts';
import type { Module } from '@/server/module.ts';

/** New module = one line here. */
export const MODULES: Module[] = [
  docsModule,
  crudModule,
  customizeModule,
  safetyModule,
  consultModule,
];
