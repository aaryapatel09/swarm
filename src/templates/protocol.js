function generateProtocol(config) {
  return `# Swarm Communication Protocol

> This file defines how agents coordinate. Every agent reads this on startup.

## Core Principle

The filesystem IS the message bus. No shared memory, no MCP, no sockets.
Agents communicate by writing and reading markdown files in \`workflow/\`.

## Task Lifecycle

1. **CEO creates task** → writes \`.md\` file to \`workflow/inbox-{worker}/\`
2. **Worker picks up task** → sets status to \`in-progress\`, writes lock files
3. **Worker completes task** → writes code, moves task to \`workflow/done/\`, removes locks
4. **Debugger reviews** → reads \`workflow/done/\`, checks code, writes issues if needed
5. **Tester verifies** → runs code, confirms acceptance criteria, reports results
6. **CEO tracks** → reads done/ and issues/, updates STATUS.md

## Task File Format

\`\`\`markdown
---
id: TASK-XXX
priority: P0 | P1 | P2
status: pending | in-progress | done | blocked | cancelled
assigned_at: ISO-8601
completed_at: ISO-8601
depends_on: TASK-YYY
files_changed:
  - path/to/file.ts
---

## Objective
One sentence.

## Context
Why this matters, what depends on it.

## Files to Create/Modify
Exact paths.

## Acceptance Criteria
What "done" looks like. Testable.

## Notes from Worker
(filled on completion)
\`\`\`

## Issue File Format

\`\`\`markdown
---
id: ISSUE-NNN
severity: critical | warning | nit
related_task: TASK-XXX
files: ["path/to/file.ts"]
---

## Problem
One sentence.

## Evidence
Broken lines with file:line refs.

## Fix
Specific enough to apply in <2 minutes.
\`\`\`

## File Locking

Before writing to a production file, create:
\`workflow/locks/<path-with-dashes-instead-of-slashes>.lock\`

Contents: \`{role} | {task-id} | {ISO-timestamp}\`

Remove the lock after completing the file write. CEO checks locks before assigning.

## Hard Rules

1. **NEVER overwrite another worker's in-progress code**
2. **Smart Coder owns** packages/*/src/*, route handlers, services, complex components
3. **Stupid Coder owns** configs, seed data, simple UI, scripts, deploy files
4. **Debugger ONLY reviews** — never writes production code
5. **Tester ONLY tests** — writes test scripts only, never production code
6. **If two tasks touch the same file** → CEO MUST sequence them, never parallel
7. **Heartbeats are mandatory** — write to \`workflow/heartbeats/{role}.log\` every tick
8. **STATUS.md updates are mandatory** for CEO — every tick, even if just timestamp

## Heartbeat Format

Append one line per tick:
\`{ISO-timestamp} | tick | {status-summary}\`

Example:
\`2026-05-16T12:45:00Z | tick | picked up TASK-S03, working\`

## Error Handling

If a task fails or you encounter an error:
1. Log to \`workflow/errors/{role}.log\`
2. Set task \`status: blocked\` with explanation
3. Continue to next task — NEVER silently stop your loop

## Board Communication

Only CEO writes to \`board-questions/\`. Board answers in \`board-answers/\`.
Directives in \`board-answers/directive-*.md\` override all current work.
`;
}

export { generateProtocol };
