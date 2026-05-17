import { readdirSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

function buildDependencyGraph(workflowDir) {
  const tasks = [];
  const dirs = ['inbox-smart', 'inbox-smart-2', 'inbox-stupid', 'inbox-stupid-2', 'inbox-tester', 'inbox-devops', 'done'];

  for (const dir of dirs) {
    const fullDir = join(workflowDir, dir);
    if (!existsSync(fullDir)) continue;
    const files = readdirSync(fullDir).filter((f) => f.endsWith('.md'));
    for (const file of files) {
      const content = readFileSync(join(fullDir, file), 'utf8');
      const task = parseTask(content, dir);
      if (task) tasks.push(task);
    }
  }

  return tasks;
}

function parseTask(content, location) {
  const id = extractField(content, 'id');
  if (!id) return null;

  return {
    id,
    priority: extractField(content, 'priority') || 'P2',
    status: extractField(content, 'status') || 'pending',
    dependsOn: extractField(content, 'depends_on') || null,
    location,
    filesChanged: extractList(content, 'files_changed'),
  };
}

function findCriticalPath(tasks) {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const paths = [];

  for (const task of tasks) {
    if (task.status === 'done') continue;
    const path = traceDependencyChain(task.id, taskMap);
    paths.push(path);
  }

  return paths.sort((a, b) => b.length - a.length)[0] || [];
}

function traceDependencyChain(taskId, taskMap, visited = new Set()) {
  if (visited.has(taskId)) return []; // circular dependency guard
  visited.add(taskId);

  const task = taskMap.get(taskId);
  if (!task) return [taskId];

  if (!task.dependsOn) return [taskId];

  const upstream = traceDependencyChain(task.dependsOn, taskMap, visited);
  return [...upstream, taskId];
}

function detectBlockers(tasks) {
  const done = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));
  const blockers = [];

  for (const task of tasks) {
    if (task.status === 'done') continue;
    if (task.dependsOn && !done.has(task.dependsOn)) {
      const blocker = tasks.find((t) => t.id === task.dependsOn);
      blockers.push({
        blocked: task.id,
        blockedBy: task.dependsOn,
        blockerStatus: blocker ? blocker.status : 'missing',
      });
    }
  }

  return blockers;
}

function detectFileConflicts(tasks) {
  const inProgress = tasks.filter((t) => t.status === 'in-progress');
  const conflicts = [];

  for (let i = 0; i < inProgress.length; i++) {
    for (let j = i + 1; j < inProgress.length; j++) {
      const shared = inProgress[i].filesChanged.filter((f) =>
        inProgress[j].filesChanged.includes(f)
      );
      if (shared.length > 0) {
        conflicts.push({
          task1: inProgress[i].id,
          task2: inProgress[j].id,
          files: shared,
        });
      }
    }
  }

  return conflicts;
}

function renderDependencyGraph(tasks, color = '#a855f7') {
  const done = tasks.filter((t) => t.status === 'done');
  const active = tasks.filter((t) => t.status === 'in-progress');
  const pending = tasks.filter((t) => t.status === 'pending');
  const blocked = tasks.filter((t) => t.status === 'blocked');

  let output = chalk.bold('  Dependency Graph\n');
  output += chalk.dim('  ─────────────────────────────────────\n');

  // Show critical path
  const critPath = findCriticalPath(tasks);
  if (critPath.length > 1) {
    output += chalk.hex('#ef4444')('  Critical Path: ') + critPath.map((id) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return chalk.dim(id);
      if (task.status === 'done') return chalk.green(id);
      if (task.status === 'in-progress') return chalk.yellow(id);
      return chalk.white(id);
    }).join(chalk.dim(' → ')) + '\n\n';
  }

  // Show blockers
  const blockers = detectBlockers(tasks);
  if (blockers.length > 0) {
    output += chalk.hex('#f59e0b')('  Blocked:\n');
    for (const b of blockers) {
      output += `    ${chalk.red('⊘')} ${b.blocked} ← waiting on ${chalk.bold(b.blockedBy)} (${b.blockerStatus})\n`;
    }
    output += '\n';
  }

  // Show file conflicts
  const conflicts = detectFileConflicts(tasks);
  if (conflicts.length > 0) {
    output += chalk.hex('#ef4444')('  ⚠ File Conflicts:\n');
    for (const c of conflicts) {
      output += `    ${c.task1} ↔ ${c.task2}: ${c.files.join(', ')}\n`;
    }
    output += '\n';
  }

  // Task tree
  output += chalk.hex(color)('  Tasks:\n');

  const renderTask = (task, prefix = '  ') => {
    const icon = {
      done: chalk.green('✓'),
      'in-progress': chalk.yellow('◉'),
      pending: chalk.dim('○'),
      blocked: chalk.red('⊘'),
      cancelled: chalk.dim('✗'),
    }[task.status] || chalk.dim('?');

    const dep = task.dependsOn ? chalk.dim(` ← ${task.dependsOn}`) : '';
    return `${prefix}  ${icon} ${task.id} [${task.priority}]${dep}\n`;
  };

  for (const task of active) output += renderTask(task);
  for (const task of pending) output += renderTask(task);
  for (const task of blocked) output += renderTask(task);
  output += chalk.dim(`    ... and ${done.length} completed\n`);

  return output;
}

function extractField(content, field) {
  const match = content.match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
}

function extractList(content, field) {
  const match = content.match(new RegExp(`${field}:\\s*\\n((?:\\s+-\\s+.+\\n?)+)`, 'm'));
  if (!match) return [];
  return match[1].split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
}

export {
  buildDependencyGraph,
  findCriticalPath,
  detectBlockers,
  detectFileConflicts,
  renderDependencyGraph,
};
