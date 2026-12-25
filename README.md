# AgnoOrc

Just an agnostic orchestrator extension for vs code

AgnoOrc è un'estensione per VS Code che fornisce un'interfaccia visuale per creare **agenti e sub-agenti** e orchestrarli, in modo **agnostico rispetto all'harness**.

## Perché "agnostico"

VS Code oggi supporta tre harness per gli agenti (Copilot, Claude Code, Codex), ognuno con un formato di definizione diverso:

| | Copilot | Claude Code | Codex |
|---|---|---|---|
| Formato | Markdown + frontmatter | Markdown + frontmatter | TOML |
| Percorso | `.github/agents/*.agent.md` | `.claude/agents/*.md` | `.codex/agents/*.toml` |

AgnoOrc usa **un formato interno unico** (`.agnoorc/agents.json` nel workspace) e un set di **exporter** che generano automaticamente i file per ciascun harness, evidenziando cosa è compatibile e cosa si perde.

## Funzionalità

- Pannello laterale (Activity Bar) con interfaccia webview per creare/modificare agenti
- Definizione di: nome, descrizione, system prompt, modello, strumenti, sub-agenti
- Badge di compatibilità per campo e per harness
- Export con un click verso uno, alcuni o tutti gli harness
- Tutte le definizioni sono versionabili in Git (file JSON nel workspace)

## Uso

1. Apri VS Code in una cartella di progetto
2. Clicca l'icona AgnoOrc nella Activity Bar
3. Crea i tuoi agenti, assegna i sub-agenti
4. Scegli i target (Copilot / Claude / Codex) ed esporta

## Sviluppo

```bash
# apri la cartella in VS Code e premi F5 per avviare l'Extension Development Host

# esegui i test unitari (node:test, nessuna dipendenza da installare)
npm test
```

Le definizioni in `.agnoorc/agents.json` sono pensate per essere **committate in Git**
insieme al progetto, così tutto il team condivide la stessa configurazione di agenti.
In CI (`.github/workflows/ci.yml`) girano syntax check e test a ogni push/PR.

## Licenza

MIT
