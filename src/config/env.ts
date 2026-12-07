import { z } from 'zod';

export const bool = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v === '' ? undefined : /^(1|true|yes|on)$/i.test(v)));
