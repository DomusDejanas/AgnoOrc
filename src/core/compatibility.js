'use strict';

const { FIELD_SUPPORT } = require('./schema');

/** True when the agent sets the field to a non-default value. */
function isFieldSet(agent, field) {
  switch (field) {
    case 'name': return !!agent.name;
    case 'description': return !!agent.description;
    case 'systemPrompt': return !!agent.systemPrompt;
    case 'model': return !!agent.model && agent.model !== 'inherit';
    case 'tools': return Array.isArray(agent.tools) && !(agent.tools.length === 1 && agent.tools[0] === '*');
    case 'toolsDeny': return Array.isArray(agent.toolsDeny) && agent.toolsDeny.length > 0;
    case 'subAgents': return Array.isArray(agent.subAgents) && agent.subAgents.length > 0;
    case 'background': return !!agent.background;
    case 'maxTurns': return agent.maxTurns != null && agent.maxTurns !== 30;
    case 'temperature': return agent.temperature != null && agent.temperature !== 1;
    case 'mcpServers': return Array.isArray(agent.mcpServers) && agent.mcpServers.length > 0;
    case 'disabled': return !!agent.disabled;
    default: return false;
  }
}

/**
 * Compatibility warnings for an agent on a given harness, derived from the
 * FIELD_SUPPORT matrix in schema.js. This is the single source of truth for
 * export warnings: exporters stay pure content generators.
 */
function compatibility(agent, targetId) {
  const warnings = [];
  for (const [field, matrix] of Object.entries(FIELD_SUPPORT)) {
    const level = matrix[targetId];
    if ((level === false || level === 'partial') && isFieldSet(agent, field)) {
      const partial = level === 'partial' ? ' (partial support)' : '';
      const note = matrix.note ? ` — ${matrix.note}` : '';
      warnings.push(`[${agent.name}] ${targetId} does not support "${field}"${partial}; the field is ignored${note}`);
    }
  }
  return warnings;
}

module.exports = { compatibility, isFieldSet };
