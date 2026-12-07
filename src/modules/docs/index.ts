import { answeringGuide } from '@/modules/docs/resources/answering-guide.ts';
import { docPage } from '@/modules/docs/resources/doc-page.ts';
import getPage from '@/modules/docs/tools/get-page.ts';
import getSection from '@/modules/docs/tools/get-section.ts';
import grep from '@/modules/docs/tools/grep.ts';
import list from '@/modules/docs/tools/list.ts';
import search from '@/modules/docs/tools/search.ts';
import type { Module } from '@/server/module.ts';

const INSTRUCTIONS = `Search official ERPNext and Frappe documentation before answering related questions.

Use focused queries for research and multiple queries for complex topics. Retrieve full pages, sections, exact matches, or navigation entries when needed.

Base documentation-related answers on retrieved sources. Do not invent features, settings, fields, or procedures. Clearly identify information not covered by the documentation.

Cite relevant documentation URLs. Read erpnext://guide/answering for implementation guidance and screenshot-based questions.`;

export const docsModule: Module = {
  name: 'docs',
  enabled: (config) => Boolean(config.databaseUrl),
  instructions: INSTRUCTIONS,
  tools: [search, getSection, getPage, grep, list],
  resources: [answeringGuide, docPage],
};
