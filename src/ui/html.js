'use strict';

/** Inline webview UI: agent list, editor form, target picker, export button. */
function getHtml(webview) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  body { font-family: var(--vscode-font-family); padding: 10px; color: var(--vscode-foreground); }
  h2 { font-size: 13px; text-transform: uppercase; opacity: .8; margin: 12px 0 6px; }
  .agent-list-item { padding: 5px 8px; border-radius: 4px; cursor: pointer; display: flex; justify-content: space-between; }
  .agent-list-item:hover { background: var(--vscode-list-hoverBackground); }
  .agent-list-item.selected { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .sub { font-size: 10px; opacity: .7; }
  label { display: block; font-size: 11px; margin: 8px 0 2px; }
  input[type=text], input[type=number], textarea, select { width: 100%; box-sizing: border-box; padding: 4px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, transparent); font-family: inherit; }
  textarea { min-height: 70px; resize: vertical; }
  button { margin: 4px 4px 0 0; padding: 4px 10px; background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; cursor: pointer; }
  button.secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  .targets { display: flex; gap: 12px; margin-top: 4px; }
  .targets label { display: flex; gap: 4px; font-size: 12px; align-items: center; }
  .warn { margin-top: 8px; padding: 6px; border-left: 3px solid var(--vscode-editorWarning-foreground); font-size: 11px; }
  .actions { margin-top: 10px; }
</style>
</head>
<body>
<h2>Agents</h2>
<div id="list"></div>
<button class="secondary" onclick="newAgent()">+ New agent</button>

<h2>Orchestration presets</h2>
<div style="display:flex; gap:4px; align-items:center;">
  <select id="preset-select" style="flex:1;"></select>
  <button class="secondary" onclick="addPreset()">+ Add preset</button>
</div>
<div id="preset-desc" class="sub" style="margin-top:4px;"></div>

<div id="editor" style="display:none; margin-top:12px;">
  <h2>Agent</h2>
  <label>Name (kebab-case)</label><input type="text" id="f-name">
  <label>Description</label><input type="text" id="f-desc">
  <label>System prompt</label><textarea id="f-prompt"></textarea>
  <label>Model (or "inherit")</label><input type="text" id="f-model">
  <label>Tools (comma-separated, e.g. * or Read,Write,Bash)</label><input type="text" id="f-tools">
  <label>Denied tools (comma-separated, Claude Code only)</label><input type="text" id="f-toolsdeny">
  <label>MCP servers (comma-separated)</label><input type="text" id="f-mcp">
  <label>Max turns (Claude Code only)</label><input type="number" id="f-maxturns" min="1" step="1">
  <label>Temperature (not supported by any harness, kept for future use)</label><input type="number" id="f-temperature" min="0" max="2" step="0.1">
  <label style="display:flex; gap:6px; align-items:center;"><input type="checkbox" id="f-background" style="width:auto;"> Background agent (Claude Code only)</label>
  <label style="display:flex; gap:6px; align-items:center;"><input type="checkbox" id="f-disabled" style="width:auto;"> Disabled (Copilot: disable-model-invocation; others: warning)</label>
  <label>Sub-agents</label><div id="f-subs"></div>
  <div class="actions">
    <button onclick="save()">Save definitions</button>
    <button class="secondary" onclick="removeSelected()">Delete agent</button>
  </div>
</div>

<h2>Export targets</h2>
<div class="targets">
  <label><input type="checkbox" id="t-copilot" checked> Copilot</label>
  <label><input type="checkbox" id="t-claude" checked> Claude</label>
  <label><input type="checkbox" id="t-codex" checked> Codex</label>
</div>
<div class="actions"><button onclick="exportNow()">Export to harnesses</button></div>
<div id="result"></div>

<script>
const vscode = acquireVsCodeApi();
let agents = [];
let presets = [];
let selectedId = null;

window.addEventListener('message', e => {
  const msg = e.data;
  if (msg.type === 'agents') {
    agents = msg.agents;
    if (!selectedId && agents.length) selectedId = agents[0].id;
    if (msg.exportResult) {
      const result = document.getElementById('result');
      result.innerHTML = '';
      const warn = document.createElement('div');
      warn.className = 'warn';
      warn.textContent = 'Exported ' + msg.exportResult.files + ' file(s), ' +
        (msg.exportResult.warnings || 0) + ' compatibility warning(s) shown by VS Code.';
      result.appendChild(warn);
    }
    render();
  } else if (msg.type === 'validationErrors') {
    const result = document.getElementById('result');
    result.innerHTML = '';
    for (const err of msg.errors) {
      const div = document.createElement('div');
      div.className = 'warn';
      div.textContent = err;
      result.appendChild(div);
    }
  } else if (msg.type === 'newAgent') {
    newAgent();
  } else if (msg.type === 'presets') {
    presets = msg.presets;
    renderPresets();
  } else if (msg.type === 'addPreset') {
    // Invoked from the command palette; the webview holds the freshest state.
    addPreset(msg.presetId);
  }
});

