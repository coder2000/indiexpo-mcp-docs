// MCP Server entry point for codebase documentation
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "fs";
import path from "path";

// Helper to recursively index files in the codebase
function indexCodebase(root: string): Array<{ name: string; path: string; content: string }> {
  const files: Array<{ name: string; path: string; content: string }> = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir)) {
      const fullPath = path.join(dir, entry);
      if (fs.statSync(fullPath).isDirectory()) {
        walk(fullPath);
      } else if (entry.endsWith(".ts") || entry.endsWith(".js") || entry.endsWith(".md")) {
        files.push({
          name: entry,
          path: fullPath,
          content: fs.readFileSync(fullPath, "utf8"),
        });
      }
    }
  }
  walk(root);
  return files;
}

const codebaseRoot = path.resolve(__dirname, "../");
const indexedFiles = indexCodebase(codebaseRoot);

const server = new McpServer({
  name: "indiexpo-mcp-docs",
  version: "1.0.0",
  capabilities: {
    resources: {},
    tools: {},
  },
});

// Expose a tool to search for files by name or content
server.tool(
  "search_files",
  "Search codebase files by name or content",
  {
    query: z.string().describe("Search term (filename or content)")
  },
  async ({ query }) => {
    const results = indexedFiles.filter(
      f => f.name.includes(query) || f.content.includes(query)
    ).map(f => ({ name: f.name, path: f.path }));
    return { content: [ { type: "text", text: JSON.stringify(results, null, 2) } ] };
  }
);

// Expose a resource to list all indexed files
server.resource(
  "file_list",
  "List of all indexed files in the codebase",
  async () => ({
    contents: indexedFiles.map(f => ({
      text: `${f.name} (${f.path})`,
      uri: f.path
    }))
  })
);

// Expose a tool to retrieve file content
server.tool(
  "get_file_content",
  "Get the content of a file by path",
  {
    path: z.string().describe("Absolute path to the file")
  },
  async ({ path: filePath }) => {
    const file = indexedFiles.find(f => f.path === filePath);
    if (!file) return { content: [ { type: "text", text: "File not found." } ] };
    return { content: [ { type: "text", text: file.content } ] };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP documentation server running on stdio");
}

main().catch(e => {
  console.error("Fatal error in main():", e);
  process.exit(1);
});
