import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

function generatePostMortem(workflowDir, projectName) {
  const doneTasks = readAllTasks(join(workflowDir, 'done'));
  const resolvedIssues = readAllIssues(join(workflowDir, 'issues-resolved'));
  const openIssues = readAllIssues(join(workflowDir, 'issues'));

  const timeline = buildTimeline(doneTasks);
  const agentStats = computeAgentStats(doneTasks);
  const issueStats = computeIssueStats(resolvedIssues, openIssues);
  const phaseBreakdown = computePhaseBreakdown(doneTasks);
  const leaderboard = buildLeaderboard(doneTasks, resolvedIssues);

  return `# Post-Mortem: ${projectName}
Generated: ${new Date().toISOString().split('T')[0]}

## Summary

- **Total tasks completed:** ${doneTasks.length}
- **Total issues filed:** ${resolvedIssues.length + openIssues.length}
- **Issues resolved:** ${resolvedIssues.length}
- **Issues still open:** ${openIssues.length}
- **Build duration:** ${timeline.duration || 'unknown'}
- **Estimated cost:** (see cost-log.jsonl)

## Timeline

| Time | Event |
|------|-------|
${timeline.events.map((e) => `| ${e.time} | ${e.event} |`).join('\n')}

## Agent Performance

| Agent | Tasks | Avg Time | Stalls | Issues Caused |
|-------|-------|----------|--------|---------------|
${Object.entries(agentStats)
  .map(
    ([agent, stats]) =>
      `| ${agent} | ${stats.tasks} | ${stats.avgTime} | ${stats.stalls} | ${stats.issuesCaused} |`
  )
  .join('\n')}

## Leaderboard

${leaderboard.map((entry, i) => `${i + 1}. **${entry.agent}** — ${entry.achievement}`).join('\n')}

## Issues Breakdown

| Severity | Count | Fixed | Open |
|----------|-------|-------|------|
| Critical | ${issueStats.critical.total} | ${issueStats.critical.fixed} | ${issueStats.critical.open} |
| Warning | ${issueStats.warning.total} | ${issueStats.warning.fixed} | ${issueStats.warning.open} |
| Nit | ${issueStats.nit.total} | ${issueStats.nit.fixed} | ${issueStats.nit.open} |

## What Worked

${inferWhatWorked(doneTasks, resolvedIssues, timeline)}

## What Didn't Work

${inferWhatDidntWork(doneTasks, openIssues, agentStats)}

## Recommendations for Next Time

${inferRecommendations(agentStats, issueStats, timeline)}
`;
}

function readAllTasks(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const content = readFileSync(join(dir, f), 'utf8');
      return {
        id: extractField(content, 'id') || f,
        priority: extractField(content, 'priority'),
        assignedAt: extractField(content, 'assigned_at'),
        completedAt: extractField(content, 'completed_at'),
        filesChanged: extractList(content, 'files_changed'),
        file: f,
      };
    });
}

function readAllIssues(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const content = readFileSync(join(dir, f), 'utf8');
      return {
        id: extractField(content, 'id') || f,
        severity: extractField(content, 'severity'),
        relatedTask: extractField(content, 'related_task'),
        file: f,
      };
    });
}

function buildTimeline(tasks) {
  const events = [];
  let earliest = Infinity;
  let latest = 0;

  for (const task of tasks) {
    if (task.assignedAt) {
      const ts = new Date(task.assignedAt).getTime();
      if (ts < earliest) earliest = ts;
      events.push({ time: formatTime(task.assignedAt), event: `${task.id} assigned` });
    }
    if (task.completedAt) {
      const ts = new Date(task.completedAt).getTime();
      if (ts > latest) latest = ts;
      events.push({ time: formatTime(task.completedAt), event: `${task.id} completed` });
    }
  }

  events.sort((a, b) => a.time.localeCompare(b.time));

  const duration =
    earliest < Infinity && latest > 0
      ? formatDuration(latest - earliest)
      : 'unknown';

  return { events: events.slice(0, 30), duration }; // Cap at 30 events
}

function computeAgentStats(tasks) {
  const stats = {};
  const agentFromId = (id) => {
    if (id.startsWith('TASK-S')) return 'smart-coder';
    if (id.startsWith('TASK-D')) return 'stupid-coder';
    if (id.startsWith('TASK-T')) return 'tester';
    if (id.startsWith('TASK-F')) return 'fix';
    if (id.startsWith('TASK-O')) return 'devops';
    return 'unknown';
  };

  for (const task of tasks) {
    const agent = agentFromId(task.id);
    if (!stats[agent]) stats[agent] = { tasks: 0, totalTime: 0, stalls: 0, issuesCaused: 0 };
    stats[agent].tasks++;

    if (task.assignedAt && task.completedAt) {
      const duration = new Date(task.completedAt).getTime() - new Date(task.assignedAt).getTime();
      stats[agent].totalTime += duration;
      if (duration > 600000) stats[agent].stalls++; // >10min = stall
    }
  }

  for (const [agent, s] of Object.entries(stats)) {
    s.avgTime = s.tasks > 0 ? formatDuration(s.totalTime / s.tasks) : 'n/a';
  }

  return stats;
}