function renderPresets() {
  const select = document.getElementById('preset-select');
  select.innerHTML = '';
  select.onchange = updatePresetDesc;
  for (const p of presets) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name + ' (' + p.agentCount + ' agents)';
    select.appendChild(opt);
  }
  updatePresetDesc();
}

function updatePresetDesc() {
  const select = document.getElementById('preset-select');
  const p = presets.find(x => x.id === select.value);
  document.getElementById('preset-desc').textContent = p ? p.description : '';
}

function addPreset(presetId) {
  syncForm();
  const id = presetId || document.getElementById('preset-select').value;
  if (!id) return;
  vscode.postMessage({ type: 'instantiatePreset', presetId: id, agents });
}

function newAgent() {
  const a = {
    id: 'agent-' + Date.now().toString(36) + Math.floor(Math.random()*1000),
    name: 'new-agent-' + (agents.length + 1),
    description: 'Describe when this agent should be invoked',
    systemPrompt: '',
    model: 'inherit',
    tools: ['*'], toolsDeny: [],
    subAgents: [], background: false,
    maxTurns: 30, temperature: 1, mcpServers: [], disabled: false
  };
  agents.push(a);
  selectedId = a.id;
  render();
  save(true);
}

function selected() { return agents.find(a => a.id === selectedId); }

function parseList(value, fallback) {
  const items = value.split(',').map(s => s.trim()).filter(Boolean);
  return items.length ? items : fallback;
}

function syncForm() {
  const a = selected();
  if (!a) return;
  a.name = document.getElementById('f-name').value.trim();
  a.description = document.getElementById('f-desc').value;
  a.systemPrompt = document.getElementById('f-prompt').value;
  a.model = document.getElementById('f-model').value.trim() || 'inherit';
  a.tools = parseList(document.getElementById('f-tools').value, ['*']);
  a.toolsDeny = parseList(document.getElementById('f-toolsdeny').value, []);
  a.mcpServers = parseList(document.getElementById('f-mcp').value, []);
  const maxTurns = parseInt(document.getElementById('f-maxturns').value, 10);
  a.maxTurns = isNaN(maxTurns) ? 30 : maxTurns;
  const temperature = parseFloat(document.getElementById('f-temperature').value);
  a.temperature = isNaN(temperature) ? 1 : temperature;
  a.background = document.getElementById('f-background').checked;
  a.disabled = document.getElementById('f-disabled').checked;
  a.subAgents = Array.from(document.querySelectorAll('#f-subs input:checked')).map(c => c.value);
}

function save(silent) {
  if (!selected()) return;
  syncForm();
  vscode.postMessage({ type: 'save', agents });
  if (!silent) render();
}

function removeSelected() {
  agents = agents.filter(a => a.id !== selectedId);
  const id = selectedId;
  agents.forEach(a => a.subAgents = (a.subAgents || []).filter(s => s !== id));
  selectedId = agents.length ? agents[0].id : null;
  vscode.postMessage({ type: 'save', agents });
  render();
}

function exportNow() {
  save(true);
  const targets = [];
  if (document.getElementById('t-copilot').checked) targets.push('copilot');
  if (document.getElementById('t-claude').checked) targets.push('claude');
  if (document.getElementById('t-codex').checked) targets.push('codex');
  vscode.postMessage({ type: 'export', agents, targets });
}

function render() {
  const list = document.getElementById('list');
  list.innerHTML = '';
  for (const a of agents) {
    const div = document.createElement('div');
    div.className = 'agent-list-item' + (a.id === selectedId ? ' selected' : '');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = a.name;
    const subSpan = document.createElement('span');
    subSpan.className = 'sub';
    subSpan.textContent = (a.subAgents || []).length + ' sub';
    div.appendChild(nameSpan);
    div.appendChild(subSpan);
    div.onclick = () => { selectedId = a.id; render(); };
    list.appendChild(div);
  }
  const a = selected();
  document.getElementById('editor').style.display = a ? 'block' : 'none';
  if (!a) return;
  document.getElementById('f-name').value = a.name;
  document.getElementById('f-desc').value = a.description;
  document.getElementById('f-prompt').value = a.systemPrompt;
  document.getElementById('f-model').value = a.model;
  document.getElementById('f-tools').value = (a.tools || []).join(', ');
  document.getElementById('f-toolsdeny').value = (a.toolsDeny || []).join(', ');
  document.getElementById('f-mcp').value = (a.mcpServers || []).join(', ');
  document.getElementById('f-maxturns').value = a.maxTurns != null ? a.maxTurns : 30;
  document.getElementById('f-temperature').value = a.temperature != null ? a.temperature : 1;
  document.getElementById('f-background').checked = !!a.background;
  document.getElementById('f-disabled').checked = !!a.disabled;
  const subs = document.getElementById('f-subs');
  subs.innerHTML = '';
  for (const other of agents) {
    if (other.id === a.id) continue;
    const l = document.createElement('label');
    l.style.display = 'flex';
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.value = other.id;
    c.checked = (a.subAgents || []).includes(other.id);
    l.appendChild(c);
    l.appendChild(document.createTextNode(other.name));
    subs.appendChild(l);
  }
}

vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { getHtml };
