'use strict';

/**
 * Codex custom agents are standalone TOML files. Field mapping notes:
 * - systemPrompt  -> developer_instructions (required)
 * - model         -> model / model_reasoning_effort
 * - tools/toolsDeny/mcpServers are NOT overridable per-agent in Codex:
 *   sub-agents inherit them from the parent session. We emit warnings.
 */
const codexExporter = {
  id: 'codex',
  label: 'Codex',
  dir: '.codex/agents',
  extension: '.toml',

  exportOne(agent, allAgents, warnings) {
    const lines = [
      `name = ${JSON.stringify(agent.name)}`,
      `description = ${JSON.stringify(agent.description)}`,
    ];
    if (agent.model && agent.model !== 'inherit') {
      lines.push(`model = ${JSON.stringify(agent.model)}`);
    }
    lines.push(`developer_instructions = ${JSON.stringify(agent.systemPrompt || '')}`);

    if (agent.tools && (agent.tools.length !== 1 || agent.tools[0] !== '*')) {
      warnings.push(`[${agent.name}] Codex sub-agents inherit tools from the parent session; per-agent tool list ignored`);
    }
    if (agent.mcpServers && agent.mcpServers.length > 0) {
      warnings.push(`[${agent.name}] Codex custom agents cannot override mcp_servers`);
    }
    if (agent.subAgents && agent.subAgents.length > 0) {
      warnings.push(`[${agent.name}] In Codex, sub-agents are requested explicitly in the prompt, not auto-delegated`);
    }
    return lines.join('\n') + '\n';
  },
};

module.exports = codexExporter;
