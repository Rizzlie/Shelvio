import { startFakeOidcProvider } from '@shelvio/api/testing/fake-oidc';
import { E2E_ACCOUNT_NAMES, e2eAccounts } from './accounts';
import { assertE2eRun } from './e2e-environment';
import { writeReadyFile } from './ready-file';

/**
 * The fake Google of one e2e run, as its own process: the browser signs in on its account picker
 * and the e2e API exchanges codes with it. Runs until the e2e runner stops it.
 */
async function main(): Promise<void> {
  const runId = assertE2eRun(process.env);
  const required = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is required`);
    return value;
  };
  const provider = await startFakeOidcProvider({
    clientId: required('GOOGLE_CLIENT_ID'),
    clientSecret: required('GOOGLE_CLIENT_SECRET'),
    redirectUri: required('GOOGLE_REDIRECT_URI'),
    accounts: E2E_ACCOUNT_NAMES.map((name) => e2eAccounts[name]),
  });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void provider.stop().finally(() => process.exit(0)));
  }
  await writeReadyFile(process.env, { runId, url: provider.url });
  console.log(`Fake Google for e2e run ${runId} on ${provider.url}`);
}

main().catch((error: unknown) => {
  console.error((error as Error).message);
  process.exit(1);
});
