import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';
import { getProgress } from './progress-bar.js';

function canResume(projectDir) {
  const rcPath = join(projectDir, '.swarmrc.json');
  const workflowDir = join(projectDir, 'workflow');
  return existsSync(rcPath) && existsSync(workflowDir);
}

function getResumeState(projectDir) {
  const rcPath = join(projectDir, '.swarmrc.json');
  const workflowDir = join(projectDir, 'workflow');

  const config = JSON.parse(readFileSync(rcPath, 'utf8'));
  const progress = getProgress(workflowDir);

  // Find stalled agents
  const stalledAgents = detectStalledAgents(join(workflowDir, 'heartbeats'));

  // Find in-progress tasks (may need re-assignment)
  const inProgressTasks = findInProgressTasks(workflowDir);

  // Find unresolved issues
  const openIssues = countFiles(join(workflowDir, 'issues'));

  // Check if there was a crash (in-progress tasks with no heartbeat)
  const crashedTasks = inProgressTasks.filter((t) =>
    stalledAgents.some((a) => getAgentForInbox(t.location) === a.agent)
  );

  return {
    config,
    progress,
    stalledAgents,
    inProgressTasks,
    crashedTasks,
    openIssues,
    lastActivity: getLastActivity(workflowDir),
  };
}

function renderResumePrompt(state) {
  let output = '';

  output += chalk.bold('\n  Previous Swarm Session Found\n');
  output += chalk.dim('  ─────────────────────────────────────\n');
  output += `  Project: ${chalk.bold(state.config.projectName)}\n`;
  output += `  Progress: ${state.progress.done}/${state.progress.total} tasks done\n`;
  output += `  Phase: ${state.progress.phase}\n`;
  output += `  Last activity: ${state.lastActivity}\n`;
  output += '\n';

  if (state.crashedTasks.length > 0) {
    output += chalk.yellow(`  ⚠ ${state.crashedTasks.length} task(s) were in-progress when session ended:\n`);
    for (const task of state.crashedTasks) {
      output += chalk.dim(`    • ${task.id} (${task.location})\n`);
    }
    output += '\n';
  }

  if (state.stalledAgents.length > 0) {
    output += chalk.red(`  ❌ ${state.stalledAgents.length} agent(s) were stalled:\n`);
    for (const agent of state.stalledAgents) {
      output += chalk.dim(`    • ${agent.agent} (last seen ${agent.age}s ago)\n`);
    }
    output += '\n';
  }

  if (state.openIssues > 0) {
    output += chalk.hex('#f59e0b')(`  🐛 ${state.openIssues} unresolved issue(s)\n\n`);
  }

  return output;
}

function prepareResume(projectDir) {
  const workflowDir = join(projectDir, 'workflow');

  // Reset in-progress tasks back to pending (they were interrupted)
  const inProgressTasks = findInProgressTasks(workflowDir);
  for (const task of inProgressTasks) {
    const taskPath = join(workflowDir, task.location, task.file);
    if (!existsSync(taskPath)) continue;

    let content = readFileSync(taskPath, 'utf8');
    content = content.replace(/status:\s*in-progress/, 'status: pending');
    writeFileSync(taskPath, content);
  }

  // Clear stale locks
  const lockDir = join(workflowDir, 'locks');
  if (existsSync(lockDir)) {
    const locks = readdirSync(lockDir).filter((f) => f.endsWith('.lock'));
    for (const lock of locks) {
      const { unlinkSync } = require('fs');
      unlinkSync(join(lockDir, lock));
    }
  }

  // Clear heartbeats (fresh start)
  const heartbeatDir = join(workflowDir, 'heartbeats');
  if (existsSync(heartbeatDir)) {
    const logs = readdirSync(heartbeatDir).filter((f) => f.endsWith('.log'));
    for (const log of logs) {
      writeFileSync(join(heartbeatDir, log), '');
    }
  }

  // Update STATUS.md with resume note
  const statusPath = join(workflowDir, 'STATUS.md');
  if (existsSync(statusPath)) {
    let status = readFileSync(statusPath, 'utf8');
    const now = new Date().toISOString().split('.')[0] + 'Z';
    status = status.replace(/Last Updated:.*/, `Last Updated: ${now} (RESUMED)`);
    writeFileSync(statusPath, status);
  }

  return {
    resetTasks: inProgressTasks.length,
    clearedLocks: true,
  };
}

function detectStalledAgents(heartbeatsDir) {
  if (!existsSync(heartbeatsDir)) return [];

  const stalled = [];
  const files = readdirSync(heartbeatsDir).filter((f) => f.endsWith('.log'));

  for (const file of files) {
    const fullPath = join(heartbeatsDir, file);
    const content = readFileSync(fullPath, 'utf8').trim();
    if (!content) continue;

    const lastLine = content.split('\n').pop();
    const tsMatch = lastLine.match(/^(\d{4}-\d{2}-\d{2}T[\d:]+Z?)/);
    if (tsMatch) {
      const age = Math.round((Date.now() - new Date(tsMatch[1]).getTime()) / 1000);
      if (age > 180) {
        stalled.push({ agent: file.replace('.log', ''), age, lastLine });
      }
    }
  }

  return stalled;
}

function findInProgressTasks(workflowDir) {
  const tasks = [];
  const inboxes = readdirSync(workflowDir).filter((d) => d.startsWith('inbox-'));

  for (const inbox of inboxes) {
    const dir = join(workflowDir, inbox);
    const files = readdirSync(dir).filter((f) => f.endsWith('.md'));

    for (const file of files) {
      const content = readFileSync(join(dir, file), 'utf8');
      if (content.includes('status: in-progress')) {
        const id = content.match(/^id:\s*(.+)$/m)?.[1]?.trim() || file;
        tasks.push({ id, file, location: inbox });
      }
    }
  }

  return tasks;
}

function getLastActivity(workflowDir) {
  const doneDir = join(workflowDir, 'done');
  if (!existsSync(doneDir)) return 'unknown';

  const files = readdirSync(doneDir).filter((f) => f.endsWith('.md'));
  let latest = 0;

  for (const file of files) {
    const content = readFileSync(join(doneDir, file), 'utf8');
    const match = content.match(/completed_at:\s*(.+)/);
    if (match) {
      const ts = new Date(match[1].trim()).getTime();
      if (ts > latest) latest = ts;
    }
  }

  if (latest === 0) return 'unknown';
  const age = Math.round((Date.now() - latest) / 60000);
  if (age < 60) return `${age} minutes ago`;
  if (age < 1440) return `${Math.round(age / 60)} hours ago`;
  return `${Math.round(age / 1440)} days ago`;
}

function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).filter((f) => f.endsWith('.md')).length;
}

function getAgentForInbox(inbox) {
  const map = {
    'inbox-smart': 'smart-coder',
    'inbox-smart-2': 'smart-coder-2',
    'inbox-stupid': 'stupid-coder',
    'inbox-stupid-2': 'stupid-coder-2',
    'inbox-tester': 'tester',
    'inbox-devops': 'devops',
  };
  return map[inbox] || 'unknown';
}

export { canResume, getResumeState, renderResumePrompt, prepareResume };
