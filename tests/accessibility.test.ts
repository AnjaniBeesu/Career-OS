import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const auth = read('../src/components/AuthScreen.tsx');
const workspace = read('../src/components/WorkspaceShell.tsx');
const palette = read('../src/components/CommandPalette.tsx');
const styles = read('../src/index.css');

test('authentication inputs have programmatically associated labels', () => {
  for (const id of [
    'forgot-email',
    'reset-code',
    'reset-new-password',
    'register-name',
    'auth-email',
    'auth-password',
  ]) {
    assert.ok(auth.includes(`htmlFor="${id}"`), `missing label association for ${id}`);
    assert.ok(auth.includes(`id="${id}"`), `missing input id ${id}`);
  }
});

test('authentication screen exposes a skip link and main landmark', () => {
  assert.match(auth, /href="#auth-main"/);
  assert.match(auth, /<main id="auth-main"/);
  assert.match(auth, /<aside aria-label="CareerOS overview"/);
});

test('workspace exposes a skip link, named navigation and active-page state', () => {
  assert.match(workspace, /href="#main-content"/);
  assert.match(workspace, /<main id="main-content"/);
  assert.match(workspace, /<nav aria-label="Primary navigation"/);
  assert.match(workspace, /aria-current={active \? 'page' : undefined}/);
});

test('command palette is a labelled modal with keyboard dismissal and focus containment', () => {
  assert.match(palette, /role="dialog"/);
  assert.match(palette, /aria-modal="true"/);
  assert.match(palette, /aria-labelledby="command-palette-title"/);
  assert.match(palette, /event\.key === 'Escape'/);
  assert.match(palette, /event\.key !== 'Tab'/);
});

test('global styles preserve visible keyboard focus and reduced-motion preferences', () => {
  assert.match(styles, /:focus-visible/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
});
