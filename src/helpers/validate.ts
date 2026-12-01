import type { z } from 'zod';

/** Parses data against a zod schema and throws a readable assertion error on contract drift. */
export function assertContract<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Contract violation:\n${issues}\nPayload: ${JSON.stringify(data)}`);
  }
  return result.data;
}
