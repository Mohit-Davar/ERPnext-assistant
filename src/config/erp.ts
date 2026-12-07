import { z } from 'zod';

import { bool } from '@/config/env.ts';

export const erpSchema = z.object({
  ERP_URL: z.string().default(''),
  /** Browser-reachable ERPNext URL (OAuth login/token). Defaults to ERP_URL. */
  ERP_PUBLIC_URL: z.string().default(''),
  /** URL MCP clients use to reach this server (OAuth resource id). Default http://localhost:PORT. */
  MCP_PUBLIC_URL: z.string().default(''),
  READ_ONLY: bool,
  ALLOW_DESTRUCTIVE: bool,
  ALLOW_SERVER_SCRIPTS: bool,
  ALLOWED_METHODS: z.string().default(''),
  ERP_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
});

export interface ErpConfig {
  erpUrl: string;
  erpPublicUrl: string;
  mcpPublicUrl: string;
  readOnly: boolean;
  /** erp_delete_doc / erp_cancel_doc allowed. */
  allowDestructive: boolean;
  allowServerScripts: boolean;
  /** erp_call_method allow-list. */
  allowedMethods: string[];
  erpTimeoutMs: number;
}

export function mapErp(e: z.infer<typeof erpSchema>): ErpConfig {
  return {
    erpUrl: e.ERP_URL.replace(/\/+$/, ''),
    erpPublicUrl: (e.ERP_PUBLIC_URL || e.ERP_URL).replace(/\/+$/, ''),
    mcpPublicUrl: e.MCP_PUBLIC_URL.replace(/\/+$/, ''),
    readOnly: e.READ_ONLY ?? false,
    allowDestructive: e.ALLOW_DESTRUCTIVE ?? false,
    allowServerScripts: e.ALLOW_SERVER_SCRIPTS ?? false,
    allowedMethods: e.ALLOWED_METHODS.split(',')
      .map((m) => m.trim())
      .filter(Boolean),
    erpTimeoutMs: e.ERP_TIMEOUT_MS,
  };
}
