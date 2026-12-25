'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { FIELD_SUPPORT, DEFAULT_AGENT, validateAgent } = require('../src/core/schema');

const mk = (id, name, over = {}) => ({ ...DEFAULT_AGENT(), id, name, description: 'd', ...over });

test('DEFAULT_AGENT exposes every field of the FIELD_SUPPORT matrix', () => {
  const a = DEFAULT_AGENT();
  for (const field of Object.keys(FIELD_SUPPORT)) {
    assert.ok(field in a, `DEFAULT_AGENT is missing field "${field}"`);
  }
});

test('validateAgent accepts a valid agent', () => {
  const a = mk('a', 'valid-agent');
  assert.deepStrictEqual(validateAgent(a, [a]), []);
});

test('validateAgent accepts an agent with a valid sub-agent', () => {
  const b = mk('b', 'agent-b');
  const a = mk('a', 'agent-a', { subAgents: ['b'] });
  assert.deepStrictEqual(validateAgent(a, [a, b]), []);
});

test('validateAgent rejects non kebab-case names', () => {
  for (const name of ['Bad_Name', 'Upper', '../../evil', 'with space', '-lead', '']) {
    const a = mk('a', name);
    assert.ok(
      validateAgent(a, [a]).some(e => e.includes('kebab-case')),
      `expected kebab-case error for name "${name}"`
    );
  }
});

test('validateAgent requires a description', () => {
  const a = mk('a', 'ok-name', { description: '' });
  assert.ok(validateAgent(a, [a]).some(e => e.includes('description')));
});

test('validateAgent rejects duplicate names (export file collision)', () => {
  const a = mk('a', 'same-name');
  const b = mk('b', 'same-name');
  assert.ok(validateAgent(a, [a, b]).some(e => e.includes('duplicate name')));
  assert.ok(validateAgent(b, [a, b]).some(e => e.includes('duplicate name')));
  const c = mk('c', 'other-name');
  assert.deepStrictEqual(validateAgent(a, [a, c]), []);
});

test('validateAgent rejects self reference', () => {
  const a = mk('a', 'agent-a', { subAgents: ['a'] });
  assert.ok(validateAgent(a, [a]).some(e => e.includes('own sub-agent')));
});

test('validateAgent rejects unknown sub-agent ids', () => {
  const a = mk('a', 'agent-a', { subAgents: ['nope'] });
  assert.ok(validateAgent(a, [a]).some(e => e.includes('unknown sub-agent')));
});

test('validateAgent detects real cycles', () => {
  const a = mk('a', 'agent-a', { subAgents: ['b'] });
  const b = mk('b', 'agent-b', { subAgents: ['a'] });
  assert.ok(validateAgent(a, [a, b]).some(e => e.includes('cycle')));
  assert.ok(validateAgent(b, [a, b]).some(e => e.includes('cycle')));
});

test('validateAgent detects longer cycles', () => {
  const a = mk('a', 'agent-a', { subAgents: ['b'] });
  const b = mk('b', 'agent-b', { subAgents: ['c'] });
  const c = mk('c', 'agent-c', { subAgents: ['a'] });
  assert.ok(validateAgent(a, [a, b, c]).some(e => e.includes('cycle')));
});

test('validateAgent does not flag diamond dependencies as cycles', () => {
  const d = mk('d', 'agent-d');
  const b = mk('b', 'agent-b', { subAgents: ['d'] });
  const c = mk('c', 'agent-c', { subAgents: ['d'] });
  const a = mk('a', 'agent-a', { subAgents: ['b', 'c'] });
  assert.deepStrictEqual(validateAgent(a, [a, b, c, d]), []);
});
