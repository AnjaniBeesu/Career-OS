import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';

const origin = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const document = JSON.parse(readFileSync(new URL('../docs/api/openapi.json', import.meta.url), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });

test('OpenAPI document declares versioned auth, roadmap and agent contracts', () => {
  assert.match(document.openapi, /^3\\./);
  for (const path of ['/health', '/auth/register', '/auth/login', '/roadmap', '/roadmap/milestones', '/agent/chat']) {
    assert.ok(document.paths[path], `Missing documented endpoint: ${path}`);
  }
});

test('OpenAPI response contract validates the live health endpoint', async () => {
  const response = await fetch(`${origin}/api/health`);
  assert.equal(response.status, 200);
  const payload = await response.json();
  const schema = {
    type: 'object',
    required: ['ok', 'service'],
    properties: { ok: { const: true }, service: { const: 'CareerOS' } },
    additionalProperties: true,
  };
  assert.equal(ajv.compile(schema)(payload), true);
});

test('documented authentication and AI routes declare session security', () => {
  for (const path of ['/roadmap', '/agent/chat']) {
    const operation = path === '/roadmap' ? document.paths[path].get : document.paths[path].post;
    assert.ok(operation.security?.length, `${path} must declare authentication`);
  }
});

test('OpenAPI registration schema enforces the server password policy', () => {
  const schema = document.paths['/auth/register'].post.requestBody.content['application/json'].schema;
  assert.equal(schema.properties.password.minLength, 12);
  assert.equal(schema.properties.password.maxLength, 128);
});
