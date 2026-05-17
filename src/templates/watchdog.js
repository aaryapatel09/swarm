function generateWatchdog(config) {
  const agents = config.agents.filter((a) => a !== 'board-ai');
  const roleLogNames = agents.map((a) => a.replace(/-/g, '-'));

  return `#!/usr/bin/env bash
# Swarm Watchdog — monitors agent heartbeats and barks on stalls
# Generated for: ${config.projectName}
# Run in a separate terminal: ./bin/watchdog.sh

set -e

STALL_THRESHOLD=180  # seconds before an agent is considered stalled
CHECK_INTERVAL=30    # how often to check
WORKFLOW_DIR="./workflow"

# Colors
RED='\\033[0;31m'
GREEN='\\033[0;32m'
YELLOW='\\033[1;33m'
CYAN='\\033[0;36m'
NC='\\033[0m'
BOLD='\\033[1m'

clear
echo -e "\${CYAN}\${BOLD}"
echo "  ╔═══════════════════════════════════╗"
echo "  ║     SWARM WATCHDOG  [active]      ║"
echo "  ╚═══════════════════════════════════╝"
echo -e "\${NC}"
echo ""
echo "  Monitoring ${agents.length} agents (stall threshold: \${STALL_THRESHOLD}s)"
echo "  Press Ctrl+C to stop"
echo ""
echo "  ─────────────────────────────────────"

AGENTS=(${roleLogNames.map((a) => `"${a}"`).join(' ')})

check_agent() {
  local role="\$1"
  local log_file="\${WORKFLOW_DIR}/heartbeats/\${role}.log"

  if [ ! -f "\$log_file" ]; then
    echo -e "  \${YELLOW}⏳\${NC} \${role}: no heartbeat file yet"
    return
  fi

  local last_modified
  if [[ "$OSTYPE" == "darwin"* ]]; then
    last_modified=\$(stat -f %m "\$log_file" 2>/dev/null || echo 0)
  else
    last_modified=\$(stat -c %Y "\$log_file" 2>/dev/null || echo 0)
  fi

  local now=\$(date +%s)
  local age=\$((now - last_modified))

  if [ \$age -gt \$STALL_THRESHOLD ]; then
    echo -e "  \${RED}❌ STALLED\${NC} \${role} — last heartbeat \${age}s ago"
    printf '\\a'  # terminal bell
  elif [ \$age -gt \$((STALL_THRESHOLD / 2)) ]; then
    echo -e "  \${YELLOW}⚠️  SLOW\${NC}   \${role} — last heartbeat \${age}s ago"
  else
    echo -e "  \${GREEN}✓  alive\${NC}  \${role} — \${age}s ago"
  fi
}

check_issues() {
  local issue_count=\$(ls -1 "\${WORKFLOW_DIR}/issues/" 2>/dev/null | wc -l | tr -d ' ')
  if [ "\$issue_count" -gt 0 ]; then
    echo -e "  \${RED}🐛 \${issue_count} open issue(s)\${NC} in workflow/issues/"
  fi
}

check_tasks() {
  local pending=0
  for inbox in "\${WORKFLOW_DIR}"/inbox-*/; do
    if [ -d "\$inbox" ]; then
      local count=\$(ls -1 "\$inbox" 2>/dev/null | wc -l | tr -d ' ')
      pending=\$((pending + count))
    fi
  done
  local done_count=\$(ls -1 "\${WORKFLOW_DIR}/done/" 2>/dev/null | wc -l | tr -d ' ')
  echo -e "  \${CYAN}📋\${NC} Tasks: \${pending} pending | \${done_count} done"
}

while true; do
  echo ""
  echo -e "  \${BOLD}[\$(date '+%H:%M:%S')]\${NC} Health Check"
  echo "  ─────────────────────────────────────"

  for agent in "\${AGENTS[@]}"; do
    check_agent "\$agent"
  done

  echo ""
  check_tasks
  check_issues
  echo "  ─────────────────────────────────────"

  sleep \$CHECK_INTERVAL
done
`;
}

export { generateWatchdog };
