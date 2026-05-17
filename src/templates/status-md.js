function generateStatusMd(config) {
  const now = new Date().toISOString().split('.')[0] + 'Z';

  return `# ${config.projectName} — Build Status

## Current Phase: Phase 0 — Bootstrap
## Gate: Agents initialized, first tasks assigned
## Last Updated: ${now}

### Team
${config.agents.map((a) => `- [ ] ${a}: waiting for first tick`).join('\n')}

### Task Summary
- Pending: 0
- In Progress: 0
- Done: 0
- Issues Open: 0

### Phase Plan

Phase 1 (Foundation):
  - [ ] Project configs and setup
  - [ ] Shared types / interfaces
  - [ ] Seed data / fixtures

Phase 2 (Core Logic):
  - [ ] Core libraries
  - [ ] API endpoints / routes
  - [ ] Services

Phase 3 (Frontend + Integration):
  - [ ] UI components
  - [ ] Integration layer
  - [ ] End-to-end wiring

Phase 4 (Testing + Polish):
  - [ ] Integration tests
  - [ ] Bug fixes
  - [ ] Polish

Phase 5 (Deploy + Demo):
  - [ ] Deploy configs
  - [ ] Production deploy
  - [ ] Verification

### Next Actions
CEO will create Phase 1 tasks on first tick.
`;
}

export { generateStatusMd };
