import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';

const schema = {
  type: 'object',
  required: ['openapi', 'info', 'paths'],
  properties: {
    openapi: { type: 'string', pattern: '^3\\.' },
    info: { type: 'object', required: ['title', 'version'], properties: { title: { type: 'string' }, version: { type: 'string' } } },
    paths: { type: 'object', minProperties: 1, additionalProperties: { type: 'object' } },
  },
  additionalProperties: true,
};

describe('OpenAPI contract document', () => {
  it('validates the committed API surface document', async () => {
    const document = await import('../docs/api/openapi.json', { with: { type: 'json' } });
    const validate = new Ajv({ allErrors: true }).compile(schema);
    assert.equal(validate(document.default), true, JSON.stringify(validate.errors));
    assert.ok(Object.keys(document.default.paths).some((path) => path.includes('/auth')));
    assert.ok(Object.keys(document.default.paths).some((path) => path.includes('/roadmap')));
  });
});
