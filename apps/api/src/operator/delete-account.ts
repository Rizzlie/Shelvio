import { createInterface } from 'node:readline/promises';
import { deleteAccountCommand, EXIT_CODES, type OperatorConsole } from './delete-account.command';

/**
 * Reads one answer from stdin. The interface is opened only now, so input typed or piped in while
 * the application context booted is still waiting here rather than lost. Input ending before an
 * answer (Ctrl+D, an empty pipe) counts as no answer, which aborts.
 */
async function ask(question: string): Promise<string> {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise<string>((resolve) => {
      let answered = false;
      readline.once('close', () => {
        if (answered) return;
        process.stdout.write('\n');
        resolve('');
      });
      readline.question(question).then(
        (answer) => {
          answered = true;
          resolve(answer);
        },
        () => resolve(''),
      );
    });
  } finally {
    readline.close();
  }
}

const operator: OperatorConsole = {
  print: (line) => process.stdout.write(`${line}\n`),
  ask,
};

/**
 * Entry of `delete-account.js`, bundled next to the API's `main.js`. Run it with
 * `nx run api:delete-account --email=<email>`, or `node delete-account.js --email=<email>` where
 * the API is deployed. See the README of `@shelvio/api/identity/domain`.
 */
deleteAccountCommand(process.argv.slice(2), process.env, operator).then(
  (outcome) => {
    process.exitCode = EXIT_CODES[outcome];
  },
  (error: Error) => {
    // The message only: driver error objects may carry connection details.
    process.stderr.write(`delete-account failed: ${error.message}\n`);
    process.exitCode = 1;
  },
);
