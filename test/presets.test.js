'use strict';

const test = require('node:test');
const assert = require('node:assert');
const {
  PRESETS,
  listPresets,
  getPreset,
  validatePreset,
  instantiatePreset,
  dedupeName,
} = require('../src/core/presets');
const { DEFAULT_AGENT, validateAgent } = require('../src/core/schema');

/** Deterministic id generator for tests: id-1, id-2, ... */
const seqIds = () => {
  let n = 0;
  return () => `id-${++n}`;
};

const mk = (id, name, over = {}) => ({ ...DEFAULT_AGENT(), id, name, description: 'd', ...over });

test('every preset is structurally valid (unique keys, resolvable refs, acyclic)', () => {
  for (const p of PRESETS) {
    assert.deepStrictEqual(validatePreset(p), [], `preset "${p.id}" should be valid`);
  }
});

test('preset ids are unique', () => {
  const ids = PRESETS.map(p => p.id);
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('listPresets exposes metadata only, not full agent definitions', () => {
  const list = listPresets();
  assert.strictEqual(list.length, PRESETS.length);
  for (const p of list) {
    assert.ok(p.id && p.name && p.description);
    assert.strictEqual(typeof p.agentCount, 'number');
    assert.ok(!('agents' in p), 'catalog must not leak full definitions');
  }
});

test('getPreset returns the preset or null', () => {
  assert.strictEqual(getPreset(PRESETS[0].id).id, PRESETS[0].id);
  assert.strictEqual(getPreset('nope'), null);
});

test('instantiatePreset produces agents that pass validateAgent', () => {
  for (const p of PRESETS) {
    const agents = instantiatePreset(p, [], seqIds());
    assert.strictEqual(agents.length, p.agents.length);
    for (const a of agents) {
      assert.deepStrictEqual(validateAgent(a, agents), [], `preset "${p.id}": ${a.name} invalid`);
    }
  }
});

test('instantiatePreset remaps sub-agent keys to fresh ids (incl. forward refs)', () => {
  const supervisor = getPreset('supervisor');
  const agents = instantiatePreset(supervisor, [], seqIds());
  const byName = new Map(agents.map(a => [a.name, a]));
  const orchestrator = byName.get('orchestrator');
  // orchestrator is declared FIRST but references agents declared AFTER it.
  assert.strictEqual(orchestrator.subAgents.length, 3);
  for (const childId of orchestrator.subAgents) {
    assert.ok(agents.some(a => a.id === childId), 'sub-agent id must resolve to a created agent');
    assert.ok(!childId.startsWith('key:'), 'raw preset keys must never leak into ids');
  }
  const names = orchestrator.subAgents.map(id => agents.find(a => a.id === id).name);
  assert.deepStrictEqual(names.sort(), ['implementer', 'researcher', 'reviewer']);
});

test('instantiatePreset strips the preset-local key field', () => {
  const agents = instantiatePreset(getPreset('pipeline'), [], seqIds());
  for (const a of agents) {
    assert.ok(!('key' in a), 'key must not leak into instantiated agents');
  }
});

test('instantiatePreset preserves existing agents untouched', () => {
  const existing = [mk('x1', 'my-agent'), mk('x2', 'other-agent')];
  const snapshot = JSON.parse(JSON.stringify(existing));
  const next = instantiatePreset(getPreset('supervisor'), existing, seqIds());
  assert.strictEqual(next.length, existing.length + 4);
  assert.deepStrictEqual(next.slice(0, 2), snapshot);
  assert.strictEqual(next[0], existing[0], 'existing agent objects are reused, not copied');
});

test('instantiatePreset deduplicates names against existing agents', () => {
  const existing = [mk('x1', 'reviewer'), mk('x2', 'orchestrator')];
  const next = instantiatePreset(getPreset('supervisor'), existing, seqIds());
  const names = next.map(a => a.name);
  assert.strictEqual(new Set(names).size, names.length, 'names must stay unique');
  assert.ok(names.includes('reviewer-2'));
  assert.ok(names.includes('orchestrator-2'));
  for (const a of next) {
    assert.deepStrictEqual(validateAgent(a, next), []);
  }
});

test('a preset can be added twice: second copy gets suffixed names and fresh ids', () => {
  const gen = seqIds(); // one shared generator, like the module-level default
  const first = instantiatePreset(getPreset('review-pair'), [], gen);
  const second = instantiatePreset(getPreset('review-pair'), first, gen);
  const names = second.map(a => a.name);
  assert.strictEqual(new Set(names).size, names.length);
  assert.ok(names.includes('implementer-2') && names.includes('reviewer-2'));
  const ids = second.map(a => a.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'ids must stay unique');
  for (const a of second) {
    assert.deepStrictEqual(validateAgent(a, second), []);
  }
  // The second implementer must point at the SECOND reviewer, not the first.
  const impl2 = second.find(a => a.name === 'implementer-2');
  const rev2 = second.find(a => a.name === 'reviewer-2');
  assert.deepStrictEqual(impl2.subAgents, [rev2.id]);
});

test('instantiatePreset throws on unknown sub-agent keys', () => {
  const broken = {
    id: 'broken',
    name: 'Broken',
    agents: [
      { key: 'a', name: 'agent-a', description: 'd', subAgents: ['ghost'] },
    ],
  };
  assert.throws(() => instantiatePreset(broken, [], seqIds()), /unknown sub-agent key "ghost"/);
});

test('validatePreset flags duplicate keys and cyclic graphs', () => {
  const dupKeys = {
    id: 'dup',
    agents: [
      { key: 'a', name: 'agent-a', description: 'd' },
      { key: 'a', name: 'agent-b', description: 'd' },
    ],
  };
  assert.ok(validatePreset(dupKeys).some(e => e.includes('duplicate key')));

  const cyclic = {
    id: 'cyc',
    agents: [
      { key: 'a', name: 'agent-a', description: 'd', subAgents: ['b'] },
      { key: 'b', name: 'agent-b', description: 'd', subAgents: ['a'] },
    ],
  };
  assert.ok(validatePreset(cyclic).some(e => e.includes('cycle')));
});

test('dedupeName keeps kebab-case and finds the first free suffix', () => {
  const taken = new Set(['reviewer', 'reviewer-2', 'reviewer-3']);
  assert.strictEqual(dedupeName('reviewer', taken), 'reviewer-4');
  assert.strictEqual(dedupeName('fresh', taken), 'fresh');
  assert.strictEqual(dedupeName('reviewer', new Set()), 'reviewer');
});
