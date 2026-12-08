import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

const SECTIONS = [
  "Overview",
  "AI Assistant",
  "Agents",
  "Agent Marketplace",
  "App Builder",
  "Code Workspace",
  "Browser Automation",
  "Computer Use",
  "Research",
  "Persistent Memory",
  "Projects",
  "Task Manager",
  "Image Studio",
  "Video Studio",
  "Integrations",
  "AI Model Library",
  "API Configuration",
  "Usage Analytics",
  "Settings",
  "Diagnostics",
] as const;

function Dashboard() {
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("Overview");
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-2 overflow-x-auto border-b p-2">
        {SECTIONS.map((s) => (
          <button
            type="button"
            key={s}
            onClick={() => setSection(s)}
            className={`whitespace-nowrap rounded px-3 py-1 text-sm ${section === s ? "bg-primary text-primary-foreground" : "bg-muted"}`}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto p-4">
        {section === "Overview" && <Overview />}
        {section === "AI Assistant" && <AiAssistant />}
        {section === "Agents" && <Agents />}
        {section === "Agent Marketplace" && <AgentMarketplace />}
        {section === "App Builder" && <AppBuilder />}
        {section === "Code Workspace" && <CodeWorkspace />}
        {section === "Browser Automation" && <BrowserAutomation />}
        {section === "Computer Use" && <ComputerUse />}
        {section === "Research" && <Research />}
        {section === "Persistent Memory" && <PersistentMemory />}
        {section === "Projects" && <Projects />}
        {section === "Task Manager" && <TaskManager />}
        {section === "Image Studio" && <ImageStudio />}
        {section === "Video Studio" && <VideoStudio />}
        {section === "Integrations" && <Integrations />}
        {section === "AI Model Library" && <ModelLibrary />}
        {section === "API Configuration" && <ApiConfig />}
        {section === "Usage Analytics" && <UsageAnalytics />}
        {section === "Settings" && <Settings />}
        {section === "Diagnostics" && <Diagnostics />}
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </div>
  );
}

function Overview() {
  return (
    <Panel title="Overview">
      <p className="text-sm">OpenMuse independent runtime. All sections below connect to real APIs where configured.</p>
    </Panel>
  );
}

function AiAssistant() {
  const [input, setInput] = useState("");
  const [out, setOut] = useState("");
  const m = useMutation({
    mutationFn: async (msg: string) => {
      const r = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: msg }] }),
      });
      return r.json();
    },
    onSuccess: (d: { content?: string; error?: string }) => setOut(d.content ?? d.error ?? ""),
  });
  return (
    <Panel title="AI Assistant">
      <textarea className="w-full rounded border p-2" value={input} onChange={(e) => setInput(e.target.value)} />
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={() => m.mutate(input)}
      >
        Send
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </Panel>
  );
}

function Agents() {
  const [input, setInput] = useState("");
  const [out, setOut] = useState("");
  const [agent, setAgent] = useState("coordinator");
  const m = useMutation({
    mutationFn: async (msg: string) => {
      const r = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ agent, message: msg }),
      });
      return r.json();
    },
    onSuccess: (d: { finalText?: string; error?: string }) => setOut(d.finalText ?? d.error ?? ""),
  });
  const m2 = useMutation({
    mutationFn: async (msg: string) => {
      const r = await fetch("/api/agent/orchestrate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task: msg }),
      });
      return r.json();
    },
    onSuccess: (d: { synthesis?: string; error?: string }) => setOut(d.synthesis ?? d.error ?? ""),
  });
  return (
    <Panel title="Agents">
      <select className="rounded border p-1" value={agent} onChange={(e) => setAgent(e.target.value)}>
        {["coordinator", "research", "coding", "browser-research", "writing", "data-analysis", "automation"].map(
          (a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ),
        )}
      </select>
      <textarea className="w-full rounded border p-2" value={input} onChange={(e) => setInput(e.target.value)} />
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded bg-primary px-3 py-1 text-primary-foreground"
          onClick={() => m.mutate(input)}
        >
          Run agent
        </button>
        <button type="button" className="rounded bg-secondary px-3 py-1" onClick={() => m2.mutate(input)}>
          Orchestrate
        </button>
      </div>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </Panel>
  );
}

function AgentMarketplace() {
  return (
    <Panel title="Agent Marketplace">
      <p className="text-sm">
        Specialist agents available: research, coding, browser-research, writing, data-analysis, automation. Configure
        via environment and prompts.
      </p>
    </Panel>
  );
}

function AppBuilder() {
  return (
    <Panel title="App Builder">
      <p className="text-sm">
        Project scaffolding and build validation are available through the Code Workspace and provider settings.
        Destructive operations require approval.
      </p>
    </Panel>
  );
}

