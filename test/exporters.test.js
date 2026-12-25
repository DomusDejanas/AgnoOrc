'use strict';

const test = require('node:test');
const assert = require('node:assert');
const copilot = require('../src/core/exporters/copilot');
const claude = require('../src/core/exporters/claude');
const codex = require('../src/core/exporters/codex');
const { compatibility, isFieldSet } = require('../src/core/compatibility');

const base = (over = {}) => ({
  id: 'a1',
  name: 'test-agent',
  description: 'Does things',
  systemPrompt: 'Do the thing',
  model: 'inherit',
  tools: ['*'],
  toolsDeny: [],
  subAgents: [],
  background: false,
  maxTurns: 30,
  temperature: 1,
  mcpServers: [],
  disabled: false,
  ...over,
});

// ---------- Copilot exporter ----------

test('copilot: exports frontmatter with name, description and tools', () => {
  const out = copilot.exportOne(base(), []);
  assert.ok(out.startsWith('---\n'));
  assert.ok(out.includes('name: test-agent'));
  assert.ok(out.includes('description: Does things'));
  assert.ok(out.includes('tools: ["*"]'));
  assert.ok(out.endsWith('Do the thing'));
});

test('copilot: omits model when inherit, includes it otherwise', () => {
  assert.ok(!copilot.exportOne(base(), []).includes('model:'));
  assert.ok(copilot.exportOne(base({ model: 'gpt-4o' }), []).includes('model: gpt-4o'));
});

test('copilot: maps disabled to disable-model-invocation', () => {
  const out = copilot.exportOne(base({ disabled: true }), []);
  assert.ok(out.includes('disable-model-invocation: true'));
});

test('copilot: appends sub-agent delegation hints to the prompt', () => {
  const child = base({ id: 'c1', name: 'child-agent', description: 'Handles subtasks' });
  const parent = base({ id: 'p1', name: 'parent-agent', subAgents: ['c1'] });
  const out = copilot.exportOne(parent, [parent, child]);
  assert.ok(out.includes('## Sub-agents'));
  assert.ok(out.includes('- child-agent: Handles subtasks'));
});

test('copilot: ignores unknown sub-agent ids', () => {
  const out = copilot.exportOne(base({ subAgents: ['nope'] }), []);
  assert.ok(!out.includes('## Sub-agents'));
});

// ---------- Claude exporter ----------

test('claude: exports frontmatter with tools, denylist, maxTurns, background', () => {
  const out = claude.exportOne(base({
    tools: ['Read', 'Write'],
    toolsDeny: ['Bash'],
    maxTurns: 50,
    background: true,
  }), []);
  assert.ok(out.includes('tools: Read, Write'));
  assert.ok(out.includes('disallowedTools: Bash'));
  assert.ok(out.includes('maxTurns: 50'));
  assert.ok(out.includes('background: true'));
});

test('claude: appends sub-agent delegation hints to the prompt', () => {
  const child = base({ id: 'c1', name: 'child-agent', description: 'Handles subtasks' });
  const parent = base({ id: 'p1', name: 'parent-agent', subAgents: ['c1'] });
  const out = claude.exportOne(parent, [parent, child]);
  assert.ok(out.includes('## Sub-agents'));
  assert.ok(out.includes('- child-agent: Handles subtasks'));
});

// ---------- Codex exporter ----------

test('codex: exports TOML with name, description, developer_instructions', () => {
  const out = codex.exportOne(base(), []);
  assert.ok(out.includes('name = "test-agent"'));
  assert.ok(out.includes('description = "Does things"'));
  assert.ok(out.includes('developer_instructions = "Do the thing"'));
  assert.ok(out.endsWith('\n'));
});

test('codex: omits model when inherit, includes it otherwise', () => {
  assert.ok(!codex.exportOne(base(), []).includes('model ='));
  assert.ok(codex.exportOne(base({ model: 'o4-mini' }), []).includes('model = "o4-mini"'));
});

