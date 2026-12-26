import { createServer } from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config';
import { createContainer } from './container';
import { stayAwake } from './lib/stay-awake';

const SHUTDOWN_MS = 15_000;

const config = loadConfig();
const container = await createContainer(config);
const { log } = container;

const server = createServer(createApp(container));
container.hub.attach(server);
server.listen(config.port, () => {
  log.info(`API ready on http://localhost:${config.port}`);
  container.runner.start();
  if (config.publicUrl) stayAwake(config.publicUrl, log);
});

let closing = false;

/** Hands the match to another server if there is one, then lets go of every connection. */
async function shutDown(reason: string, exitCode = 0): Promise<void> {
  if (closing) return;
  closing = true;
  log.info({ reason }, 'Shutting down');
  setTimeout(() => process.exit(1), SHUTDOWN_MS).unref();
  server.close();
  await container.close();
  server.closeAllConnections();
  process.exit(exitCode);
}

process.on('SIGTERM', (signal) => void shutDown(signal));
process.on('SIGINT', (signal) => void shutDown(signal));
process.on('unhandledRejection', (error) => log.error({ err: error }, 'Unhandled rejection'));
// After an error nobody expected, a fresh start is safer than going on. The host starts us again.
process.on('uncaughtException', (error) => {
  log.fatal({ err: error }, 'Unexpected error');
  void shutDown('unexpected error', 1);
});
