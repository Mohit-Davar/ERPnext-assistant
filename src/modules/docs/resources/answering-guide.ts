import type { Register } from '@/server/module.ts';

const ANSWERING_GUIDE = `# ERPNext Documentation Guide

Use official documentation as the source of truth.

## Research
- Identify relevant DocTypes, features, settings, and workflows.
- Search using exact terminology where possible.
- Retrieve additional content when results are incomplete.
- If the top results look off-topic, rephrase with the exact DocType or feature name (e.g. "Server Script", not "script") and search again; pass 2-3 phrasings in one search.
- For screenshots, identify visible labels, fields, and errors before researching.

## Responses
- Explain the recommended approach clearly.
- Provide practical, ordered steps for implementation questions.
- Use exact ERPNext terminology and UI paths.
- Include relevant field properties and configuration details when needed.
- Distinguish documented facts from unverified suggestions.
- Include relevant documentation URLs.

## Accuracy
- Never invent DocTypes, fields, settings, or capabilities.
- Avoid assumptions about undocumented behaviour.
- Keep responses focused on the user's objective.`;

export const answeringGuide: Register = (server) => {
  server.registerResource(
    'answering-guide',
    'erpnext://guide/answering',
    {
      title: 'Answering guide',
      description: 'Guidance for researching and answering ERPNext questions.',
      mimeType: 'text/markdown',
    },
    (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: ANSWERING_GUIDE }] }),
  );
};
