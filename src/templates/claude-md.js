function generateClaudeMd(config) {
  const techContext = config.techStack.length
    ? `\n## Tech Stack\n${config.techStack.map((t) => `- ${t}`).join('\n')}\n`
    : '';

  return `# ${config.projectName}

## Project Description
${config.projectDescription}
${techContext}
## Multi-Agent Rules (ALL AGENTS READ THIS)

This project uses the Swarm multi-agent pattern. You are ONE agent in a team of ${config.agents.length}.

### Your Responsibilities
- Read \`roles/YOUR_ROLE.md\` for your specific job
- Read \`workflow/PROTOCOL.md\` for communication rules
- Stay in your lane — only modify files you OWN
- Write heartbeats every loop tick
- Log errors, never silently stall

### File Ownership
Each file has exactly ONE owner. Check your role file for what you own.
If you need a file you don't own, set your task to \`blocked\` and note why.

### Coordination
- Tasks arrive in your inbox as markdown files
- Complete tasks by writing code + moving task to done/
- The CEO is the only planner — don't self-assign work
- The Debugger is the only reviewer — don't skip review

### Code Standards
- No \`any\` types (TypeScript) except at system boundaries
- Named exports only
- Validate external input (Zod, joi, etc.)
- No secrets in code — use env vars
- Write complete files — no partial implementations or stubs

### Git
- Commit often with descriptive messages
- Never force push
- Branch name: \`swarm/${config.projectName}\`
`;
}

export { generateClaudeMd };
