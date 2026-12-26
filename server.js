import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url)));
} catch {
  // No .env file: the practice calls still work, using the scripted caller.
}
// Imported after .env is read, because the model name is fixed when they load.
const { createApp } = await import('./lib/app.js');
const { readConfig } = await import('./lib/config.js');
const { aiEnabled, MODEL, onFreeTier } = await import('./lib/llm.js');

const config = readConfig();
const { server, factory } = createApp(config);

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${config.port} is already in use. Perhaps the demo is still running: stop it with Ctrl+C, or set PORT to another number.`);
  process.exit(1);
});

server.listen(config.port, () => {
  console.log(`Kaat Do is running at http://localhost:${config.port}`);
  if (!aiEnabled()) return console.log('No AI key found. Practice calls use the scripted caller and the factory is off.');
  if (!config.standIn) console.log(`AI model: ${MODEL}.${onFreeTier() ? ' On Google’s free tier, so practice calls use the scripted caller and no visitor’s words are sent.' : ''}`);
  // There is no shutdown step. Being killed is the normal way to stop, and this
  // is the only way to start, so recovery is used every single time.
  factory.resume();
  setInterval(() => factory.tick(), 60_000).unref();
  factory.work.then(() => factory.tick());
});