function computeIssueStats(resolved, open) {
  const count = (list, severity) => list.filter((i) => i.severity === severity).length;
  return {
    critical: { total: count(resolved, 'critical') + count(open, 'critical'), fixed: count(resolved, 'critical'), open: count(open, 'critical') },
    warning: { total: count(resolved, 'warning') + count(open, 'warning'), fixed: count(resolved, 'warning'), open: count(open, 'warning') },
    nit: { total: count(resolved, 'nit') + count(open, 'nit'), fixed: count(resolved, 'nit'), open: count(open, 'nit') },
  };
}

function computePhaseBreakdown(tasks) {
  // Infer phases from task completion order
  return {};
}

function buildLeaderboard(tasks, issues) {
  const board = [];

  // Most tasks completed
  const taskCounts = {};
  for (const task of tasks) {
    const agent = task.id.startsWith('TASK-S') ? 'Smart Coder' : task.id.startsWith('TASK-D') ? 'Stupid Coder' : 'Other';
    taskCounts[agent] = (taskCounts[agent] || 0) + 1;
  }
  const topWorker = Object.entries(taskCounts).sort((a, b) => b[1] - a[1])[0];
  if (topWorker) board.push({ agent: topWorker[0], achievement: `Most tasks completed (${topWorker[1]})` });

  // Fastest task
  let fastest = { agent: '', time: Infinity };
  for (const task of tasks) {
    if (task.assignedAt && task.completedAt) {
      const d = new Date(task.completedAt).getTime() - new Date(task.assignedAt).getTime();
      if (d < fastest.time && d > 0) {
        fastest = { agent: task.id, time: d };
      }
    }
  }
  if (fastest.time < Infinity) {
    board.push({ agent: fastest.agent, achievement: `Fastest completion (${formatDuration(fastest.time)})` });
  }

  // Most bugs caught (debugger)
  if (issues.length > 0) {
    board.push({ agent: 'Debugger', achievement: `Found ${issues.length} bugs before they shipped` });
  }

  return board;
}

function inferWhatWorked(tasks, issues, timeline) {
  const points = [];
  if (tasks.length > 10) points.push('- High throughput: ' + tasks.length + ' tasks completed');
  if (issues.length > 0) points.push('- Code review caught ' + issues.length + ' issues before deploy');
  if (timeline.duration) points.push('- Build completed in ' + timeline.duration);
  if (points.length === 0) points.push('- Build completed successfully');
  return points.join('\n');
}

function inferWhatDidntWork(tasks, openIssues, agentStats) {
  const points = [];
  if (openIssues.length > 0) points.push('- ' + openIssues.length + ' issues remain unresolved');
  const stallAgents = Object.entries(agentStats).filter(([_, s]) => s.stalls > 0);
  if (stallAgents.length > 0) {
    points.push('- Agent stalls: ' + stallAgents.map(([a, s]) => `${a} (${s.stalls}x)`).join(', '));
  }
  if (points.length === 0) points.push('- No major issues identified');
  return points.join('\n');
}

function inferRecommendations(agentStats, issueStats, timeline) {
  const recs = [];
  if (issueStats.critical.total > 3) recs.push('- Consider adding a second debugger for critical-heavy builds');
  const stallTotal = Object.values(agentStats).reduce((sum, s) => sum + s.stalls, 0);
  if (stallTotal > 2) recs.push('- Reduce loop intervals or add watchdog auto-restart');
  recs.push('- Review task granularity — aim for 3-8 minute tasks');
  return recs.join('\n');
}

function extractField(content, field) {
  const match = content.match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return match ? match[1].trim() : '';
}

function extractList(content, field) {
  const match = content.match(new RegExp(`${field}:\\s*\\n((?:\\s+-\\s+.+\\n?)+)`, 'm'));
  if (!match) return [];
  return match[1].split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
}

function formatTime(isoString) {
  try {
    return new Date(isoString).toISOString().split('T')[1].slice(0, 5);
  } catch {
    return isoString;
  }
}

function formatDuration(ms) {
  if (ms < 60000) return Math.round(ms / 1000) + 's';
  if (ms < 3600000) return Math.round(ms / 60000) + 'min';
  return (ms / 3600000).toFixed(1) + 'h';
}

export { generatePostMortem };
