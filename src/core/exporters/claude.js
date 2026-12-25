'use strict';

const claudeExporter = {
  id: 'claude',
  label: 'Claude Code',
  dir: '.claude/agents',
  extension: '.md',

  exportOne(agent, allAgents) {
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
    // Claude Code has no native "subAgents" frontmatter field: like the Copilot
    // exporter, we append delegation hints to the system prompt so the harness
    // knows when to call the children (each child is exported as its own file).
    const children = (agent.subAgents || [])
      .map(id => (allAgents || []).find(a => a.id === id))
      .filter(Boolean);
    let prompt = agent.systemPrompt || '';
    if (children.length > 0) {
      prompt += '\n\n## Sub-agents\nYou can delegate to these agents (describe the task and mention them by name):\n';
      prompt += children.map(c => `- ${c.name}: ${c.description}`).join('\n');
    }
    fm.push(prompt);
    return fm.join('\n');
  },
};

module.exports = claudeExporter;
