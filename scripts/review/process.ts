import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export function buildServeCommand(
  platform: NodeJS.Platform,
  port: number,
): { command: string; args: string[] } {
  if (platform === "win32") {
    return {
      command: "cmd.exe",
      args: ["/d", "/s", "/c", `netlify serve --offline --port ${port}`],
    };
  }
  return { command: "netlify", args: ["serve", "--offline", "--port", String(port)] };
}

export function buildPnpmInstallCommand(platform: NodeJS.Platform): {
  command: string;
  args: string[];
} {
  if (platform === "win32") {
    return {
      command: "cmd.exe",
      args: ["/d", "/s", "/c", "pnpm install --frozen-lockfile --node-linker=hoisted"],
    };
  }
  return { command: "pnpm", args: ["install", "--frozen-lockfile", "--node-linker=hoisted"] };
}

export function buildKillCommand(
  platform: NodeJS.Platform,
  pid: number,
): { command: string; args: string[] } {
  if (platform === "win32") {
    return { command: "taskkill", args: ["/PID", String(pid), "/T", "/F"] };
  }
  return { command: "kill", args: ["-TERM", String(pid)] };
}

export function buildOpenCommand(
  platform: NodeJS.Platform,
  url: string,
): { command: string; args: string[] } {
  if (platform === "win32") {
    return { command: "rundll32", args: ["url.dll,FileProtocolHandler", url] };
  }
  if (platform === "darwin") return { command: "open", args: [url] };
  return { command: "xdg-open", args: [url] };
}

export function hashFile(file: string): string | null {
  try {
    if (!existsSync(file)) return null;
    return createHash("sha256").update(readFileSync(file)).digest("hex");
  } catch {
    return null;
  }
}

export function readNodeLinker(modulesYaml: string | null): string | null {
  if (!modulesYaml) return null;
  const match = /^\s*"?nodeLinker"?\s*:\s*"?([A-Za-z-]+)"?\s*,?\s*$/m.exec(modulesYaml);
  return match?.[1] ?? null;
}

export function shouldInstallDependencies(input: {
  hasNodeModules: boolean;
  currentHash: string | null;
  recordedHash: string | null;
  nodeLinker: string | null;
}): boolean {
  if (!input.hasNodeModules) return true;
  // Netlify's local Function packaging copies pnpm's virtual-store symlinks and
  // Windows cannot resolve them, so the review worktree must be hoisted.
  if (input.nodeLinker !== "hoisted") return true;
  if (!input.currentHash) return true;
  return input.currentHash !== input.recordedHash;
}

function walkFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const fullPath = path.join(directory, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else if (/\.(js|css|html|json|webmanifest|map|txt)$/.test(entry)) {
      files.push(fullPath);
    }
  }
  return files;
}

export function scanBuildForSecrets(
  distDir: string,
  forbidden: Array<{ label: string; value: string }>,
): string[] {
  const files = walkFiles(distDir);
  const found: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const item of forbidden) {
      if (source.includes(item.value) && !found.includes(item.label)) {
        found.push(item.label);
      }
    }
  }
  return found;
}
