'use strict';

/**
 * Codex custom agents are standalone TOML files. Field mapping notes:
 * - systemPrompt  -> developer_instructions (required)
 * - model         -> model
 * - tools/toolsDeny/mcpServers/disabled are NOT overridable per-agent in Codex:
 *   sub-agents inherit them from the parent session.
 * Warnings for unsupported fields are emitted centrally by
 * core/compatibility.js (data-driven from the FIELD_SUPPORT matrix),
 * so this exporter is a pure content generator.
 */
const codexExporter = {
  id: 'codex',
  label: 'Codex',
  dir: '.codex/agents',
  extension: '.toml',

  exportOne(agent, allAgents) {
    const lines = [
      `name = ${JSON.stringify(agent.name)}`,
      `description = ${JSON.stringify(agent.description)}`,
    ];
    if (agent.model && agent.model !== 'inherit') {
      lines.push(`model = ${JSON.stringify(agent.model)}`);
    }
    lines.push(`developer_instructions = ${JSON.stringify(agent.systemPrompt || '')}`);
    return lines.join('\n') + '\n';
  },
};

module.exports = codexExporter;
