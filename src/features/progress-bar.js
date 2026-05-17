import { readdirSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

function getProgress(workflowDir) {
  const done = countFiles(join(workflowDir, 'done'));
  const inboxes = ['inbox-smart', 'inbox-smart-2', 'inbox-stupid', 'inbox-stupid-2', 'inbox-tester', 'inbox-devops'];
  let pending = 0;
  let inProgress = 0;

  for (const inbox of inboxes) {
    const dir = join(workflowDir, inbox);
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
    for (const file of files) {
      try {
        const content = readFileSync(join(dir, file), 'utf8');
        if (content.includes('status: in-progress')) inProgress++;
        else pending++;
      } catch {
        pending++;
      }
    }
  }

  const issues = countFiles(join(workflowDir, 'issues'));
  const total = done + pending + inProgress;
  const phase = detectPhase(join(workflowDir, 'STATUS.md'));

  return { done, pending, inProgress, issues, total, phase };
}

function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).filter((f) => f.endsWith('.md')).length;
}

function detectPhase(statusPath) {
  if (!existsSync(statusPath)) return 'Unknown';
  const content = readFileSync(statusPath, 'utf8');
  const match = content.match(/Current Phase:\s*(.+)/);
  return match ? match[1].trim() : 'Unknown';
}

function renderProgressBar(progress, width = 40, color = '#a855f7') {
  const { done, total, inProgress, pending, issues, phase } = progress;
  const pct = total > 0 ? done / total : 0;
  const filled = Math.round(pct * width);
  const inProg = Math.min(Math.round((inProgress / Math.max(total, 1)) * width), width - filled);
  const empty = width - filled - inProg;

  const bar =
    chalk.hex(color)('█'.repeat(filled)) +
    chalk.hex('#f59e0b')('▓'.repeat(inProg)) +
    chalk.dim('░'.repeat(empty));

  const pctStr = chalk.bold(Math.round(pct * 100) + '%');
  const stats = chalk.dim(
    `${done}/${total} done | ${inProgress} active | ${pending} queued | ${issues} issues`
  );

  const eta = estimateETA(progress);

  return [
    `  ${bar} ${pctStr}`,
    `  ${stats}`,
    `  ${chalk.hex(color)('Phase:')} ${phase}${eta ? ` ${chalk.dim('| ETA ' + eta)}` : ''}`,
  ].join('\n');
}

function estimateETA(progress) {
  // Simple estimate: if we know average task time from done/ timestamps
  // For now, rough heuristic: ~3min per remaining task
  const remaining = progress.pending + progress.inProgress;
  if (remaining === 0) return null;
  const minutes = remaining * 3;
  if (minutes < 60) return `~${minutes}min`;
  return `~${Math.round(minutes / 60 * 10) / 10}h`;
}

function renderCompactProgress(progress, color = '#a855f7') {
  const { done, total, phase } = progress;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const width = 20;
  const filled = Math.round((pct / 100) * width);
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
  return chalk.hex(color)(`[${bar}]`) + chalk.bold(` ${pct}%`) + chalk.dim(` ${phase}`);
}

export { getProgress, renderProgressBar, renderCompactProgress, estimateETA };
