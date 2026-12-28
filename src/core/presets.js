'use strict';

const { DEFAULT_AGENT, validateAgent } = require('./schema');

/**
 * Orchestration presets: ready-made agent teams the user can add in one click
 * instead of defining every agent by hand.
 *
 * A preset is pure data. Inside a preset, agents reference each other by a
 * preset-local `key` (not by id); `instantiatePreset` remaps keys to fresh
 * unique ids and deduplicates names against the agents already in the
 * workspace, so a preset can be added any number of times.
 *
 * Preset graphs must be acyclic: validateAgent rejects cycles, and harnesses
 * delegate downwards only. "Review loop" presets are therefore one-directional
 * (implementer -> reviewer) rather than mutually recursive.
 *
 * This module is deliberately free of `vscode` imports so it stays unit
 * testable with plain `node --test`.
 */

const PRESETS = [
  {
    id: 'supervisor',
    name: 'Supervisor + Specialists',
    pattern: 'supervisor',
    description:
      'A central orchestrator routes work to specialized agents (research, ' +
      'implementation, review) and synthesizes their results. Best default ' +
      'for tasks with clear specializations.',
    agents: [
      {
        key: 'orchestrator',
        name: 'orchestrator',
        description: 'Coordinates the specialist agents and assembles the final answer. Invoke for any multi-step task.',
        systemPrompt:
          'You are the orchestrator. Break the user request into subtasks and ' +
          'delegate each one to the most suitable specialist sub-agent (mention ' +
          'them by name). Integrate their results into a single coherent answer. ' +
          'Do not do the specialist work yourself; route, synthesize, and verify ' +
          'that every subtask was covered.',
        subAgents: ['researcher', 'implementer', 'reviewer'],
      },
      {
        key: 'researcher',
        name: 'researcher',
        description: 'Investigates the codebase, docs, and dependencies. Read-only: gathers facts and context for other agents.',
        systemPrompt:
          'You are the researcher. Investigate the codebase, documentation, and ' +
          'dependencies to answer questions and gather context. Be thorough and ' +
          'cite file paths. Do not modify any files; return findings as a concise ' +
          'report for the orchestrator.',
      },
      {
        key: 'implementer',
        name: 'implementer',
        description: 'Writes and modifies code based on a clear, delegated task description.',
        systemPrompt:
          'You are the implementer. You receive a well-scoped task from the ' +
          'orchestrator and carry it out: write or modify code, run it when ' +
          'useful, and report exactly what you changed and why. Stay within the ' +
          'scope of the delegated task.',
      },
      {
        key: 'reviewer',
        name: 'reviewer',
        description: 'Reviews code changes for correctness, style, and edge cases. Read-only: returns findings, does not edit.',
        systemPrompt:
          'You are the reviewer. Examine the changes produced by the implementer ' +
          'for correctness, edge cases, style, and consistency with the project ' +
          'conventions. Do not modify files. Return a prioritized list of findings ' +
          '(blocker / major / minor) for the orchestrator.',
      },
    ],
  },
  {
    id: 'pipeline',
    name: 'Sequential Pipeline',
    pattern: 'sequential',
    description:
      'A fixed chain: planner breaks the task down, implementer executes each ' +
      'step, reviewer performs final QA. Best for linear, predictable workflows.',
    agents: [
      {
        key: 'planner',
        name: 'planner',
        description: 'Decomposes the user request into an ordered list of concrete steps and hands them to the implementer.',
        systemPrompt:
          'You are the planner. Decompose the user request into an ordered list ' +
          'of small, concrete, independently verifiable steps. Hand the plan to ' +
          'the implementer sub-agent. Do not write code yourself.',
        subAgents: ['implementer'],
      },
      {
        key: 'implementer',
        name: 'implementer',
        description: 'Executes the plan step by step, then hands the result to the reviewer for QA.',
        systemPrompt:
          'You are the implementer. Execute the plan you receive step by step, ' +
          'in order, verifying each step before moving on. When all steps are ' +
          'done, hand the complete result to the reviewer sub-agent for QA and ' +
          'report the outcome.',
        subAgents: ['reviewer'],
      },
      {
        key: 'reviewer',
        name: 'reviewer',
        description: 'Final quality gate: checks the implemented result against the original plan. Read-only.',
        systemPrompt:
          'You are the reviewer, the final quality gate of the pipeline. Check ' +
          'the implemented result against the original plan: every step done, ' +
          'nothing broken, conventions respected. Do not modify files. Return ' +
          'pass/fail with a prioritized list of findings.',
      },
    ],
  },
  {
    id: 'review-pair',
    name: 'Implement + Review',
    pattern: 'critique',
    description:
      'A two-agent critique pair: the implementer writes code and delegates ' +
      'review to the reviewer, which returns prioritized findings. Best for ' +
      'quality-critical changes. (One-directional: harnesses reject agent cycles.)',
    agents: [
      {
        key: 'implementer',
        name: 'implementer',
        description: 'Implements the requested change, then delegates to the reviewer before considering the task done.',
        systemPrompt:
          'You are the implementer. Implement the requested change carefully. ' +
          'Before considering the task complete, delegate to the reviewer ' +
          'sub-agent and address its findings; iterate until it reports no ' +
          'blockers. Summarize the final state for the user.',
        subAgents: ['reviewer'],
      },
      {
        key: 'reviewer',
        name: 'reviewer',
        description: 'Critiques the implementer\'s changes: correctness, edge cases, security, style. Read-only.',
        systemPrompt:
          'You are the reviewer in a critique pair. Scrutinize the implementer\'s ' +
          'changes for correctness, edge cases, security issues, and style. Be ' +
          'adversarial but constructive. Do not modify files. Return findings ' +
          'ordered by severity (blocker / major / minor); say explicitly when ' +
          'there are no blockers.',
      },
    ],
  },
];

