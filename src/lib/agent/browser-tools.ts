import type { ToolDefinition } from "./tools";

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const httpRequestTool: ToolDefinition = {
  name: "http_request",
  description: "Make an HTTP request to a URL and return status, headers and body (text).",
  parameters: {
    type: "object",
    properties: {
      url: { type: "string" },
      method: { type: "string", enum: ["GET", "POST", "PUT", "DELETE"] },
      headers: { type: "object" },
      body: { type: "string" },
    },
    required: ["url"],
    additionalProperties: false,
  },
  permission: "network",
  run: async (input: unknown) => {
    const i = input as { url: string; method?: string; headers?: Record<string, string>; body?: string };
    const res = await fetch(i.url, {
      method: i.method ?? "GET",
      headers: i.headers,
      body: i.body,
    });
    const text = await res.text();
    return { status: res.status, ok: res.ok, body: text.slice(0, 20000) };
  },
};

export const webResearchTool: ToolDefinition = {
  name: "web_research",
  description: "Fetch a web page and return its readable text content.",
  parameters: {
    type: "object",
    properties: { url: { type: "string" } },
    required: ["url"],
    additionalProperties: false,
  },
  permission: "network",
  run: async (input: unknown) => {
    const i = input as { url: string };
    const res = await fetch(i.url);
    const html = await res.text();
    return {
      status: res.status,
      ok: res.ok,
      title: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim(),
      text: stripHtml(html).slice(0, 20000),
    };
  },
};

export const extractLinksTool: ToolDefinition = {
  name: "extract_links",
  description: "Extract all links from a web page.",
  parameters: {
    type: "object",
    properties: { url: { type: "string" } },
    required: ["url"],
    additionalProperties: false,
  },
  permission: "network",
  run: async (input: unknown) => {
    const i = input as { url: string };
    const res = await fetch(i.url);
    const html = await res.text();
    const links: { text: string; href: string }[] = [];
    const re = /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null = re.exec(html);
    while (m && links.length < 200) {
      links.push({ href: m[1] ?? "", text: stripHtml(m[2] ?? "").slice(0, 120) });
      m = re.exec(html);
    }
    return { count: links.length, links };
  },
};

// In-memory file store for the independent runtime (Worker-safe; no FS access).
const files = new Map<string, string>();

export const readFileTool: ToolDefinition = {
  name: "read_file",
  description: "Read a file from the in-memory workspace by path.",
  parameters: {
    type: "object",
    properties: { path: { type: "string" } },
    required: ["path"],
    additionalProperties: false,
  },
  permission: "read",
  run: async (input: unknown) => {
    const i = input as { path: string };
    if (!files.has(i.path)) return { error: "not_found", path: i.path };
    return { path: i.path, content: files.get(i.path) };
  },
};

export const writeFileTool: ToolDefinition = {
  name: "write_file",
  description: "Write a file to the in-memory workspace by path.",
  parameters: {
    type: "object",
    properties: { path: { type: "string" }, content: { type: "string" } },
    required: ["path", "content"],
    additionalProperties: false,
  },
  permission: "write",
  run: async (input: unknown) => {
    const i = input as { path: string; content: string };
    files.set(i.path, i.content);
    return { path: i.path, bytes: i.content.length };
  },
};

export const listFilesTool: ToolDefinition = {
  name: "list_files",
  description: "List files in the in-memory workspace.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  permission: "read",
  run: async () => ({ files: [...files.keys()] }),
};

export function browserToolset(): ToolDefinition[] {
  return [httpRequestTool, webResearchTool, extractLinksTool, readFileTool, writeFileTool, listFilesTool];
}
