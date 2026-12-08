// Independent agent tool registry and permission system. Tools are pure
// functions registered by name; the runtime invokes them with validated input
// and enforces a permission level per tool.
export type Permission = "read" | "write" | "execute" | "network" | "admin";

export interface ToolContext {
  readonly agentId: string;
  readonly conversationId: string;
  readonly userId: string;
  readonly signal?: AbortSignal;
}

export interface ToolDefinition<I = unknown, O = unknown> {
  readonly name: string;
  readonly description: string;
  readonly parameters: Record<string, unknown>;
  readonly permission: Permission;
  readonly run: (input: I, ctx: ToolContext) => Promise<O>;
}

export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>();

  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) throw new Error(`duplicate tool: ${tool.name}`);
    this.tools.set(tool.name, tool);
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  list(): ToolDefinition[] {
    return [...this.tools.values()];
  }

  toSpecs(
    allowed: readonly Permission[] = ["read", "write", "execute", "network", "admin"],
  ): { name: string; description: string; parameters: Record<string, unknown> }[] {
    return this.list()
      .filter((t) => allowed.includes(t.permission))
      .map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));
  }
}

export function hasPermission(granted: readonly Permission[], required: Permission): boolean {
  const order: Permission[] = ["read", "write", "execute", "network", "admin"];
  const grantedLevel = Math.max(...granted.map((p) => order.indexOf(p)), -1);
  return grantedLevel >= order.indexOf(required);
}
