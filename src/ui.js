import chalk from 'chalk';
import gradient from 'gradient-string';
import figlet from 'figlet';
import boxen from 'boxen';

const THEMES = {
  purple: {
    primary: '#a855f7',
    secondary: '#7c3aed',
    accent: '#c084fc',
    gradient: ['#7c3aed', '#a855f7', '#c084fc'],
    tmux: 'colour135',
    name: 'purple',
  },
  blue: {
    primary: '#3b82f6',
    secondary: '#1d4ed8',
    accent: '#93c5fd',
    gradient: ['#1d4ed8', '#3b82f6', '#93c5fd'],
    tmux: 'colour39',
    name: 'blue',
  },
  green: {
    primary: '#22c55e',
    secondary: '#16a34a',
    accent: '#86efac',
    gradient: ['#16a34a', '#22c55e', '#86efac'],
    tmux: 'colour42',
    name: 'green',
  },
  pink: {
    primary: '#ec4899',
    secondary: '#db2777',
    accent: '#f9a8d4',
    gradient: ['#db2777', '#ec4899', '#f9a8d4'],
    tmux: 'colour198',
    name: 'pink',
  },
  orange: {
    primary: '#f97316',
    secondary: '#ea580c',
    accent: '#fdba74',
    gradient: ['#ea580c', '#f97316', '#fdba74'],
    tmux: 'colour208',
    name: 'orange',
  },
  cyan: {
    primary: '#06b6d4',
    secondary: '#0891b2',
    accent: '#67e8f9',
    gradient: ['#0891b2', '#06b6d4', '#67e8f9'],
    tmux: 'colour51',
    name: 'cyan',
  },
};

function printBanner() {
  console.log('');
  const banner = figlet.textSync('SWARM', {
    font: 'ANSI Shadow',
    horizontalLayout: 'fitted',
  });
  const colored = gradient(['#7c3aed', '#ec4899', '#f97316']).multiline(banner);
  console.log(colored);
  console.log('');
  console.log(
    boxen(chalk.dim('multi-agent claude orchestrator') + '\n' + chalk.dim('one command. many minds. your vision.'), {
      padding: { left: 2, right: 2, top: 0, bottom: 0 },
      borderStyle: 'round',
      borderColor: '#a855f7',
      textAlignment: 'center',
    })
  );
  console.log('');
}

function printSection(title, theme) {
  const t = THEMES[theme] || THEMES.purple;
  const grad = gradient(t.gradient);
  console.log('');
  console.log(grad(`  --- ${title} ---`));
  console.log('');
}

function printSuccess(message, theme) {
  const t = THEMES[theme] || THEMES.purple;
  console.log(chalk.hex(t.primary)('  ✓ ') + chalk.white(message));
}

function printInfo(message, theme) {
  const t = THEMES[theme] || THEMES.purple;
  console.log(chalk.hex(t.accent)('  → ') + chalk.dim(message));
}

function printAgent(role, model, interval, theme) {
  const t = THEMES[theme] || THEMES.purple;
  const roleColored = chalk.hex(t.primary).bold(role.padEnd(14));
  const modelColored = chalk.hex(t.accent)(model.padEnd(10));
  const intervalColored = chalk.dim(`/loop ${interval}s`);
  console.log(`    ${roleColored} ${modelColored} ${intervalColored}`);
}

export { THEMES, printBanner, printSection, printSuccess, printInfo, printAgent };
