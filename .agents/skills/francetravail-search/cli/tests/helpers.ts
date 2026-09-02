import { join } from "path";

const CLI_PATH = join(import.meta.dir, "../src/cli.ts");

export interface CLIResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Run the CLI in a child process.
 *
 * `env` overrides the inherited environment — pass it to drive the
 * credential-handling paths deterministically. A value of `undefined` for a key
 * removes that variable, which is how the MISSING_CREDENTIALS tests simulate an
 * unconfigured machine even when the developer running the suite has real
 * credentials exported.
 */
export async function runCLI(
  args: string[],
  env?: Record<string, string | undefined>,
): Promise<CLIResult> {
  const merged: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...process.env, ...(env ?? {}) })) {
    if (typeof v === "string") merged[k] = v;
  }

  const proc = Bun.spawn(["bun", "run", CLI_PATH, ...args], {
    stdout: "pipe",
    stderr: "pipe",
    env: merged,
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode };
}

/** Environment with both credential variables removed. */
export const NO_CREDENTIALS: Record<string, string | undefined> = {
  FRANCETRAVAIL_CLIENT_ID: undefined,
  FRANCETRAVAIL_CLIENT_SECRET: undefined,
};

export function parseJSON<T = unknown>(result: CLIResult): T {
  if (result.exitCode !== 0) {
    throw new Error(
      `CLI exited with code ${result.exitCode}. stderr: ${result.stderr}`
    );
  }
  try {
    return JSON.parse(result.stdout) as T;
  } catch {
    throw new Error(
      `Failed to parse JSON. stdout: ${result.stdout}\nstderr: ${result.stderr}`
    );
  }
}
