import { getCloudflareContext } from "@opennextjs/cloudflare";

// Secrets and bindings belong to the current Worker request, not the build.
// Local Next.js / standalone scripts may not have a Cloudflare context.
export function runtimeEnv(name: string): string | undefined {
  try {
    const bindings = getCloudflareContext().env as unknown as Record<string, unknown>;
    const value = bindings[name];
    if (typeof value === "string" && value.length > 0) return value;
  } catch {
    // Local Node.js and static builds fall back to their own environment.
  }
  return process.env[name] || undefined;
}
