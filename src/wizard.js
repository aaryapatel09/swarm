import inquirer from 'inquirer';
import chalk from 'chalk';
import gradient from 'gradient-string';
import boxen from 'boxen';
import { THEMES, printSection, printInfo } from './ui.js';

const COMPANY_SIZES = {
  solo: {
    label: 'Solo Founder',
    description: '1 agent does everything (good for small scripts/fixes)',
    agents: ['ceo-coder'],
    count: 1,
  },
  startup: {
    label: 'Startup',
    description: '3 agents — CEO + Coder + Debugger',
    agents: ['ceo', 'smart-coder', 'debugger'],
    count: 3,
  },
  'small-team': {
    label: 'Small Team',
    description: '5 agents — CEO, Smart Coder, Stupid Coder, Debugger, Tester',
    agents: ['ceo', 'smart-coder', 'stupid-coder', 'debugger', 'tester'],
    count: 5,
  },
  growth: {
    label: 'Growth Stage',
    description: '7 agents — adds a 2nd Stupid Coder + Board AI',
    agents: ['ceo', 'smart-coder', 'stupid-coder-1', 'stupid-coder-2', 'debugger', 'tester', 'board-ai'],
    count: 7,
  },
  enterprise: {
    label: 'Enterprise',
    description: '9 agents — 2 Smart, 2 Stupid, Debugger, Tester, DevOps, Board AI',
    agents: [
      'ceo',
      'smart-coder-1',
      'smart-coder-2',
      'stupid-coder-1',
      'stupid-coder-2',
      'debugger',
      'tester',
      'devops',
      'board-ai',
    ],
    count: 9,
  },
};

const INTERACTIVITY_MODES = {
  autopilot: {
    label: 'Autopilot',
    description: "Let it cook. Agents run fully autonomous — you only get pinged for credentials & pivots.",
    permissions: 'dangerously-skip',
    humanRole: 'minimal',
  },
  supervised: {
    label: 'Supervised',
    description: "You watch the dashboard and drop directives when needed. Agents handle the rest.",
    permissions: 'allow-lists',
    humanRole: 'strategic',
  },
  collaborative: {
    label: 'Collaborative',
    description: "You approve major decisions. Good for learning the system or sensitive repos.",
    permissions: 'selective-approve',
    humanRole: 'active',
  },
  micromanage: {
    label: 'Micromanage',
    description: "Approve every action. Maximum control, minimum speed. Use for the first run only.",
    permissions: 'default',
    humanRole: 'constant',
  },
};