test('codex: escapes special characters via JSON.stringify', () => {
  const out = codex.exportOne(base({ systemPrompt: 'line1\nline2 "quoted"' }), []);
  assert.ok(out.includes('developer_instructions = "line1\\nline2 \\"quoted\\""'));
});

// ---------- compatibility (data-driven from FIELD_SUPPORT) ----------

test('compatibility: default agent produces no warnings on any target', () => {
  for (const target of ['copilot', 'claude', 'codex']) {
    assert.deepStrictEqual(compatibility(base(), target), []);
  }
});

test('compatibility: disabled is supported only by copilot', () => {
  const agent = base({ disabled: true });
  assert.deepStrictEqual(compatibility(agent, 'copilot'), []);
  assert.strictEqual(compatibility(agent, 'claude').length, 1);
  assert.strictEqual(compatibility(agent, 'codex').length, 1);
});

test('compatibility: background is supported only by claude', () => {
  const agent = base({ background: true });
  assert.strictEqual(compatibility(agent, 'copilot').length, 1);
  assert.deepStrictEqual(compatibility(agent, 'claude'), []);
  assert.strictEqual(compatibility(agent, 'codex').length, 1);
});

test('compatibility: custom tools warn on codex only', () => {
  const agent = base({ tools: ['Read'] });
  assert.deepStrictEqual(compatibility(agent, 'copilot'), []);
  assert.deepStrictEqual(compatibility(agent, 'claude'), []);
  assert.strictEqual(compatibility(agent, 'codex').length, 1);
  // default ["*"] is not "set"
  assert.deepStrictEqual(compatibility(base(), 'codex'), []);
});

test('compatibility: toolsDeny is supported only by claude', () => {
  const agent = base({ toolsDeny: ['Bash'] });
  assert.strictEqual(compatibility(agent, 'copilot').length, 1);
  assert.deepStrictEqual(compatibility(agent, 'claude'), []);
  assert.strictEqual(compatibility(agent, 'codex').length, 1);
});

test('compatibility: subAgents are partial on codex, supported elsewhere', () => {
  const agent = base({ subAgents: ['c1'] });
  assert.deepStrictEqual(compatibility(agent, 'copilot'), []);
  assert.deepStrictEqual(compatibility(agent, 'claude'), []);
  const warnings = compatibility(agent, 'codex');
  assert.strictEqual(warnings.length, 1);
  assert.ok(warnings[0].includes('partial support'));
});

test('compatibility: maxTurns different from default warns on copilot/codex', () => {
  const agent = base({ maxTurns: 50 });
  assert.strictEqual(compatibility(agent, 'copilot').length, 1);
  assert.deepStrictEqual(compatibility(agent, 'claude'), []);
  assert.strictEqual(compatibility(agent, 'codex').length, 1);
  // default value is not "set"
  assert.deepStrictEqual(compatibility(base(), 'copilot'), []);
});

test('compatibility: temperature is unsupported everywhere', () => {
  const agent = base({ temperature: 0.5 });
  for (const target of ['copilot', 'claude', 'codex']) {
    assert.strictEqual(compatibility(agent, target).length, 1);
  }
});

test('compatibility: mcpServers warn on codex only', () => {
  const agent = base({ mcpServers: ['srv'] });
  assert.deepStrictEqual(compatibility(agent, 'copilot'), []);
  assert.deepStrictEqual(compatibility(agent, 'claude'), []);
  assert.strictEqual(compatibility(agent, 'codex').length, 1);
});

test('isFieldSet: treats defaults as unset', () => {
  const agent = base();
  assert.strictEqual(isFieldSet(agent, 'tools'), false);
  assert.strictEqual(isFieldSet(agent, 'model'), false);
  assert.strictEqual(isFieldSet(agent, 'maxTurns'), false);
  assert.strictEqual(isFieldSet(agent, 'temperature'), false);
  assert.strictEqual(isFieldSet(agent, 'disabled'), false);
  assert.strictEqual(isFieldSet({ ...agent, tools: ['Read'] }, 'tools'), true);
  assert.strictEqual(isFieldSet({ ...agent, model: 'gpt-4o' }, 'model'), true);
});
