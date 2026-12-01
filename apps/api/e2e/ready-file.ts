import { writeFile } from 'node:fs/promises';

/**
 * Tells the e2e runner where this process listens. Each process binds a kernel-assigned port and
 * reports it in a file private to the run, so no unrelated server can pass for it.
 */
export async function writeReadyFile(
  env: Record<string, string | undefined>,
  ready: { runId: string; url: string },
): Promise<void> {
  const path = env['SHELVIO_E2E_READY_FILE'];
  if (!path) throw new Error('SHELVIO_E2E_READY_FILE is required');
  await writeFile(path, JSON.stringify(ready));
}
