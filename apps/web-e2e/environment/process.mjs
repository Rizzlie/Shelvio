import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';

/** Starts a child process with its outcome attached at once, so a failed spawn is never unhandled. */
export function start(command, args, options = {}) {
  const child = spawn(command, args, { windowsHide: true, stdio: 'inherit', ...options });
  child.failure = undefined;
  child.on('error', (error) => {
    child.failure = error;
  });
  child.completion = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code, signal) => resolve({ code, signal }));
  });
  child.completion.catch(() => undefined);
  return child;
}

/** Runs a command to completion and returns its trimmed stdout (when piped). */
export async function run(command, args, options = {}) {
  const child = start(command, args, { timeout: 60_000, ...options });
  let output = '';
  child.stdout?.on('data', (chunk) => {
    output += chunk;
  });
  const { code } = await child.completion;
  if (code !== 0) throw new Error(`${command} ${args[0] ?? ''} failed (exit ${code})`);
  return output.trim();
}

const exited = (child) => !child || child.exitCode !== null || child.signalCode || child.failure;

/** Stops a child this runner started, with its whole process tree. */
export async function stop(child) {
  if (exited(child)) return;
  if (process.platform === 'win32') {
    // Only this runner's own process tree; never search for or kill whatever holds a port.
    await run('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
    const stopped = await Promise.race([
      child.completion.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 5000).unref()),
    ]);
    if (!stopped) child.kill('SIGKILL');
  }
  await child.completion;
}

export async function listen(server, port = 0) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

export async function close(server) {
  if (!server?.listening) return;
  server.closeAllConnections?.();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls until `check` returns a value; fails early when the owned `child` has exited. */
export async function poll(what, check, { child, timeout = 60_000 } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (child && exited(child)) throw new Error(`${what}: the process exited before it was ready`);
    try {
      const result = await check();
      if (result !== undefined) return result;
    } catch {
      // Not ready yet.
    }
    await pause(250);
  }
  throw new Error(`${what}: timed out`);
}

/** Waits for a URL to answer 2xx. */
export function waitForUrl(what, url, options) {
  return poll(
    what,
    async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      return response.ok ? true : undefined;
    },
    options,
  );
}

/** Waits for a process to report `{ runId, url }` in its run-private ready file. */
export function waitForReadyFile(what, path, runId, options) {
  return poll(
    what,
    async () => {
      const ready = JSON.parse(await readFile(path, 'utf8'));
      if (ready.runId !== runId) throw new Error(`${what}: run id mismatch`);
      return ready.url;
    },
    options,
  );
}
