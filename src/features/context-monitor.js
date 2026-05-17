import { existsSync, readFileSync, readdirSync, appendFileSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

// Claude Code context window limits (approximate)
const CONTEXT_LIMITS = {
  opus: 200000,
  sonnet: 200000,
  haiku: 200000,
};

// Rough token estimation: ~4 chars per token for English/code
const CHARS_PER_TOKEN = 4;

function estimateAgentContext(workflowDir, agent) {
  const stats = {
    agent,
    roleFileTokens: 0,
    protocolTokens: 0,
    claudeMdTokens: 0,
    taskTokens: 0,
    codeTokens: 0,
    conversationTokens: 0,
    totalEstimate: 0,
  };

  // Role file size
  const roleFile = getRoleFilePath(workflowDir, agent);
  if (roleFile && existsSync(roleFile)) {
    stats.roleFileTokens = estimateTokens(readFileSync(roleFile, 'utf8'));
  }

  // Protocol
  const protocolPath = join(workflowDir, 'PROTOCOL.md');
  if (existsSync(protocolPath)) {
    stats.protocolTokens = estimateTokens(readFileSync(protocolPath, 'utf8'));
  }

  // CLAUDE.md
  const claudePath = join(workflowDir, '..', 'CLAUDE.md');
  if (existsSync(claudePath)) {
    stats.claudeMdTokens = estimateTokens(readFileSync(claudePath, 'utf8'));
  }

  // Estimate task processing (each task read + code written)
  const inbox = getInboxDir(workflowDir, agent);
  if (inbox && existsSync(inbox)) {
    const tasks = readdirSync(inbox).filter((f) => f.endsWith('.md'));
    for (const task of tasks) {
      stats.taskTokens += estimateTokens(readFileSync(join(inbox, task), 'utf8'));
    }
  }

  // Estimate conversation growth per tick
  // Each tick: ~500 tokens (tool calls, responses, file reads)
  // After N ticks: N * 500 + code written
  stats.conversationTokens = estimateConversationGrowth(workflowDir, agent);

  stats.totalEstimate =
    stats.roleFileTokens +
    stats.protocolTokens +
    stats.claudeMdTokens +
    stats.taskTokens +
    stats.conversationTokens;

  return stats;
}

function estimateConversationGrowth(workflowDir, agent) {
  // Check heartbeat to estimate number of ticks elapsed
  const heartbeatPath = join(workflowDir, 'heartbeats', agent + '.log');
  if (!existsSync(heartbeatPath)) return 5000; // Base estimate

  const lines = readFileSync(heartbeatPath, 'utf8').trim().split('\n').filter(Boolean);
  const tickCount = lines.length;

  // Each tick uses approximately:
  // - 200 tokens: system overhead (loop prompt, tool calls)
  // - 500 tokens: reading inbox/done files
  // - 2000 tokens: reading/writing code (per task completed)
  // - Conversation history grows by ~800 tokens per tick
  const tokensPerTick = 800;
  return tickCount * tokensPerTick + 5000; // Base context + accumulated
}

function getContextHealth(stats) {
  const model = getModelForAgent(stats.agent);
  const limit = CONTEXT_LIMITS[model] || 200000;
  const usage = stats.totalEstimate / limit;

  if (usage > 0.85) return { status: 'critical', usage, recommendation: 'restart' };
  if (usage > 0.65) return { status: 'warning', usage, recommendation: 'monitor' };
  return { status: 'healthy', usage, recommendation: 'none' };
}

function shouldRestart(workflowDir, agent) {
  const stats = estimateAgentContext(workflowDir, agent);
  const health = getContextHealth(stats);
  return health.status === 'critical';
}

function generateRestartPrompt(workflowDir, agent) {
  // When an agent needs restart, generate a summary prompt that preserves state
  const heartbeatPath = join(workflowDir, 'heartbeats', agent + '.log');
  const inbox = getInboxDir(workflowDir, agent);

  let summary = `You are resuming as ${agent}. Your previous session hit context limits.\n\n`;
  summary += `Current state:\n`;

  // Pending tasks
  if (inbox && existsSync(inbox)) {
    const tasks = readdirSync(inbox).filter((f) => f.endsWith('.md'));
    summary += `- ${tasks.length} tasks in your inbox\n`;
    for (const task of tasks.slice(0, 5)) {
      const content = readFileSync(join(inbox, task), 'utf8');
      const id = content.match(/^id:\s*(.+)$/m)?.[1] || task;
      const status = content.match(/^status:\s*(.+)$/m)?.[1] || 'unknown';
      summary += `  - ${id}: ${status}\n`;
    }
  }

  // Recent completions
  const doneDir = join(workflowDir, 'done');
  if (existsSync(doneDir)) {
    const doneTasks = readdirSync(doneDir).filter((f) => f.endsWith('.md'));
    summary += `- ${doneTasks.length} tasks completed total\n`;
  }

  summary += `\nResume your role. Read roles/ file if needed. Continue with /loop.\n`;
  return summary;
}

function renderContextStatus(workflowDir, agents) {
  let output = chalk.bold('  Context Window Monitor\n');
  output += chalk.dim('  ─────────────────────────────────────\n');

  for (const agent of agents) {
    const stats = estimateAgentContext(workflowDir, agent);
    const health = getContextHealth(stats);
    const model = getModelForAgent(agent);
    const limit = CONTEXT_LIMITS[model] || 200000;
    const pct = Math.round(health.usage * 100);

    const icon = {
      healthy: chalk.green('●'),
      warning: chalk.yellow('●'),
      critical: chalk.red('●'),
    }[health.status];

    const bar = renderMiniBar(health.usage, 15);
    const tokens = chalk.dim(`~${Math.round(stats.totalEstimate / 1000)}k/${Math.round(limit / 1000)}k`);

    output += `  ${icon} ${agent.padEnd(16)} ${bar} ${tokens}\n`;

    if (health.status === 'critical') {
      output += chalk.red(`    ↳ RESTART RECOMMENDED — context nearly full\n`);
    }
  }

  return output;
}

function renderMiniBar(usage, width) {
  const filled = Math.round(usage * width);
  const empty = width - filled;
  const color = usage > 0.85 ? '#ef4444' : usage > 0.65 ? '#f59e0b' : '#22c55e';
  return chalk.hex(color)('█'.repeat(filled)) + chalk.dim('░'.repeat(empty));
}

function estimateTokens(text) {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function getRoleFilePath(workflowDir, agent) {
  const map = {
    'ceo': 'CEO.md',
    'smart-coder': 'SMART_CODER.md',
    'smart-coder-2': 'SMART_CODER_2.md',
    'stupid-coder': 'STUPID_CODER.md',
    'stupid-coder-2': 'STUPID_CODER_2.md',
    'debugger': 'DEBUGGER.md',
    'tester': 'TESTER.md',
    'devops': 'DEVOPS.md',
    'board-ai': 'BOARD_MEMBER.md',
  };
  const filename = map[agent];
  if (!filename) return null;
  return join(workflowDir, '..', 'roles', filename);
}

function getInboxDir(workflowDir, agent) {
  const map = {
    'smart-coder': 'inbox-smart',
    'smart-coder-2': 'inbox-smart-2',
    'stupid-coder': 'inbox-stupid',
    'stupid-coder-2': 'inbox-stupid-2',
    'tester': 'inbox-tester',
    'devops': 'inbox-devops',
  };
  const dir = map[agent];
  return dir ? join(workflowDir, dir) : null;
}

function getModelForAgent(agent) {
  const map = {
    'ceo': 'opus',
    'smart-coder': 'opus',
    'smart-coder-2': 'opus',
    'stupid-coder': 'sonnet',
    'stupid-coder-2': 'sonnet',
    'debugger': 'opus',
    'tester': 'opus',
    'devops': 'sonnet',
    'board-ai': 'sonnet',
  };
  return map[agent] || 'opus';
}

export {
  estimateAgentContext,
  getContextHealth,
  shouldRestart,
  generateRestartPrompt,
  renderContextStatus,
};
