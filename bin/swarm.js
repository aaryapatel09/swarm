#!/usr/bin/env node

import { wizard } from '../src/wizard.js';
import { scaffold } from '../src/scaffold.js';
import { launch } from '../src/launcher.js';
import { printBanner } from '../src/ui.js';

async function main() {
  printBanner();

  const config = await wizard();
  const projectPath = await scaffold(config);
  await launch(projectPath, config);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
