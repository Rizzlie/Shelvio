/**
 * Ownership rules for what one e2e run creates. Cleanup removes a container only after Docker
 * confirms both its run-scoped name and its run label, so a run never touches the local
 * development stack, another run's containers, or anything else on the machine.
 */

/**
 * A random 12-byte run id in lowercase hex, as `randomBytes(12).toString('hex')` makes it. The
 * e2e API's guard (`apps/api/e2e/e2e-environment.ts`) checks the same format and database name.
 */
const RUN_ID = /^[a-f0-9]{24}$/;

export const RUN_LABEL = 'shelvio.e2e.run';
export const ROLE_LABEL = 'shelvio.e2e.role';

export function assertRunId(runId) {
  if (!RUN_ID.test(runId ?? '')) throw new Error('Invalid e2e run id');
  return runId;
}

/** The run's own database, the only one the e2e API agrees to start against. */
export function databaseName(runId) {
  return `shelvio_e2e_${assertRunId(runId)}`;
}

/** @param {'postgres' | 'minio'} role */
export function containerName(runId, role) {
  return `shelvio-e2e-${role}-${assertRunId(runId)}`;
}

/** Throws unless `docker inspect` output describes this run's container for `role`. */
export function assertOwnedContainer(details, runId, role) {
  const labels = details?.Config?.Labels ?? {};
  if (
    details?.Name !== `/${containerName(runId, role)}` ||
    labels[RUN_LABEL] !== runId ||
    labels[ROLE_LABEL] !== role
  ) {
    throw new Error(`Refusing to remove a ${role} container not owned by e2e run ${runId}`);
  }
}
