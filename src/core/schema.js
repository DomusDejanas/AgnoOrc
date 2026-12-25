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
  disabled: { copilot: true, claude: false, codex: false },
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
  const visited = new Set();
  const checkCycle = (id) => {
    if (visited.has(id)) { errors.push(`"${agent.name}": sub-agent cycle detected at ${id}`); return; }
    visited.add(id);
    for (const child of agent.subAgents || []) {
      if (child === agent.id) { errors.push(`"${agent.name}": cannot be its own sub-agent`); }
      const childAgent = allAgents.find(a => a.id === child);
      if (!childAgent) { errors.push(`"${agent.name}": unknown sub-agent id ${child}`); continue; }
      checkCycle(child);
    }
  };
  checkCycle(agent.id);
  return errors;
}

module.exports = { FIELD_SUPPORT, DEFAULT_AGENT, validateAgent };
