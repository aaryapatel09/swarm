import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

const PRICING = {
  'opus': { input: 15.0 / 1_000_000, output: 75.0 / 1_000_000 },
  'sonnet': { input: 3.0 / 1_000_000, output: 15.0 / 1_000_000 },
  'haiku': { input: 0.25 / 1_000_000, output: 1.25 / 1_000_000 },
};

const MODEL_MAP = {
  ceo: 'opus',
  'smart-coder': 'opus',
  'smart-coder-1': 'opus',
  'smart-coder-2': 'opus',
  'stupid-coder': 'sonnet',
  'stupid-coder-1': 'sonnet',
  'stupid-coder-2': 'sonnet',
  debugger: 'opus',
  tester: 'opus',
  devops: 'sonnet',
  'board-ai': 'sonnet',
  'ceo-coder': 'opus',
};

function initCostTracker(workflowDir) {
  const costFile = join(workflowDir, 'cost-log.jsonl');
  if (!existsSync(costFile)) {
    writeFileSync(costFile, '');
  }
  return costFile;
}

function logTokenUsage(costFile, agent, inputTokens, outputTokens) {
  const model = MODEL_MAP[agent] || 'opus';
  const pricing = PRICING[model];
  const cost = inputTokens * pricing.input + outputTokens * pricing.output;

  const entry = {
    ts: new Date().toISOString(),
    agent,
    model,
    inputTokens,
    outputTokens,
    cost,
  };

  appendFileSync(costFile, JSON.stringify(entry) + '\n');
  return cost;
}

function estimateTaskCost(agent, taskComplexity = 'medium') {
  const model = MODEL_MAP[agent] || 'opus';
  const pricing = PRICING[model];

  const tokenEstimates = {
    simple: { input: 2000, output: 1500 },
    medium: { input: 5000, output: 4000 },
    complex: { input: 12000, output: 10000 },
  };

  const est = tokenEstimates[taskComplexity] || tokenEstimates.medium;
  return est.input * pricing.input + est.output * pricing.output;
}

function getTotalCost(costFile) {
  if (!existsSync(costFile)) return { total: 0, byAgent: {}, byModel: {} };

  const lines = readFileSync(costFile, 'utf8').trim().split('\n').filter(Boolean);
  let total = 0;
  const byAgent = {};
  const byModel = {};

  for (const line of lines) {
    try {
      const entry = JSON.parse(line);
      total += entry.cost;
      byAgent[entry.agent] = (byAgent[entry.agent] || 0) + entry.cost;
      byModel[entry.model] = (byModel[entry.model] || 0) + entry.cost;
    } catch {}
  }

  return { total, byAgent, byModel };
}

function renderCostSummary(costFile, budgetLimit = null) {
  const { total, byAgent, byModel } = getTotalCost(costFile);

  let output = chalk.bold('  Cost Summary\n');
  output += chalk.dim('  ─────────────────────────────\n');
  output += `  Total: ${chalk.green('$' + total.toFixed(4))}\n`;

  if (budgetLimit) {
    const pct = (total / budgetLimit) * 100;
    const color = pct > 80 ? '#ef4444' : pct > 50 ? '#f59e0b' : '#22c55e';
    output += `  Budget: ${chalk.hex(color)('$' + total.toFixed(2) + ' / $' + budgetLimit.toFixed(2))} (${Math.round(pct)}%)\n`;
  }

  output += '\n  By Agent:\n';
  for (const [agent, cost] of Object.entries(byAgent).sort((a, b) => b[1] - a[1])) {
    output += `    ${agent.padEnd(16)} $${cost.toFixed(4)}\n`;
  }

  output += '\n  By Model:\n';
  for (const [model, cost] of Object.entries(byModel)) {
    output += `    ${model.padEnd(10)} $${cost.toFixed(4)}\n`;
  }

  return output;
}

function estimateFullBuildCost(agents, taskCount) {
  let total = 0;
  const tasksPerAgent = Math.ceil(taskCount / agents.filter((a) => a.includes('coder')).length || 1);

  for (const agent of agents) {
    if (agent === 'ceo') {
      total += estimateTaskCost(agent, 'simple') * taskCount; // CEO touches every task lightly
    } else if (agent.includes('smart')) {
      total += estimateTaskCost(agent, 'complex') * tasksPerAgent;
    } else if (agent.includes('stupid')) {
      total += estimateTaskCost(agent, 'simple') * tasksPerAgent;
    } else if (agent === 'debugger') {
      total += estimateTaskCost(agent, 'medium') * taskCount;
    } else if (agent === 'tester') {
      total += estimateTaskCost(agent, 'medium') * Math.ceil(taskCount * 0.5);
    }
  }

  return total;
}

export {
  initCostTracker,
  logTokenUsage,
  estimateTaskCost,
  getTotalCost,
  renderCostSummary,
  estimateFullBuildCost,
  PRICING,
  MODEL_MAP,
};
