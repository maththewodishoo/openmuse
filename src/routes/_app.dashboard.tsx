import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

const SECTIONS = ["Overview", "AI Assistant", "Agents", "Memory", "Providers", "Diagnostics"] as const;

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
            className={`rounded px-3 py-1 text-sm ${section === s ? "bg-primary text-primary-foreground" : "bg-muted"}`}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto p-4">
        {section === "Overview" && <Overview />}
        {section === "AI Assistant" && <AiAssistant />}
        {section === "Agents" && <Agents />}
        {section === "Memory" && <Memory />}
        {section === "Providers" && <Providers />}
        {section === "Diagnostics" && <Diagnostics />}
      </div>
    </div>
  );
}

function Overview() {
  return (
    <p className="text-sm">OpenMuse independent runtime dashboard. Use the tabs to exercise real functionality.</p>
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
    <div className="space-y-2">
      <textarea className="w-full rounded border p-2" value={input} onChange={(e) => setInput(e.target.value)} />
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={() => m.mutate(input)}
      >
        Send
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </div>
  );
}

function Agents() {
  const [input, setInput] = useState("");
  const [out, setOut] = useState("");
  const m = useMutation({
    mutationFn: async (msg: string) => {
      const r = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ agent: "coordinator", message: msg }),
      });
      return r.json();
    },
    onSuccess: (d: { finalText?: string; error?: string }) => setOut(d.finalText ?? d.error ?? ""),
  });
  return (
    <div className="space-y-2">
      <textarea className="w-full rounded border p-2" value={input} onChange={(e) => setInput(e.target.value)} />
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={() => m.mutate(input)}
      >
        Run agent
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{out}</pre>
    </div>
  );
}

function Memory() {
  return <p className="text-sm">Memory is persisted via D1 when configured; otherwise in-memory for this session.</p>;
}

function Providers() {
  const [data, setData] = useState<unknown>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/ai/providers");
          setData(await r.json());
        }}
      >
        Load providers
      </button>
      <button
        type="button"
        className="rounded bg-secondary px-3 py-1"
        onClick={async () => {
          const r = await fetch("/api/ai/health");
          setData(await r.json());
        }}
      >
        Health check
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{JSON.stringify(data, null, 2)}</pre>
    </div>
  );
}

function Diagnostics() {
  const [data, setData] = useState<unknown>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="rounded bg-primary px-3 py-1 text-primary-foreground"
        onClick={async () => {
          const r = await fetch("/api/health");
          setData(await r.json());
        }}
      >
        Health
      </button>
      <pre className="whitespace-pre-wrap rounded border p-2 text-sm">{JSON.stringify(data, null, 2)}</pre>
    </div>
  );
}
