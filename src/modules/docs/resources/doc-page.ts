import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';

import { getPage } from '@/modules/docs/search/docs.ts';
import { requireDb } from '@/server/context.ts';
import type { Register } from '@/server/module.ts';

export const docPage: Register = (server, ctx) => {
  server.registerResource(
    'doc-page',
    new ResourceTemplate('erpnext://page/{id}', { list: undefined }),
    {
      title: 'Documentation page',
      description: 'Documentation content for a specific page.',
      mimeType: 'text/markdown',
    },
    async (uri, { id }) => {
      const p = await getPage(requireDb(ctx), decodeURIComponent(String(id)));
      if (!p) throw new Error(`Page not found: ${id}`);
      const body = p.sections.map((s) => `## ${s.heading}\n\n${s.content}`).join('\n\n');
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/markdown',
            text: `# ${p.title}\nurl: ${p.url}\n\n${body}`,
          },
        ],
      };
    },
  );
};
