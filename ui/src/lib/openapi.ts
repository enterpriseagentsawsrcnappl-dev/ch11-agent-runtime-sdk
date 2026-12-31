import type { OpenApiDocument, OpenApiOperation } from '../api/types';

export const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export interface FlatOperation {
  method: string;
  path: string;
  tag: string;
  op: OpenApiOperation;
}

/** Flattens paths x methods into a list, tagged with the first tag (or "Other"). */
export function flattenOperations(doc: OpenApiDocument): FlatOperation[] {
  const out: FlatOperation[] = [];
  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = methods[method];
      if (!op) continue;
      out.push({ method: method.toUpperCase(), path, tag: op.tags?.[0] ?? 'Other', op });
    }
  }
  return out;
}

/** Name of the component schema used as the request body, e.g. "RunIn". Null when there is no body. */
export function requestModelName(op: OpenApiOperation): string | null {
  const content = op.requestBody?.content;
  if (!content) return null;
  const schema = content['application/json']?.schema ?? Object.values(content)[0]?.schema;
  if (!schema) return null;
  if (schema.$ref) return schema.$ref.split('/').pop() ?? null;
  return schema.type ?? 'object';
}

/** Names of the component schemas returned by the 2xx responses, e.g. ["RunOut"]. */
export function responseModelNames(op: OpenApiOperation): string[] {
  const names: string[] = [];
  for (const [code, response] of Object.entries(op.responses ?? {})) {
    if (!code.startsWith('2')) continue;
    const schema = response.content?.['application/json']?.schema;
    // A list response such as list[EventOut] is {type: "array", items: {$ref}}.
    const target = schema?.type === 'array' ? schema.items : schema;
    const name = target?.$ref?.split('/').pop();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** Status codes the operation documents, in order. */
export function statusCodes(op: OpenApiOperation): string[] {
  return Object.keys(op.responses ?? {});
}

/** Case-insensitive search across method, path, summary, description and tag. */
export function filterOperations(items: FlatOperation[], query: string): FlatOperation[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) =>
    `${i.method} ${i.path} ${i.op.summary ?? ''} ${i.op.description ?? ''} ${i.tag}`.toLowerCase().includes(q),
  );
}
