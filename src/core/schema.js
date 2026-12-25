'use strict';

/**
 * AgnoOrc internal, harness-agnostic agent definition.
 *
 * This is the single source of truth. Exporters translate it into the
 * native format of each VS Code agent harness (Copilot, Claude Code, Codex).
 */

/** Field-level support matrix: which harness supports which field. */
const FIELD_SUPPORT = {
  name: { copilot: true, claude: true, codex: true },
  description: { copilot: true, claude: true, codex: true },
  systemPrompt: { copilot: true, claude: true, codex: true },
  model: { copilot: true, claude: true, codex: true },
  tools: { copilot: true, claude: true, codex: false, note: 'Codex sub-agents inherit tools from the parent; use features.* keys instead' },
  toolsDeny: { copilot: false, claude: true, codex: false, note: 'Only Claude Code has a tool denylist' },
  subAgents: { copilot: true, claude: true, codex: 'partial', note: 'Codex sub-agents are invoked explicitly by prompt, not auto-delegated' },
  background: { copilot: false, claude: true, codex: false },
  maxTurns: { copilot: false, claude: true, codex: false },
  temperature: { copilot: false, claude: false, codex: false },
  mcpServers: { copilot: true, claude: true, codex: false, note: 'A Codex custom agent cannot override mcp_servers' },
  disabled: { copilot: true, claude: false, codex: false, note: 'Copilot maps it to disable-model-invocation; Claude/Codex ignore it (warning emitted)' },
};

const DEFAULT_AGENT = () => ({
  id: 'agent-' + Date.now().toString(36),
  name: 'new-agent',
  description: '',
  systemPrompt: '',
  model: 'inherit',
  tools: ['*'],
  toolsDeny: [],
  subAgents: [], // ids of child agents
  background: false,
  maxTurns: 30,
  temperature: 1,
  mcpServers: [],
  disabled: false,
});

function validateAgent(agent, allAgents) {
  const errors = [];
  if (!agent.name || !/^[a-z0-9][a-z0-9-]*$/.test(agent.name)) {
    errors.push(`"${agent.name || '(unnamed)'}": name must be lowercase kebab-case`);
  }
  if (!agent.description) {
    errors.push(`"${agent.name}": description is required by all three harnesses`);
  }
  if (agent.name && (allAgents || []).some(a => a.id !== agent.id && a.name === agent.name)) {
    errors.push(`"${agent.name}": duplicate name; export file names would collide`);
  }
  const byId = new Map((allAgents || []).map(a => [a.id, a]));
  // Sub-agent graph checks: self-reference, unknown ids, cycles.
  // DFS with a recursion stack (visiting) and a done set (visited), so
  // diamond dependencies are not mistaken for cycles.
  const visiting = new Set();
  const visited = new Set();
  const visit = (id, chain) => {
    if (visiting.has(id)) {
      errors.push(`"${agent.name}": sub-agent cycle detected: ${chain.concat(id).join(' -> ')}`);
      return;
    }
    if (visited.has(id)) { return; }
    const current = byId.get(id);
    if (!current) { return; }
    visiting.add(id);
    for (const child of current.subAgents || []) {
      if (child === id) {
        errors.push(`"${current.name}": cannot be its own sub-agent`);
        continue;
      }
      if (!byId.has(child)) {
        errors.push(`"${current.name}": unknown sub-agent id ${child}`);
        continue;
      }
      visit(child, chain.concat(id));
    }
    visiting.delete(id);
    visited.add(id);
  };
  visit(agent.id, []);
  return errors;
}

module.exports = { FIELD_SUPPORT, DEFAULT_AGENT, validateAgent };
