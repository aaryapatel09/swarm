import { existsSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

function acquireLock(workflowDir, filePath, agentRole, taskId) {
  const lockDir = join(workflowDir, 'locks');
  const lockName = filePath.replace(/\//g, '--') + '.lock';
  const lockFile = join(lockDir, lockName);

  if (existsSync(lockFile)) {
    const existing = readFileSync(lockFile, 'utf8').trim();
    const [owner, ownerTask, timestamp] = existing.split(' | ');

    // Check if lock is stale (> 10 minutes)
    const lockAge = Date.now() - new Date(timestamp).getTime();
    if (lockAge > 600_000) {
      // Stale lock — steal it
      writeLock(lockFile, agentRole, taskId);
      return { acquired: true, stole: true, previousOwner: owner };
    }

    return { acquired: false, owner, ownerTask, lockAge: Math.round(lockAge / 1000) };
  }

  writeLock(lockFile, agentRole, taskId);
  return { acquired: true, stole: false };
}

function releaseLock(workflowDir, filePath) {
  const lockDir = join(workflowDir, 'locks');
  const lockName = filePath.replace(/\//g, '--') + '.lock';
  const lockFile = join(lockDir, lockName);

  if (existsSync(lockFile)) {
    unlinkSync(lockFile);
    return true;
  }
  return false;
}

function releaseAllLocks(workflowDir, agentRole) {
  const lockDir = join(workflowDir, 'locks');
  if (!existsSync(lockDir)) return 0;

  let released = 0;
  const files = readdirSync(lockDir).filter((f) => f.endsWith('.lock'));

  for (const file of files) {
    const content = readFileSync(join(lockDir, file), 'utf8');
    if (content.startsWith(agentRole + ' |')) {
      unlinkSync(join(lockDir, file));
      released++;
    }
  }

  return released;
}

function checkConflicts(workflowDir, filesToWrite) {
  const lockDir = join(workflowDir, 'locks');
  if (!existsSync(lockDir)) return [];

  const conflicts = [];
  const locks = readdirSync(lockDir).filter((f) => f.endsWith('.lock'));

  for (const fileToWrite of filesToWrite) {
    const lockName = fileToWrite.replace(/\//g, '--') + '.lock';
    if (locks.includes(lockName)) {
      const content = readFileSync(join(lockDir, lockName), 'utf8').trim();
      const [owner, task, timestamp] = content.split(' | ');
      conflicts.push({ file: fileToWrite, lockedBy: owner, task, since: timestamp });
    }
  }

  return conflicts;
}

function resolveConflict(workflowDir, conflict, strategy = 'queue') {
  switch (strategy) {
    case 'queue':
      return queueBehindLock(workflowDir, conflict);
    case 'steal':
      return stealLock(workflowDir, conflict);
    case 'abort':
      return { action: 'abort', reason: `${conflict.file} locked by ${conflict.lockedBy}` };
    default:
      return queueBehindLock(workflowDir, conflict);
  }
}

function queueBehindLock(workflowDir, conflict) {
  const queueDir = join(workflowDir, 'locks', 'queue');
  if (!existsSync(queueDir)) {
    const { mkdirSync } = require('fs');
    mkdirSync(queueDir, { recursive: true });
  }

  const queueFile = join(queueDir, conflict.file.replace(/\//g, '--') + '.queue');
  const entry = `${new Date().toISOString()} | waiting for ${conflict.lockedBy} to release ${conflict.file}\n`;

  const { appendFileSync } = require('fs');
  appendFileSync(queueFile, entry);

  return { action: 'queued', file: conflict.file, behind: conflict.lockedBy };
}

function stealLock(workflowDir, conflict) {
  const lockDir = join(workflowDir, 'locks');
  const lockName = conflict.file.replace(/\//g, '--') + '.lock';
  const lockFile = join(lockDir, lockName);

  // Log the steal
  const stealLog = join(workflowDir, 'errors', 'lock-steals.log');
  const entry = `${new Date().toISOString()} | stole lock on ${conflict.file} from ${conflict.lockedBy}\n`;
  const { appendFileSync } = require('fs');
  appendFileSync(stealLog, entry);

  return { action: 'stolen', file: conflict.file, from: conflict.lockedBy };
}

function getActiveLocks(workflowDir) {
  const lockDir = join(workflowDir, 'locks');
  if (!existsSync(lockDir)) return [];

  return readdirSync(lockDir)
    .filter((f) => f.endsWith('.lock'))
    .map((f) => {
      const content = readFileSync(join(lockDir, f), 'utf8').trim();
      const [owner, task, timestamp] = content.split(' | ');
      const filePath = f.replace(/--/g, '/').replace('.lock', '');
      const age = Math.round((Date.now() - new Date(timestamp).getTime()) / 1000);
      return { file: filePath, owner, task, age };
    });
}

function renderLockStatus(workflowDir) {
  const locks = getActiveLocks(workflowDir);
  if (locks.length === 0) return chalk.green('  🔓 No active file locks');

  let output = chalk.bold(`  🔒 ${locks.length} active lock(s)\n`);
  for (const lock of locks) {
    const ageStr = lock.age > 300 ? chalk.red(`${lock.age}s`) : chalk.dim(`${lock.age}s`);
    output += `    ${chalk.dim(lock.file)} ← ${lock.owner} (${ageStr})\n`;
  }
  return output;
}

function writeLock(lockFile, role, taskId) {
  writeFileSync(lockFile, `${role} | ${taskId} | ${new Date().toISOString()}`);
}

export {
  acquireLock,
  releaseLock,
  releaseAllLocks,
  checkConflicts,
  resolveConflict,
  getActiveLocks,
  renderLockStatus,
};
