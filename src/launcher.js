import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import ora from 'ora';
import chalk from 'chalk';
import { THEMES, printSuccess, printInfo, printAgent } from './ui.js';

async function launch(projectPath, config) {
  const theme = THEMES[config.color] || THEMES.purple;

  console.log('');
  console.log(chalk.hex(theme.primary).bold('  Launching your swarm...'));
  console.log('');

  // Show the team roster
  const modelMap = {
    ceo: 'Opus',
    'smart-coder': 'Opus',
    'smart-coder-1': 'Opus',
    'smart-coder-2': 'Opus',
    'stupid-coder': 'Sonnet',
    'stupid-coder-1': 'Sonnet',
    'stupid-coder-2': 'Sonnet',
    debugger: 'Opus',
    tester: 'Opus',
    devops: 'Sonnet',
    'board-ai': 'Sonnet',
    'ceo-coder': 'Opus',
  };

  const loopMap = {
    ceo: 60,
    'smart-coder': 45,
    'smart-coder-1': 45,
    'smart-coder-2': 45,
    'stupid-coder': 30,
    'stupid-coder-1': 30,
    'stupid-coder-2': 30,
    debugger: 90,
    tester: 60,
    devops: 90,
    'board-ai': 120,
    'ceo-coder': 45,
  };

  console.log(chalk.dim('    Role           Model      Interval'));
  console.log(chalk.dim('    ─────────────────────────────────────'));
  for (const agent of config.agents) {
    const name = agent.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    printAgent(name, modelMap[agent] || 'Opus', loopMap[agent] || 60, config.color);
  }
  printAgent('Control Pane', 'You', '--', config.color);
  console.log('');

  // Check for tmux
  try {
    execSync('which tmux', { stdio: 'pipe' });
  } catch {
    console.log(chalk.red('  Error: tmux not found.'));
    console.log(chalk.dim('  Install with: brew install tmux'));
    console.log('');
    console.log(chalk.dim('  Alternatively, run the launch script manually:'));
    printInfo(`cd ${projectPath} && ./bin/launch.sh`, config.color);
    return;
  }

  // Check for claude + verify auth
  try {
    execSync('which claude', { stdio: 'pipe' });
  } catch {
    console.log(chalk.red('  Error: claude CLI not found.'));
    console.log(chalk.dim('  Install from: https://claude.ai/code'));
    return;
  }

  const authSpinner = ora(chalk.hex(theme.accent)('Verifying Claude account...')).start();
  try {
    const authOutput = execSync('claude --version 2>&1', { stdio: 'pipe', timeout: 10000 }).toString().trim();
    authSpinner.succeed(chalk.hex(theme.primary)(`Claude CLI found: ${chalk.dim(authOutput)}`));
  } catch {
    authSpinner.warn(chalk.yellow('Could not verify Claude version — make sure you are logged in'));
    console.log(chalk.dim('  Run: claude /login'));
    console.log('');
  }

  const launchScript = join(projectPath, 'bin', 'launch.sh');
  if (!existsSync(launchScript)) {
    console.log(chalk.red('  Error: launch.sh not found at ' + launchScript));
    return;
  }

  // Init git if not already
  try {
    execSync('git rev-parse --git-dir', { cwd: projectPath, stdio: 'pipe' });
  } catch {
    const spinner = ora(chalk.dim('Initializing git...')).start();
    execSync('git init', { cwd: projectPath, stdio: 'pipe' });
    execSync('git add -A && git commit -m "swarm: initial scaffold"', {
      cwd: projectPath,
      stdio: 'pipe',
    });
    spinner.succeed(chalk.dim('Git initialized'));
  }

  console.log(
    chalk.hex(theme.primary).bold('  ┌─────────────────────────────────────────┐')
  );
  console.log(
    chalk.hex(theme.primary).bold('  │  Ready to launch. Attaching to tmux...  │')
  );
  console.log(
    chalk.hex(theme.primary).bold('  └─────────────────────────────────────────┘')
  );
  console.log('');
  console.log(chalk.dim('  Tips:'));
  console.log(chalk.dim('  • Ctrl+B then D to detach from tmux'));
  console.log(chalk.dim('  • Ctrl+B then arrow keys to switch panes'));
  console.log(chalk.dim('  • Ctrl+B then Z to zoom a pane fullscreen'));
  console.log(chalk.dim(`  • tmux kill-session -t swarm-${config.projectName.replace(/[^a-z0-9]/gi, '-').toLowerCase()} to stop all`));
  console.log('');

  // Launch!
  try {
    execSync(`bash ${launchScript}`, {
      cwd: projectPath,
      stdio: 'inherit',
    });
  } catch (err) {
    // tmux attach exits with non-zero when detached, that's fine
    if (err.status !== 0) {
      console.log('');
      printSuccess('Swarm session created. Reattach with:', config.color);
      printInfo(
        `tmux attach -t swarm-${config.projectName.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
        config.color
      );
    }
  }
}

export { launch };
