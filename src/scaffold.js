import { mkdirSync, writeFileSync } from 'fs';
import { resolve, join } from 'path';
import ora from 'ora';
import chalk from 'chalk';
import { THEMES, printSuccess, printInfo } from './ui.js';
import { generateRoleFile } from './roles.js';
import { generateProtocol } from './templates/protocol.js';
import { generateClaudeMd } from './templates/claude-md.js';
import { generateStatusMd } from './templates/status-md.js';
import { generateWatchdog } from './templates/watchdog.js';
import { generateLauncherScript } from './templates/launcher-script.js';

async function scaffold(config) {
  const theme = THEMES[config.color] || THEMES.purple;
  const projectPath = resolve(config.projectDir);
  const spinner = ora({
    text: chalk.hex(theme.accent)('Scaffolding your swarm...'),
    color: 'magenta',
  }).start();

  // Create directory structure
  const dirs = [
    '',
    'workflow',
    'workflow/inbox-smart',
    'workflow/inbox-stupid',
    'workflow/inbox-stupid-2',
    'workflow/inbox-debug',
    'workflow/inbox-tester',
    'workflow/inbox-devops',
    'workflow/done',
    'workflow/done-archive',
    'workflow/issues',
    'workflow/issues-resolved',
    'workflow/issues-deferred',
    'workflow/board-questions',
    'workflow/board-answers',
    'workflow/directives',
    'workflow/heartbeats',
    'workflow/locks',
    'workflow/errors',
    'roles',
    'bin',
  ];

  for (const dir of dirs) {
    mkdirSync(join(projectPath, dir), { recursive: true });
  }
  spinner.text = chalk.hex(theme.accent)('Directories created...');

  // Generate role files based on selected team size
  const roleFiles = generateAllRoles(config);
  for (const [filename, content] of Object.entries(roleFiles)) {
    writeFileSync(join(projectPath, 'roles', filename), content);
  }
  spinner.text = chalk.hex(theme.accent)('Role files written...');

  // Generate protocol
  writeFileSync(join(projectPath, 'workflow', 'PROTOCOL.md'), generateProtocol(config));

  // Generate CLAUDE.md
  writeFileSync(join(projectPath, 'CLAUDE.md'), generateClaudeMd(config));

  // Generate STATUS.md
  writeFileSync(join(projectPath, 'workflow', 'STATUS.md'), generateStatusMd(config));

  // Generate watchdog script
  if (config.features.includes('watchdog')) {
    writeFileSync(join(projectPath, 'bin', 'watchdog.sh'), generateWatchdog(config));
  }

  // Generate the tmux launcher
  writeFileSync(join(projectPath, 'bin', 'launch.sh'), generateLauncherScript(config));

  // Make scripts executable
  const { chmodSync } = await import('fs');
  try {
    chmodSync(join(projectPath, 'bin', 'launch.sh'), '755');
    if (config.features.includes('watchdog')) {
      chmodSync(join(projectPath, 'bin', 'watchdog.sh'), '755');
    }
  } catch {}

  // Generate .gitignore
  writeFileSync(
    join(projectPath, '.gitignore'),
    [
      'node_modules/',
      '.env',
      '.env.local',
      'workflow/heartbeats/*.log',
      'workflow/locks/*',
      'workflow/errors/*',
      'workflow/done-archive/*',
      '.DS_Store',
      '',
    ].join('\n')
  );

  // Generate swarm config file (for re-launches)
  writeFileSync(join(projectPath, '.swarmrc.json'), JSON.stringify(config, null, 2) + '\n');

  spinner.succeed(chalk.hex(theme.primary)('Swarm scaffolded!'));
  console.log('');
  printSuccess(`Project created at ${chalk.bold(projectPath)}`, config.color);
  printSuccess(`${Object.keys(roleFiles).length} role files generated`, config.color);
  printSuccess(`Workflow bus ready (workflow/)`, config.color);
  if (config.features.includes('watchdog')) {
    printSuccess(`Watchdog script at bin/watchdog.sh`, config.color);
  }
  printInfo(`Launch with: ${chalk.bold(`cd ${projectPath} && ./bin/launch.sh`)}`, config.color);
  console.log('');

  return projectPath;
}

function generateAllRoles(config) {
  const roles = {};
  const agentList = config.agents;

  if (agentList.includes('ceo') || agentList.includes('ceo-coder')) {
    roles['CEO.md'] = generateRoleFile('ceo', config);
  }
  if (agentList.includes('smart-coder') || agentList.includes('smart-coder-1')) {
    roles['SMART_CODER.md'] = generateRoleFile('smart-coder', config);
  }
  if (agentList.includes('smart-coder-2')) {
    roles['SMART_CODER_2.md'] = generateRoleFile('smart-coder-2', config);
  }
  if (agentList.includes('stupid-coder') || agentList.includes('stupid-coder-1')) {
    roles['STUPID_CODER.md'] = generateRoleFile('stupid-coder', config);
  }
  if (agentList.includes('stupid-coder-2')) {
    roles['STUPID_CODER_2.md'] = generateRoleFile('stupid-coder-2', config);
  }
  if (agentList.includes('debugger')) {
    roles['DEBUGGER.md'] = generateRoleFile('debugger', config);
  }
  if (agentList.includes('tester')) {
    roles['TESTER.md'] = generateRoleFile('tester', config);
  }
  if (agentList.includes('devops')) {
    roles['DEVOPS.md'] = generateRoleFile('devops', config);
  }
  if (agentList.includes('board-ai')) {
    roles['BOARD_MEMBER.md'] = generateRoleFile('board-ai', config);
  }
  if (agentList.includes('ceo-coder')) {
    roles['CEO_CODER.md'] = generateRoleFile('ceo-coder', config);
  }

  return roles;
}

export { scaffold };
