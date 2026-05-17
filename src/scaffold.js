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
import { generateDiscordBot, generateDiscordBotPackageJson, generateDiscordSetupInstructions } from './features/discord-bot.js';
import { generateAutoCommitHook } from './features/auto-commit.js';
import { applyPersonality } from './features/personalities.js';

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

  // Generate auto-commit hook
  if (config.features.includes('git-autocommit')) {
    writeFileSync(join(projectPath, 'bin', 'auto-commit.sh'), generateAutoCommitHook(projectPath));
  }

  // Generate Discord bot
  if (config.features.includes('discord')) {
    mkdirSync(join(projectPath, 'bin', 'discord'), { recursive: true });
    writeFileSync(join(projectPath, 'bin', 'discord', 'bot.js'), generateDiscordBot(config));
    writeFileSync(join(projectPath, 'bin', 'discord', 'package.json'), generateDiscordBotPackageJson());
    writeFileSync(join(projectPath, 'bin', 'discord', 'SETUP.md'), generateDiscordSetupInstructions());
  }

  // Make scripts executable
  const { chmodSync } = await import('fs');
  try {
    chmodSync(join(projectPath, 'bin', 'launch.sh'), '755');
    if (config.features.includes('watchdog')) {
      chmodSync(join(projectPath, 'bin', 'watchdog.sh'), '755');
    }
    if (config.features.includes('git-autocommit')) {
      chmodSync(join(projectPath, 'bin', 'auto-commit.sh'), '755');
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
  printSuccess(`${Object.keys(roleFiles).length} role files generated (with personalities)`, config.color);
  printSuccess(`Workflow bus ready (workflow/)`, config.color);
  if (config.features.includes('watchdog')) {
    printSuccess(`Watchdog script at bin/watchdog.sh`, config.color);
  }
  if (config.features.includes('discord')) {
    printSuccess(`Discord bot at bin/discord/ (see SETUP.md)`, config.color);
  }
  if (config.features.includes('git-autocommit')) {
    printSuccess(`Auto-commit hook at bin/auto-commit.sh`, config.color);
  }
  printInfo(`Launch with: ${chalk.bold(`cd ${projectPath} && ./bin/launch.sh`)}`, config.color);
  console.log('');

  return projectPath;
}

function generateAllRoles(config) {
  const roles = {};
  const agentList = config.agents;

  const roleMap = [
    [['ceo', 'ceo-coder'], 'CEO.md', 'ceo'],
    [['smart-coder', 'smart-coder-1'], 'SMART_CODER.md', 'smart-coder'],
    [['smart-coder-2'], 'SMART_CODER_2.md', 'smart-coder-2'],
    [['stupid-coder', 'stupid-coder-1'], 'STUPID_CODER.md', 'stupid-coder'],
    [['stupid-coder-2'], 'STUPID_CODER_2.md', 'stupid-coder-2'],
    [['debugger'], 'DEBUGGER.md', 'debugger'],
    [['tester'], 'TESTER.md', 'tester'],
    [['devops'], 'DEVOPS.md', 'devops'],
    [['board-ai'], 'BOARD_MEMBER.md', 'board-ai'],
    [['ceo-coder'], 'CEO_CODER.md', 'ceo-coder'],
  ];

  for (const [triggers, filename, roleKey] of roleMap) {
    if (triggers.some((t) => agentList.includes(t))) {
      let content = generateRoleFile(roleKey, config);
      // Apply personality traits to role file
      content = applyPersonality(content, roleKey);
      roles[filename] = content;
    }
  }

  return roles;
}

export { scaffold };
