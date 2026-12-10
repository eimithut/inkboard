import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('public/slash.js', 'utf8'), sandbox);
const { parse, commands } = sandbox.window.InkSlash;

test('erkennt die bekannten Kurzbefehle', () => {
  const plan = parse('/plan');
  assert.equal(plan.command, 'plan');
  assert.equal(plan.known, true);
  assert.match(plan.prompt, /Plan/);
  assert.equal(parse('/export').action, 'export');
  assert.equal(parse('/hilfe').action, 'help');
});

test('nimmt Zusatztext mit und lässt normalen Text in Ruhe', () => {
  const todo = parse('/todo Ideen für den Launch');
  assert.equal(todo.command, 'todo');
  assert.equal(todo.rest, 'Ideen für den Launch');
  assert.equal(parse('Bitte einen Plan'), null);
  assert.equal(parse('/unbekannt').known, false);
});

test('bietet höchstens fünf klare Befehle', () => {
  assert.equal(commands.length, 5);
  for (const command of commands) {
    assert.match(command.command, /^[a-z]+$/);
    assert.ok(command.description);
  }
});