function CodeWorkspace() {
  const [path, setPath] = useState("README.md");
  const [content, setContent] = useState("");
  const [out, setOut] = useState("");
  return (
    <Panel title="Code Workspace">
      <div className="flex gap-2">
        <input className="rounded border p-1" value={path} onChange={(e) => setPath(e.target.value)} />
        <button
          type="button"
          className="rounded bg-secondary px-3 py-1"
          onClick={async () => {
            const r = await fetch("/api/agent/run", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ agent: "coding", message: `Read file ${path} and summarize.` }),
            });
            const d = await r.json();
            setOut(d.finalText ?? d.error ?? "");
          }}
        >
          Ask coding agent
        </button>
      </div>
      <textarea
        className="w-full rounded border p-2 font-mono text-xs"
        rows={10}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="File content (in-memory workspace via agent tools)"
      />
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </Panel>
  );
}

function BrowserAutomation() {
  const [url, setUrl] = useState("");
  const [out, setOut] = useState("");
  return (
    <Panel title="Browser Automation">
      <input
        className="w-full rounded border p-1"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://example.com"
      />
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/agent/run", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              agent: "browser-research",
              message: `Research ${url}: extract title, main text and links.`,
            }),
          });
          const d = await r.json();
          setOut(d.finalText ?? d.error ?? "");
        }}
      >
        Run browser research
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </Panel>
  );
}

function ComputerUse() {
  return (
    <Panel title="Computer Use">
      <p className="text-sm">
        Computer-use requires an external sandbox runtime. The independent runtime provides HTTP/file tools only; shell
        execution is not available in Workers. Use the OpenComputer runtime for full computer access.
      </p>
    </Panel>
  );
}

function Research() {
  const [q, setQ] = useState("");
  const [out, setOut] = useState("");
  return (
    <Panel title="Research">
      <input
        className="w-full rounded border p-1"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Research topic"
      />
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/agent/run", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ agent: "research", message: q }),
          });
          const d = await r.json();
          setOut(d.finalText ?? d.error ?? "");
        }}
      >
        Research
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </Panel>
  );
}

function PersistentMemory() {
  return (
    <Panel title="Persistent Memory">
      <p className="text-sm">
        Memory is persisted via D1 when configured (OPENMUSE_DB binding); otherwise in-memory for this session. Use
        /api/conversations to store messages.
      </p>
    </Panel>
  );
}

function Projects() {
  return (
    <Panel title="Projects">
      <p className="text-sm">
        Projects and tasks are stored in D1 (tasks table) when configured. Use /api/tasks to manage.
      </p>
    </Panel>
  );
}

function TaskManager() {
  const [data, setData] = useState<unknown>(null);
  return (
    <Panel title="Task Manager">
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/tasks");
          setData(await r.json());
        }}
      >
        Load tasks
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{JSON.stringify(data, null, 2)}</pre>
    </Panel>
  );
}

function ImageStudio() {
  return (
    <Panel title="Image Studio">
      <p className="text-sm">
        Image generation requires an external provider (e.g. Experiential Labs/OpenAI Images). Configure API keys
        server-side; no free generation is claimed. Not yet wired.
      </p>
    </Panel>
  );
}

function VideoStudio() {
  return (
    <Panel title="Video Studio">
      <p className="text-sm">
        Video generation requires an external provider. Configure API keys server-side. Not yet wired.
      </p>
    </Panel>
  );
}

function Integrations() {
  return (
    <Panel title="Integrations">
      <p className="text-sm">
        External integrations (GitHub, Notion, etc.) are managed via Freebuff integrations. No fake integrations are
        registered here.
      </p>
    </Panel>
  );
}

function ModelLibrary() {
  const [data, setData] = useState<unknown>(null);
  return (
    <Panel title="AI Model Library">
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/ai/providers");
          setData(await r.json());
        }}
      >
        Load providers/models
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{JSON.stringify(data, null, 2)}</pre>
    </Panel>
  );
}

function ApiConfig() {
  const [data, setData] = useState<unknown>(null);
  return (
    <Panel title="API Configuration">
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/ai/health");
          setData(await r.json());
        }}
      >
        Test provider connections
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{JSON.stringify(data, null, 2)}</pre>
    </Panel>
  );
}

function UsageAnalytics() {
  return (
    <Panel title="Usage Analytics">
      <p className="text-sm">
        Usage records are persisted to D1 (usage_records) when a database is configured. Aggregate reporting UI pending.
      </p>
    </Panel>
  );
}

function Settings() {
  return (
    <Panel title="Settings">
      <p className="text-sm">
        Runtime mode, primary provider and fallbacks are configured via environment variables (see
        docs/configuration.md). Secrets remain server-side.
      </p>
    </Panel>
  );
}

function Diagnostics() {
  const [data, setData] = useState<unknown>(null);
  return (
    <Panel title="Diagnostics">
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/health");
          setData(await r.json());
        }}
      >
        Health check
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{JSON.stringify(data, null, 2)}</pre>
    </Panel>
  );
}
