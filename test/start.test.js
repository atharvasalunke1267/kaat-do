// Starting the real program, the way a person would.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../server.js', import.meta.url));

test('a port that is already in use is explained in plain words', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'kaat-do-start-'));
  const other = createServer().listen(0);
  await once(other, 'listening');
  t.after(() => {
    other.close();
    rmSync(folder, { recursive: true, force: true });
  });

  const env = { ...process.env, PORT: String(other.address().port), DB_PATH: join(folder, 'x.db') };
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVER], { env });
  let said = '';
  child.stderr.on('data', (text) => (said += text));
  const [code] = await once(child, 'close');

  assert.equal(code, 1);
  assert.match(said, /^Port \d+ is already in use\./);
  assert.doesNotMatch(said, /at Server\./, 'no stack trace');
});