async function wizard() {
  const answers = {};

  // --- Question 1: Color ---
  printSection('VIBES CHECK', 'purple');

  const { color } = await inquirer.prompt([
    {
      type: 'list',
      name: 'color',
      message: chalk.bold("What's your color?"),
      choices: Object.entries(THEMES).map(([key, theme]) => ({
        name: chalk.hex(theme.primary)(`  ■ `) + chalk.hex(theme.primary)(key),
        value: key,
      })),
      prefix: chalk.hex('#a855f7')('  ?'),
    },
  ]);
  answers.color = color;
  const theme = THEMES[color];
  const grad = gradient(theme.gradient);

  // --- Question 2: Project Name ---
  const { projectName } = await inquirer.prompt([
    {
      type: 'input',
      name: 'projectName',
      message: chalk.bold('What are we building?') + chalk.dim(' (project name)'),
      default: 'my-project',
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.projectName = projectName;

  // --- Question 3: Project Description ---
  const { projectDescription } = await inquirer.prompt([
    {
      type: 'input',
      name: 'projectDescription',
      message: chalk.bold('Describe it in one sentence:'),
      default: 'A cool thing that does cool stuff',
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.projectDescription = projectDescription;

  // --- Question 4: Where to put it ---
  const { projectDir } = await inquirer.prompt([
    {
      type: 'input',
      name: 'projectDir',
      message: chalk.bold('Where should the project live?') + chalk.dim(' (path)'),
      default: `./${projectName}`,
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.projectDir = projectDir;

  // --- Question 5: Company Size ---
  printSection('TEAM SIZE', color);
  console.log(chalk.dim('    How many AI agents should work on this?\n'));

  const { companySize } = await inquirer.prompt([
    {
      type: 'list',
      name: 'companySize',
      message: chalk.bold('Pick your team:'),
      choices: Object.entries(COMPANY_SIZES).map(([key, size]) => ({
        name:
          chalk.hex(theme.primary).bold(`  ${size.label.padEnd(16)}`) +
          chalk.dim(` (${size.count} agents) `) +
          chalk.dim(`— ${size.description}`),
        value: key,
      })),
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.companySize = companySize;
  answers.agents = COMPANY_SIZES[companySize].agents;

  // --- Question 6: Interactivity ---
  printSection('YOUR INVOLVEMENT', color);
  console.log(chalk.dim('    How hands-on do you want to be?\n'));

  const { interactivity } = await inquirer.prompt([
    {
      type: 'list',
      name: 'interactivity',
      message: chalk.bold('Choose your style:'),
      choices: Object.entries(INTERACTIVITY_MODES).map(([key, mode]) => ({
        name:
          chalk.hex(theme.primary).bold(`  ${mode.label.padEnd(16)}`) + chalk.dim(`— ${mode.description}`),
        value: key,
      })),
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.interactivity = interactivity;
  answers.permissions = INTERACTIVITY_MODES[interactivity].permissions;
  answers.humanRole = INTERACTIVITY_MODES[interactivity].humanRole;

  // --- Question 7: Monitor layout ---
  printSection('SCREEN SETUP', color);

  const { layout } = await inquirer.prompt([
    {
      type: 'list',
      name: 'layout',
      message: chalk.bold('Terminal layout:'),
      choices: [
        {
          name: chalk.hex(theme.primary)('  Grid') + chalk.dim('        — equal panes in a grid (best for 4-9 agents)'),
          value: 'grid',
        },
        {
          name:
            chalk.hex(theme.primary)('  Dashboard') +
            chalk.dim('   — large control pane on bottom, agents on top'),
          value: 'dashboard',
        },
        {
          name:
            chalk.hex(theme.primary)('  Stacked') +
            chalk.dim('     — vertical stack (good for ultrawide monitors)'),
          value: 'stacked',
        },
        {
          name: chalk.hex(theme.primary)('  Minimal') + chalk.dim('     — just the control pane, agents run hidden'),
          value: 'minimal',
        },
      ],
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.layout = layout;

  // --- Question 8: Tech stack (helps with templates) ---
  printSection('TECH STACK', color);

  const { techStack } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'techStack',
      message: chalk.bold('What are we working with?') + chalk.dim(' (select all that apply)'),
      choices: [
        { name: 'TypeScript / Node.js', value: 'typescript', checked: true },
        { name: 'React / Next.js', value: 'react' },
        { name: 'Python', value: 'python' },
        { name: 'Go', value: 'go' },
        { name: 'Rust', value: 'rust' },
        { name: 'Mobile (React Native / Swift / Kotlin)', value: 'mobile' },
        { name: 'Infrastructure (Docker, K8s, Terraform)', value: 'infra' },
        { name: 'Other', value: 'other' },
      ],
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.techStack = techStack;

  // --- Question 9: Extra features ---
  const { features } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'features',
      message: chalk.bold('Extra features:'),
      choices: [
        { name: 'Watchdog (auto-restart stalled agents)', value: 'watchdog', checked: true },
        { name: 'Git auto-commit on task completion', value: 'git-autocommit', checked: true },
        { name: 'Discord bot (board Q&A via Discord)', value: 'discord' },
        { name: 'Cost tracker (estimate $/token spend)', value: 'cost-tracker', checked: true },
        { name: 'Context window monitor', value: 'context-monitor', checked: true },
        { name: 'Post-mortem report on completion', value: 'post-mortem', checked: true },
        { name: 'Auto-generate phase plan with AI', value: 'ai-plan', checked: true },
        { name: 'Notification sounds on events', value: 'sounds' },
      ],
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);
  answers.features = features;

  // --- Summary ---
  printSection('READY TO SWARM', color);

  console.log(
    boxen(
      grad.multiline(
        `  Project:  ${projectName}\n` +
          `  Team:     ${COMPANY_SIZES[companySize].label} (${COMPANY_SIZES[companySize].count} agents)\n` +
          `  Mode:     ${INTERACTIVITY_MODES[interactivity].label}\n` +
          `  Layout:   ${layout}\n` +
          `  Color:    ${color}\n`
      ),
      {
        padding: { left: 1, right: 1, top: 1, bottom: 1 },
        borderStyle: 'round',
        borderColor: theme.primary,
        title: chalk.hex(theme.primary).bold(' your swarm '),
        titleAlignment: 'center',
      }
    )
  );

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: chalk.bold('Launch the swarm?'),
      default: true,
      prefix: chalk.hex(theme.primary)('  ?'),
    },
  ]);

  if (!confirm) {
    console.log(chalk.dim('\n  Maybe next time.\n'));
    process.exit(0);
  }

  return answers;
}

export { wizard, COMPANY_SIZES, INTERACTIVITY_MODES };
