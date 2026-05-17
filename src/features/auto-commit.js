import { execSync } from 'child_process';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

function autoCommitTask(projectDir, taskFile) {
  const content = readFileSync(taskFile, 'utf8');

  const id = extractField(content, 'id');
  const objective = extractSection(content, 'Objective');
  const filesChanged = extractList(content, 'files_changed');

  if (!filesChanged.length) return null;

  // Stage only the files this task touched
  for (const file of filesChanged) {
    const fullPath = join(projectDir, file);
    if (existsSync(fullPath)) {
      try {
        execSync(`git add "${file}"`, { cwd: projectDir, stdio: 'pipe' });
      } catch {}
    }
  }

  // Check if there's anything staged
  try {
    const staged = execSync('git diff --cached --name-only', { cwd: projectDir, stdio: 'pipe' }).toString().trim();
    if (!staged) return null;
  } catch {
    return null;
  }

  const message = buildCommitMessage(id, objective, filesChanged);

  try {
    execSync(`git commit -m "${escapeForShell(message)}"`, {
      cwd: projectDir,
      stdio: 'pipe',
    });
    return { id, message, files: filesChanged };
  } catch (e) {
    return { id, error: e.message };
  }
}

function buildCommitMessage(taskId, objective, files) {
  const scope = inferScope(files);
  const type = inferType(objective);
  const shortObjective = objective.length > 60 ? objective.slice(0, 57) + '...' : objective;

  return `${type}(${scope}): ${shortObjective}\n\nTask: ${taskId}\nFiles: ${files.join(', ')}`;
}

function inferScope(files) {
  if (files.some((f) => f.includes('packages/'))) {
    const match = files[0].match(/packages\/([^/]+)/);
    return match ? match[1] : 'lib';
  }
  if (files.some((f) => f.includes('routes/'))) return 'api';
  if (files.some((f) => f.includes('components/'))) return 'ui';
  if (files.some((f) => f.includes('services/'))) return 'services';
  if (files.some((f) => f.match(/config|\.json$|\.yaml$/))) return 'config';
  if (files.some((f) => f.includes('test'))) return 'test';
  if (files.some((f) => f.includes('deploy') || f.includes('Dockerfile'))) return 'deploy';
  return 'core';
}

function inferType(objective) {
  const lower = objective.toLowerCase();
  if (lower.includes('fix') || lower.includes('bug') || lower.includes('issue')) return 'fix';
  if (lower.includes('add') || lower.includes('create') || lower.includes('build') || lower.includes('implement')) return 'feat';
  if (lower.includes('refactor') || lower.includes('clean')) return 'refactor';
  if (lower.includes('test')) return 'test';
  if (lower.includes('config') || lower.includes('setup') || lower.includes('scaffold')) return 'chore';
  if (lower.includes('deploy')) return 'deploy';
  return 'feat';
}

function extractField(content, field) {
  const match = content.match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return match ? match[1].trim() : '';
}

function extractSection(content, header) {
  const match = content.match(new RegExp(`## ${header}\\s*\\n([^#]+)`, 'm'));
  return match ? match[1].trim().split('\n')[0] : '';
}

function extractList(content, field) {
  const match = content.match(new RegExp(`${field}:\\s*\\n((?:\\s+-\\s+.+\\n?)+)`, 'm'));
  if (!match) return [];
  return match[1]
    .split('\n')
    .map((l) => l.replace(/^\s*-\s*/, '').trim())
    .filter(Boolean);
}

function escapeForShell(str) {
  return str.replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/`/g, '\\`');
}

function generateAutoCommitHook(projectDir) {
  return `#!/usr/bin/env bash
# Auto-commit hook — called by agents after task completion
# Usage: ./bin/auto-commit.sh <task-file-path>

TASK_FILE="$1"
if [ -z "$TASK_FILE" ]; then
  echo "Usage: $0 <path-to-completed-task.md>"
  exit 1
fi

# Extract files_changed from task YAML frontmatter
FILES=$(grep -A 100 "^files_changed:" "$TASK_FILE" | grep "^  -" | sed 's/^  - //')

if [ -z "$FILES" ]; then
  echo "No files_changed found in task"
  exit 0
fi

# Stage changed files
echo "$FILES" | while read -r file; do
  if [ -f "$file" ]; then
    git add "$file"
  fi
done

# Extract task ID and objective for commit message
TASK_ID=$(grep "^id:" "$TASK_FILE" | head -1 | sed 's/^id: //')
OBJECTIVE=$(grep -A1 "## Objective" "$TASK_FILE" | tail -1)

# Commit
git commit -m "$TASK_ID: $OBJECTIVE" 2>/dev/null || echo "Nothing to commit"
`;
}

export { autoCommitTask, buildCommitMessage, generateAutoCommitHook };
