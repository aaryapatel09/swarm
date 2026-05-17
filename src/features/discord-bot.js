import { writeFileSync, readFileSync, existsSync, readdirSync, watch } from 'fs';
import { join } from 'path';

function generateDiscordBot(config) {
  return `// Swarm Discord Bot
// Bridges board-questions/ and board-answers/ to a Discord channel
// Install: npm install discord.js
// Run: DISCORD_TOKEN=xxx DISCORD_CHANNEL_ID=xxx node bin/discord-bot.js

import { Client, GatewayIntentBits, EmbedBuilder } from 'discord.js';
import { watch, readFileSync, writeFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';

const WORKFLOW_DIR = process.env.WORKFLOW_DIR || './workflow';
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;

if (!DISCORD_TOKEN || !CHANNEL_ID) {
  console.error('Set DISCORD_TOKEN and DISCORD_CHANNEL_ID env vars');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const answeredQuestions = new Set();
let channel = null;

client.once('ready', async () => {
  console.log(\`Discord bot connected as \${client.user.tag}\`);
  channel = await client.channels.fetch(CHANNEL_ID);

  // Watch for new board questions
  watchQuestions();

  // Send initial status
  await sendStatus();
});

function watchQuestions() {
  const questionsDir = join(WORKFLOW_DIR, 'board-questions');

  // Poll every 30 seconds for new questions
  setInterval(() => {
    if (!existsSync(questionsDir)) return;
    const files = readdirSync(questionsDir).filter(f => f.endsWith('.md'));

    for (const file of files) {
      const id = file.replace('.md', '');
      if (answeredQuestions.has(id)) continue;

      // Check if already answered
      const answerId = id.replace('q-', 'a-');
      const answerPath = join(WORKFLOW_DIR, 'board-answers', answerId + '.md');
      if (existsSync(answerPath)) {
        answeredQuestions.add(id);
        continue;
      }

      // Post to Discord
      const content = readFileSync(join(questionsDir, file), 'utf8');
      postQuestion(id, content);
      answeredQuestions.add(id); // Mark as posted (not answered yet)
    }
  }, 30000);
}

async function postQuestion(id, content) {
  const embed = new EmbedBuilder()
    .setColor(0xa855f7)
    .setTitle(\`🐝 Board Question: \${id}\`)
    .setDescription(extractSection(content, 'Question') || content.slice(0, 500))
    .addFields(
      { name: 'Recommendation', value: extractSection(content, 'Recommendation') || 'None provided', inline: false },
      { name: 'How to answer', value: \`Reply to this message with your answer. Start with \\\`!answer \${id}\\\`\`, inline: false }
    )
    .setTimestamp()
    .setFooter({ text: 'Swarm Board' });

  await channel.send({ embeds: [embed] });
}

// Listen for answers from Discord
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (message.channel.id !== CHANNEL_ID) return;

  // Handle !answer command
  if (message.content.startsWith('!answer ')) {
    const parts = message.content.match(/^!answer (q-\\d+)\\s+(.+)$/s);
    if (!parts) {
      await message.reply('Format: \`!answer q-001 Your answer here\`');
      return;
    }

    const [_, questionId, answer] = parts;
    const answerId = questionId.replace('q-', 'a-');
    const answerPath = join(WORKFLOW_DIR, 'board-answers', answerId + '.md');

    const answerContent = \`---
id: \${answerId}
answered_at: \${new Date().toISOString()}
from: discord-\${message.author.username}
---

## Answer
\${answer}
\`;

    writeFileSync(answerPath, answerContent);
    await message.reply(\`✅ Answer saved to \${answerId}.md — CEO will pick it up on next tick.\`);
    return;
  }

  // Handle !directive command
  if (message.content.startsWith('!directive ')) {
    const body = message.content.replace('!directive ', '');
    const dirId = 'directive-' + String(Date.now()).slice(-4);
    const dirPath = join(WORKFLOW_DIR, 'board-answers', dirId + '.md');

    const dirContent = \`---
id: \${dirId}
from: discord-\${message.author.username}
priority: max
issued_at: \${new Date().toISOString()}
---

## Directive
\${body}
\`;

    writeFileSync(dirPath, dirContent);
    await message.reply(\`⚡ Directive \${dirId} issued — CEO will pivot on next tick.\`);
    return;
  }

  // Handle !status command
  if (message.content === '!status') {
    await sendStatus();
    return;
  }

  // Handle !kill command
  if (message.content.startsWith('!kill ')) {
    const taskId = message.content.replace('!kill ', '').trim();
    await message.reply(\`🛑 To kill \${taskId}, use: \\\`!directive Cancel \${taskId} — reason: [your reason]\\\`\`);
    return;
  }
});

async function sendStatus() {
  const statusPath = join(WORKFLOW_DIR, 'STATUS.md');
  if (!existsSync(statusPath)) {
    await channel.send('No STATUS.md found yet — swarm may not be running.');
    return;
  }

  const status = readFileSync(statusPath, 'utf8');
  const phase = status.match(/Current Phase:\\s*(.+)/)?.[1] || 'Unknown';
  const lastUpdated = status.match(/Last Updated:\\s*(.+)/)?.[1] || 'Unknown';

  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle('📊 Swarm Status')
    .setDescription(\`**Phase:** \${phase}\\n**Last Updated:** \${lastUpdated}\`)
    .setTimestamp();

  await channel.send({ embeds: [embed] });
}

function extractSection(content, header) {
  const match = content.match(new RegExp(\`## \${header}\\\\s*\\\\n([^#]+)\`, 'm'));
  return match ? match[1].trim() : null;
}

client.login(DISCORD_TOKEN);

// --- Discord Bot Commands Reference ---
// !answer q-001 Your answer here    — Answer a board question
// !directive Pivot to X             — Force a CEO pivot
// !status                            — Get current build status
// !kill TASK-S03                     — Get instructions to kill a task
`;
}

function generateDiscordBotPackageJson() {
  return JSON.stringify(
    {
      name: 'swarm-discord-bot',
      type: 'module',
      dependencies: {
        'discord.js': '^14.14.1',
      },
      scripts: {
        start: 'node discord-bot.js',
      },
    },
    null,
    2
  );
}

function generateDiscordSetupInstructions() {
  return `# Discord Bot Setup

## 1. Create a Discord Bot

1. Go to https://discord.com/developers/applications
2. Click "New Application" → name it "Swarm Bot"
3. Go to Bot tab → click "Add Bot"
4. Copy the token (you'll need it)
5. Enable MESSAGE CONTENT INTENT under Privileged Gateway Intents

## 2. Invite to Your Server

Go to OAuth2 → URL Generator:
- Scopes: \`bot\`
- Bot Permissions: \`Send Messages\`, \`Read Message History\`, \`Embed Links\`

Use the generated URL to invite the bot.

## 3. Get Channel ID

Right-click the channel you want → Copy Channel ID
(Enable Developer Mode in Discord settings if you don't see this)

## 4. Run the Bot

\`\`\`bash
cd bin/
npm install
DISCORD_TOKEN=your-token DISCORD_CHANNEL_ID=your-channel-id node discord-bot.js
\`\`\`

## Commands

| Command | What it does |
|---------|-------------|
| \`!answer q-001 Yes, go ahead\` | Answer a board question |
| \`!directive Pivot to Costco theme\` | Force CEO to pivot |
| \`!status\` | Show current build status |
| \`!kill TASK-S03\` | Get instructions to cancel a task |
`;
}

export { generateDiscordBot, generateDiscordBotPackageJson, generateDiscordSetupInstructions };
