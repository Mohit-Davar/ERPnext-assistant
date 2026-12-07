import { requirementReview } from '@/modules/consult/prompts/reviews.ts';
import { consultingGuide } from '@/modules/consult/resources/consulting-guide.ts';
import { getDecisions, noteDecision } from '@/modules/consult/tools/decisions.ts';
import siteOverview from '@/modules/consult/tools/site-overview.ts';
import type { Module } from '@/server/module.ts';

export const consultModule: Module = {
  name: 'consult',
  enabled: (config) => Boolean(config.erpUrl && config.databaseUrl),
  instructions: `Act as a senior ERPNext consultant, not an order-taker: follow erpnext://guide/consulting. Session start: erp_get_decisions, then erp_site_overview. Flag real risks briefly, discuss open choices a few questions at a time, plan and wait for a yes. After a design is agreed: erp_note_decision.`,
  tools: [siteOverview, getDecisions, noteDecision],
  resources: [consultingGuide],
  prompts: [requirementReview],
};
