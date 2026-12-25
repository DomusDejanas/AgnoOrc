'use strict';

const claudeExporter = {
  id: 'claude',
  label: 'Claude Code',
  dir: '.claude/agents',
  extension: '.md',

  exportOne(agent /*, allAgents */) {
    const fm = [
      '---',
      `name: ${agent.name}`,
      `description: ${agent.description}`,
    ];
    if (agent.model && agent.model !== 'inherit') { fm.push(`model: ${agent.model}`); }
    if (agent.tools && agent.tools.length > 0) { fm.push(`tools: ${agent.tools.join(', ')}`); }
    if (agent.toolsDeny && agent.toolsDeny.length > 0) { fm.push(`disallowedTools: ${agent.toolsDeny.join(', ')}`); }
    if (agent.maxTurns) { fm.push(`maxTurns: ${agent.maxTurns}`); }
    if (agent.background) { fm.push('background: true'); }
    fm.push('---', '');
    fm.push(agent.systemPrompt || '');
    return fm.join('\n');
  },
};

module.exports = claudeExporter;
