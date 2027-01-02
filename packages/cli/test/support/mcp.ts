import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Io } from '../../src/cli.mjs';
import { createTgMcpServer } from '../../src/commands/mcp-server.mjs';

/** Connect a new client to this server, in memory. */
export async function connectClient(server: McpServer): Promise<Client> {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

/** A client of the tg MCP server for the project in `root`. The server runs there with an empty environment, unless `io` says otherwise. */
export function mcpClient(root: string, io: Partial<Io> = {}, options?: Parameters<typeof createTgMcpServer>[2]): Promise<Client> {
  return connectClient(createTgMcpServer(root, { cwd: root, out: () => undefined, err: () => undefined, env: {}, interactive: false, ...io }, options));
}
