# Swarm

One command. Many minds. Your vision.

Swarm spins up a team of AI agents (Claude Code instances) that coordinate through the filesystem to build your project in parallel. You describe what you want, pick your team size, and it handles the rest.

## Quick Start

```bash
cd swarm
npm install
node bin/swarm.js
```

Or link it globally:

```bash
npm link
swarm
```

## What Happens

1. A pretty wizard asks you a few questions (color, team size, how involved you want to be)
2. It scaffolds a project folder with role files, protocol docs, and a tmux launcher
3. It launches a tmux session with all your AI agents running in parallel panes
4. Each agent reads its role, picks up tasks, writes code, and reports back
5. You watch from the control pane and drop directives when you want to steer

## Team Sizes

| Size | Agents | Best For |
|------|--------|----------|
| Solo Founder | 1 | Small scripts, quick fixes |
| Startup | 3 | Weekend projects, simple apps |
| Small Team | 5 | Hackathons, MVPs |
| Growth | 7 | Complex apps, tight deadlines |
| Enterprise | 9 | Large codebases, full-stack builds |

## Interactivity Modes

| Mode | You Do | Agents Do |
|------|--------|-----------|
| Autopilot | Answer credentials + pivots only | Everything else |
| Supervised | Watch dashboard, drop directives | Execute autonomously |
| Collaborative | Approve major decisions | Execute with guardrails |
| Micromanage | Approve every action | Wait for you constantly |

## Requirements

- Node.js 18+
- [Claude Code CLI](https://claude.ai/code)
- tmux (`brew install tmux`)

## How It Works

Agents coordinate through markdown files in a `workflow/` directory:

- **Inboxes** — CEO drops task files for each worker
- **Done** — Workers move completed tasks here
- **Issues** — Debugger files bug reports
- **Board Q&A** — CEO asks you questions, you answer
- **Heartbeats** — Every agent logs a tick so you know it's alive
- **Locks** — File-level locks prevent write collisions

No shared memory, no MCP servers, no sockets. Just files.

## After Launch

- `Ctrl+B` then arrow keys to switch panes
- `Ctrl+B` then `Z` to zoom a pane
- `Ctrl+B` then `D` to detach (agents keep running)
- Write to `workflow/board-answers/` to answer agent questions
- Write to `workflow/board-answers/directive-NNN.md` to force a pivot
- Check `workflow/STATUS.md` for current build state

## License

MIT
