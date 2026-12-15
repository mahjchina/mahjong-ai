import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import meta from './package.json' with { type: 'json' };
import { tools, invoke } from './tools.mjs';

const server = new McpServer({ name: meta.name, version: meta.version });
for (const [name, { schema, description }] of Object.entries(tools)) {
  server.registerTool(name, {
    description,
    inputSchema: schema,
    annotations: {
      readOnlyHint: true, destructiveHint: false, idempotentHint: true,
      openWorldHint: name === 'calculate_score' || name === 'explain_hand'
    }
  }, async args => {
    try {
      const data = await invoke(name, args);
      return { isError: Boolean(data.error), content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data };
    } catch {
      return { isError: true, content: [{ type: 'text', text: 'Calculator unavailable. Check the asset cache or network. Do not estimate a score.' }] };
    }
  });
}
await server.connect(new StdioServerTransport());
