// The README makes claims. This checks that each one still points at real code
// and a real test, so the words cannot drift away from the program.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const readme = read('README.md');

test('every claim in the README names real code and a real test', () => {
  const rows = readme.split('| Claim | Code | Test |')[1].split('\n\n')[0].split('\n').slice(2);
  assert.ok(rows.length >= 15);
  for (const row of rows) {
    const [, claim, code, proof] = row.split('|').map((cell) => cell.trim());
    const places = [...code.matchAll(/\]\(([^)]+)\) `(\w+)`/g)];
    assert.ok(places.length, `no code named for: ${claim}`);
    for (const [, file, name] of places) assert.match(read(file), new RegExp(`\\b${name}\\b`), `${name} is not in ${file}`);
    const [, file, name] = proof.match(/\]\((test\/[^)]+)\): “(.+)”$/) ?? [];
    assert.ok(file && read(file).includes(`test('${name}'`), `no such test for: ${claim}`);
  }
});

test('every file and command in the README exists', () => {
  for (const [, path] of readme.matchAll(/(?:\]\(|src=")((?!https?:)[^)"#]+)/g)) assert.ok(existsSync(new URL(path, root)), `${path} is missing`);
  const { scripts } = JSON.parse(read('package.json'));
  for (const [, name] of readme.matchAll(/npm run (\w+)/g)) assert.ok(scripts[name], `npm run ${name} does not exist`);
});
