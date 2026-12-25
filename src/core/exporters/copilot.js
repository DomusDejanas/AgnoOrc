'use strict';

const copilotExporter = {
  id: 'copilot',
  label: 'GitHub Copilot',
  dir: '.github/agents',
  extension: '.agent.md',

  exportOne(agent, allAgents) {
    const fm = [
      '---',
      `name: ${agent.name}`,
      `description: ${agent.description}`,
    ];
    if (agent.model && agent.model !== 'inherit') { fm.push(`model: ${agent.model}`); }
    if (agent.tools) {
      const tools = Array.isArray(agent.tools) ? agent.tools : ['*'];
      fm.push(`tools: [${tools.map(t => JSON.stringify(t)).join(', ')}]`);
    }
    if (agent.mcpServers && agent.mcpServers.length > 0) {
      fm.push(`mcp-servers: [${agent.mcpServers.map(s => JSON.stringify(s)).join(', ')}]`);
    }
    if (agent.disabled) { fm.push('disable-model-invocation: true'); }
    fm.push('---', '');
    // Copilot has no native "subAgents" field: we append delegation hints
    // to the system prompt so the harness knows when to call the children.
    const children = (agent.subAgents || [])
      .map(id => allAgents.find(a => a.id === id))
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

module.exports = copilotExporter;