/** Catalog metadata for pickers (no full agent definitions). */
function listPresets() {
  return PRESETS.map(p => ({
    id: p.id,
    name: p.name,
    pattern: p.pattern,
    description: p.description,
    agentCount: p.agents.length,
  }));
}

function getPreset(id) {
  return PRESETS.find(p => p.id === id) || null;
}

/**
 * Structural validation of a preset definition itself (not of instantiated
 * agents): unique keys, sub-agent references resolve, names are kebab-case,
 * and the key graph is acyclic. Returns an array of error strings.
 */
function validatePreset(preset) {
  const errors = [];
  const keys = new Set();
  for (const a of preset.agents || []) {
    if (!a.key) { errors.push(`preset "${preset.id}": agent without key`); continue; }
    if (keys.has(a.key)) { errors.push(`preset "${preset.id}": duplicate key "${a.key}"`); }
    keys.add(a.key);
  }
  // Reuse the agent-graph validation by mapping keys to synthetic ids.
  const synthetic = (preset.agents || []).map(a => ({
    ...DEFAULT_AGENT(),
    ...a,
    id: 'key:' + a.key,
    subAgents: (a.subAgents || []).map(k => 'key:' + k),
  }));
  for (const a of synthetic) {
    errors.push(...validateAgent(a, synthetic).map(e => `preset "${preset.id}": ${e}`));
  }
  return errors;
}

// Module-level so ids stay unique across multiple instantiatePreset calls
// within the same session (a per-call counter could collide within one ms).
let idCounter = 0;
function defaultIdGenerator() {
  const stamp = Date.now().toString(36);
  return () => `agent-${stamp}-preset-${idCounter++}`;
}

/**
 * Deduplicate a name against a set of taken names, keeping kebab-case:
 * "reviewer" -> "reviewer-2" -> "reviewer-3" ...
 */
function dedupeName(name, taken) {
  if (!taken.has(name)) { return name; }
  let n = 2;
  while (taken.has(`${name}-${n}`)) { n++; }
  return `${name}-${n}`;
}

/**
 * Instantiate a preset against the agents already in the workspace.
 * Returns a NEW array: existing agents untouched, plus the preset's agents
 * with fresh ids, deduplicated names, and subAgents remapped from preset
 * keys to the new ids. `generateId` is injectable for tests.
 */
function instantiatePreset(preset, existingAgents, generateId) {
  const gen = generateId || defaultIdGenerator();
  const existing = existingAgents || [];
  const takenNames = new Set(existing.map(a => a.name));

  // Pass 1: assign fresh ids and deduplicated names to every preset agent,
  // so pass 2 can resolve sub-agent keys regardless of declaration order.
  const idByKey = new Map();
  const nameByKey = new Map();
  for (const pa of preset.agents || []) {
    idByKey.set(pa.key, gen());
    const name = dedupeName(pa.name, takenNames);
    takenNames.add(name);
    nameByKey.set(pa.key, name);
  }

  // Pass 2: build the agents, remapping sub-agent keys to the fresh ids.
  const created = (preset.agents || []).map(pa => {
    const { key, subAgents, ...fields } = pa;
    return {
      ...DEFAULT_AGENT(),
      ...fields,
      id: idByKey.get(key),
      name: nameByKey.get(key),
      subAgents: (subAgents || []).map(k => {
        if (!idByKey.has(k)) {
          throw new Error(`preset "${preset.id}": unknown sub-agent key "${k}"`);
        }
        return idByKey.get(k);
      }),
    };
  });

  return existing.concat(created);
}

module.exports = { PRESETS, listPresets, getPreset, validatePreset, instantiatePreset, dedupeName };
