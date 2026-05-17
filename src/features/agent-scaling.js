import { execSync } from 'child_process';
import { readdirSync, writeFileSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

function detectBottleneck(workflowDir) {
  const inboxes = {
    'inbox-smart': 'smart-coder',
    'inbox-stupid': 'stupid-coder',
    'inbox-tester': 'tester',
    'inbox-devops': 'devops',
  };

  const loads = {};
  for (const [dir, role] of Object.entries(inboxes)) {
    const fullDir = join(workflowDir, dir);
    if (!existsSync(fullDir)) continue;
    const tasks = readdirSync(fullDir).filter((f) => f.endsWith('.md'));
    loads[role] = tasks.length;
  }

  // Find most overloaded inbox
  const maxLoad = Math.max(...Object.values(loads), 0);
  if (maxLoad < 3) return null; // No bottleneck if < 3 pending tasks

  const bottleneck = Object.entries(loads).find(([_, count]) => count === maxLoad);
  return bottleneck ? { role: bottleneck[0], pendingTasks: bottleneck[1] } : null;
}

function shouldScale(workflowDir, heartbeatsDir) {
  const bottleneck = detectBottleneck(workflowDir);
  if (!bottleneck) return null;

  // Check if current agent is stalled
  const heartbeatFile = join(heartbeatsDir, bottleneck.role + '.log');
  if (!existsSync(heartbeatFile)) return { ...bottleneck, reason: 'no-heartbeat' };

  const stat = getFileMtime(heartbeatFile);
  const ageSeconds = (Date.now() - stat) / 1000;

  if (ageSeconds > 180 && bottleneck.pendingTasks >= 3) {
    return { ...bottleneck, reason: 'stalled-with-backlog', stalledFor: Math.round(ageSeconds) };
  }

  if (bottleneck.pendingTasks >= 5) {
    return { ...bottleneck, reason: 'overloaded', stalledFor: 0 };
  }

  return null;
}

function scaleAgent(sessionName, role, projectDir, config) {
  const paneId = getNextPaneId(sessionName);
  const newRole = role + '-scaled';
  const inbox = getInboxForRole(role);
  const permFlag = config.permissions === 'dangerously-skip' ? ' --dangerously-skip-permissions' : '';

  // Create new tmux pane
  try {
    execSync(`tmux split-window -t "${sessionName}" -h -c "${projectDir}"`, { stdio: 'pipe' });
    execSync(
      `tmux send-keys -t "${sessionName}" "claude${permFlag}" Enter`,
      { stdio: 'pipe' }
    );

    // Wait for claude to start
    execSync('sleep 3');

    const initPrompt = `You are a SCALED ${role.replace(/-/g, ' ')} for this project. Read CLAUDE.md, workflow/PROTOCOL.md, and roles/${getRoleFile(role)}. You share the inbox workflow/${inbox}/ with the primary ${role}. Pick tasks the primary hasn't claimed (status: pending only). Run /loop 45`;

    execSync(
      `tmux send-keys -t "${sessionName}" '${initPrompt.replace(/'/g, "'\\''")}' Enter`,
      { stdio: 'pipe' }
    );

    return { success: true, newRole, paneId };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function generateScalingConfig(workflowDir) {
  return {
    maxAgentsPerRole: 3,
    scaleUpThreshold: 5,    // pending tasks to trigger scale-up
    scaleDownThreshold: 0,  // pending tasks to trigger scale-down
    cooldownSeconds: 300,   // min time between scaling events
    lastScaleEvent: null,
  };
}

function renderScalingStatus(workflowDir) {
  const bottleneck = detectBottleneck(workflowDir);
  if (!bottleneck) {
    return chalk.green('  ⚖  Load balanced — no scaling needed');
  }

  return [
    chalk.yellow(`  ⚠  Bottleneck detected: ${chalk.bold(bottleneck.role)}`),
    chalk.dim(`     ${bottleneck.pendingTasks} tasks queued — consider scaling`),
  ].join('\n');
}

function getNextPaneId(sessionName) {
  try {
    const output = execSync(`tmux list-panes -t "${sessionName}" -F "#{pane_index}"`, { stdio: 'pipe' });
    const panes = output.toString().trim().split('\n');
    return panes.length;
  } catch {
    return 0;
  }
}

function getInboxForRole(role) {
  const map = {
    'smart-coder': 'inbox-smart',
    'stupid-coder': 'inbox-stupid',
    'tester': 'inbox-tester',
    'devops': 'inbox-devops',
  };
  return map[role] || 'inbox-smart';
}

function getRoleFile(role) {
  const map = {
    'smart-coder': 'SMART_CODER.md',
    'stupid-coder': 'STUPID_CODER.md',
    'tester': 'TESTER.md',
    'devops': 'DEVOPS.md',
  };
  return map[role] || 'SMART_CODER.md';
}

function getFileMtime(filepath) {
  try {
    const stat = execSync(`stat -f %m "${filepath}" 2>/dev/null || stat -c %Y "${filepath}" 2>/dev/null`, { stdio: 'pipe' });
    return parseInt(stat.toString().trim()) * 1000;
  } catch {
    return 0;
  }
}

export { detectBottleneck, shouldScale, scaleAgent, generateScalingConfig, renderScalingStatus };
