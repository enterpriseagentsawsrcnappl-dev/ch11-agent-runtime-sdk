// Shapes returned by the ch11 API (app/main.py and app/agent.py). Type-only module.

export interface ErrorEnvelope {
  code: string;
  message: string;
}

export interface Health {
  status: string;
  model?: string;
  store?: string;
}

export interface ToolInfo {
  name: string;
  version: string;
  risk: string;
  description: string;
  required_permissions: string[];
  timeout_ms: number;
  enabled: boolean;
}

export interface AgentSpec {
  name: string;
  description: string;
  tools: string[];
  max_steps: number;
  token_budget: number;
  time_budget_s: number;
}

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  paths: Record<string, Record<string, OpenApiOperation>>;
  tags?: { name: string; description?: string }[];
}

export interface OpenApiSchemaRef {
  $ref?: string;
  type?: string;
  items?: OpenApiSchemaRef;
}

export interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  description?: string;
  operationId?: string;
  parameters?: { name: string; in: string; required?: boolean; description?: string }[];
  requestBody?: { content?: Record<string, { schema?: OpenApiSchemaRef }> };
  responses?: Record<string, { description?: string; content?: Record<string, { schema?: OpenApiSchemaRef }> }>;
}
