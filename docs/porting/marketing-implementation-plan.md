# Marketing Port Implementation Plan

## Status

**Draft for review, 2026-12-03.** The Marketing shell and eight-group navigation are in place as protected route placeholders. This plan defines how to port page bodies in coordinated, reviewable slices. The visual palette below is a recommendation from the source review; the Marketing accent still needs the user's confirmation before it is treated as a fixed decision.

The high-level route scope, shared-shell boundary, and sidebar groups remain in [marketing-integration-plan.md](marketing-integration-plan.md). This document adds the visual contract, parallel work rules, delivery sequence, and slice acceptance criteria.

## Goals and boundaries

- Move reviewed Marketing pages into `src/modules/marketing` and host them as normal `/marketing/...` routes in Bomach OS.
- Use the existing Bomach OS session, shared typed API client, backend, route permissions, global header/sidebar, notifications, and feedback system.
- Preserve Marketing business behavior, route names, permission checks, and backend contracts. Validate each endpoint against the running backend or authoritative backend source; do not rely on stale OpenAPI descriptions alone.
- Keep Services and Finance out of this work. Do not add a Marketing shell, authentication provider, API origin, or separate backend.
- Retain the standalone Marketing app and deployment as a source and rollback reference until route parity and cutover are separately verified.

## Source-backed visual starting point

- Bomach OS uses Poppins as its application font, a blue primary-action color (`#2563eb`), semantic status colors, slate text/surfaces, shared spacing, radii, shadows, and interaction components. See [`src/styles/index.css`](../../src/styles/index.css).
- The standalone Marketing app currently sets Inter for body text and Poppins for headings. Its root theme defines navy (`#1F3D7A`), brand red (`#CC0000`), and its own backgrounds, sidebar colors, radii, shadows, and font settings. See the standalone app's `src/index.css`.
- Marketing's root CSS also sets global body and root scrolling/layout behavior. Do not import that stylesheet into Bomach OS. Move only page-level behavior that survives source review into module-scoped styles or the shared tokens/components.
- The eight navigation groups and their 27 permitted destinations reflect the current Marketing screens; this is not a speculative route list. See [marketing-integration-plan.md](marketing-integration-plan.md#marketing-sidebar-groups).

### Dashboard pilot audit note

The current standalone `/dashboard` command centre is an aggregate across nine requests: leads summary/list, pipeline report, target summary, employee performance card, activity scorecard, approvals, content calendar, and revenue OKRs. Its OS route entry currently accepts `marketing_campaigns:list` or `stats:view`, while the called backend endpoints use additional permissions including `leads:view`, `leads:list`, `dashboard:view`, `revenue_execution:view`, `approval_requests:list`, and `content:list`. The employee performance-card endpoint is also an OS workdesk data source. The page collects request errors into one warning while rendering missing data as empty or zero-valued widgets.

This source-level mismatch is a reason to review widget-level permission behavior and partial-data copy before selecting the command centre as the pilot. It is not yet recorded as a confirmed live defect. The first pilot route remains open; prefer one coherent, bounded domain route if the dashboard cannot preserve permission-specific and independent-section behavior cleanly.

### Pilot candidates — recommendation pending

- **CRM Pipeline** is the strongest current pilot candidate. Its page is a focused pipeline board, reads through the leads API (`leads:list`), and its route gate uses the same permission. Its date/division controls, empty/error states, responsive Kanban, and linked lead details will exercise URL state, data handling, and layout without combining unrelated domains. The hidden lead-detail route must be reviewed with its separate `leads:view` permission before deciding whether it belongs in the first slice.
- **Campaigns** currently combines portfolio, requests/intake, workspace activity, campaign public pages, lookup data, and multiple mutations. Split those workflows into smaller slices before porting them.
- **Command centre** aggregates nine requests across Marketing, revenue execution, approvals, content, and employee performance. Defer it until those data contracts and per-widget permission states are established, unless the user selects it as the pilot and its partial-access behavior is designed first.

Recommended first pilot: CRM Pipeline, with only the contextual lead-detail behavior required for a complete and permission-safe path. This recommendation awaits user confirmation.

## Proposed visual contract — pending confirmation

1. **Application foundation:** Use Bomach OS Poppins, semantic color tokens, page layouts, headings, buttons, inputs, tables, cards, dialogs, alerts, toasts, spacing, focus states, and responsive breakpoints. Avoid a second global theme inside Marketing.
2. **Primary actions:** Use the OS primary blue and shared button variants for save, create, continue, and other primary actions. Keep semantic success, warning, danger, and information tones consistent with the rest of the app.
3. **Marketing identity:** Add one restrained Marketing accent based on its legacy navy (`#1F3D7A`) for a module marker, selected data emphasis, or similarly small identity cues. Keep labels and icons with color cues so meaning is never communicated by color alone.
4. **Brand red:** Keep the legacy red in campaign artwork, uploaded creative, or other explicit brand content. Use the OS danger token for errors and destructive actions.
5. **Data visualization:** Reuse shared chart foundations when available. Define a small, consistent Marketing series palette only where real reports need it; keep status meaning tied to backend status and the shared status component.
6. **CSS and reuse:** Keep Marketing-specific reusable components inside `src/modules/marketing`. Build them after reviewing actual repeated page behavior. Promote a component to `src/shared/ui` only when it is generic and has a real cross-module use case.

Do not add broad legacy color aliases, a Marketing-only font, or a parallel component library. Record a deliberate exception with the owning route and reason before implementation.

## Parallel work model

### Shared ownership

- One integration owner coordinates the shared baseline, resolves cross-section API/query ownership, reviews integration, and owns edits to the global shell, route manifest, semantic tokens, shared UI, API transport, and common QA findings log.
- Each section chat owns only its assigned Marketing domain files and tests under `src/modules/marketing`. It may propose shared-component gaps, but the integration owner makes cross-module changes to avoid conflicting edits.
- A page is exposed as implemented only after its route, permissions, data contract, responsive behavior, and error states have passed review. Other placeholders remain protected until then.

### Branches and worktrees

- Use the agreed Marketing integration branch as the common base. Create one descriptive worktree branch per bounded section, such as `marketing/leads-pipeline` or `marketing/campaigns-content`; do not use a `codex/` prefix.
- Start each worktree from the same recorded integration commit. Do not copy a dirty working tree as a shared base. Each section chat reports its commit and changed-file list; the integration owner integrates slices sequentially and resolves shared-file changes.
- Do not let multiple chats edit the route manifest, shell, tokens, or shared UI concurrently. Route registrations are already scaffolded; section work should replace the relevant protected placeholder without reworking global navigation.
- Before creating worktrees, preserve and reconcile existing local edits. The checkout used during this draft was detached and already contained uncommitted Marketing shell, navigation, and documentation changes; those edits have not been changed by this plan.

### Section handoff checklist

Each delegated chat receives and returns:

- Exact routes and screens in scope, including linked details, dialogs, tabs, and actions.
- Source files and current behavior reviewed, including loading, empty, error, validation, pending, success, and permission states.
- Backend endpoints, request/response contract, action permissions, and any unresolved backend gap.
- A data-lifecycle plan based on [data-freshness.md](data-freshness.md): query keys/scopes, freshness triggers, mutation invalidation targets, cached-refresh behavior, and failure handling.
- Its allowed file boundary, expected tests, viewport checks, evidence, changed-file list, commit, and any remaining risks.

## Workstreams and dependencies

Use the groups in [marketing-integration-plan.md](marketing-integration-plan.md#marketing-sidebar-groups) as the section boundaries, splitting a group further when its pages do not share real API or UI behavior.

- **Foundation and pilot — integration owner:** Confirm the final visual contract, preserve the current navigation baseline, establish the Marketing module boundary, and finish the source/API audit for a candidate route. Select a pilot that proves the OS shell, shared client, permission gates, loading/summary treatment, and direct links without combining unrelated workflows. Use `/marketing/dashboard` only if its permission and independent-widget behavior is explicitly handled; otherwise select one bounded lead or campaign route.
- **Leads & pipeline:** Lead 360 journal, Lead control tower, CRM pipeline, register lead, and the hidden lead-detail route. Keep shared lead types, queries, and mutations under one owner to prevent duplicate cache contracts.
- **Campaigns & content:** Campaigns, Content calendar, Media library, Content revenue studio, and Email marketing. Verify upload/preview behavior and external-send protections before exposing actions.
- **Revenue execution:** Revenue command, Daily execution, and 13-week turnaround. Coordinate shared metric and forecast definitions with the overview/reporting owner.
- **Partners & placements:** Partners & media, Media placements, Realtor network, and Partner work portal. Keep partner, placement, and external portal boundaries grounded in their actual API and access rules.
- **Customer operations:** Customer support and Sales & allocation handoff. Confirm which data is editable versus read-only and preserve the current backend authority.
- **Team & enablement:** Team directory, Sales playbooks, and Coaching. Verify employee/role visibility and media/document handling before implementation.
- **Approvals & cadence:** Approval center and Meetings & decisions. Treat approve/reject and decision capture as mutations requiring backend-confirmed outcomes and precise invalidation.
- **Overview & performance — after underlying contracts stabilize:** Targets & progress, Revenue forecast, and Analytics & reports. These aggregate other domain data and should use the verified shared definitions rather than introducing competing calculations.

The pilot route is not permission to port every page in one pass. After its review, parallelize the independent domain workstreams while keeping shared entities under one owner.

## Delivery sequence

### Phase 0 — Baseline and contracts

1. Preserve existing local changes and attach work to the intended Marketing integration branch.
2. Confirm the visual accent choice and record it in [decisions.md](decisions.md).
3. Verify the route inventory, source implementation, backend permissions, endpoint contracts, and source states for the pilot.
4. Assign section owners, worktree branches, file boundaries, and any shared entity ownership.

### Phase 1 — Foundation and pilot

1. Add only module-local foundations demonstrated as necessary by the selected route's source review.
2. Implement the selected route with existing shared OS components wherever they match the required behavior.
3. Test direct navigation, permissions, primary data, summary failures, responsive layout, and route history through the OS host.
4. Review and adjust the reusable patterns with the user before parallel page implementation.

### Phase 2 — Domain slices

1. Port connected pages together only when they share real domain logic or end-to-end workflows.
2. Keep each route's API, query keys, form state, permissions, and feedback inside the Marketing boundary.
3. Integrate completed sections sequentially; resolve shared entity and cache ownership before accepting another implementation of the same data contract.
4. Keep overview/reporting pages behind stable source contracts for their underlying metrics.

### Phase 3 — Route parity and cutover review

1. Review all implemented routes and hidden detail links in the shared OS shell.
2. Verify route permissions, query/search state, notification links, browser Back/Forward, and return behavior.
3. Run the full required route and viewport QA and resolve confirmed findings.
4. Verify on a Vercel Preview deployment. Keep production cutover as a separate decision after parity, backend behavior, and rollback readiness are confirmed.

## Data and interaction requirements per route

Before implementing a route, inspect its current Marketing source, backend contract, permissions, and linked workflows. Add the route's data-lifecycle section to its implementation plan using [data-freshness.md](data-freshness.md). In particular:

- Define query owner and keys, including user, permission, branch, filter, and record scope.
- State route-entry/revisit, focus, reconnect, manual refresh, and any justified timed refresh behavior.
- List mutations and exact list/detail/summary query invalidations after confirmed success.
- Specify first-load, cached refresh, offline, partial failure, retry, empty, and permission-denied presentation.
- Keep server data canonical in TanStack Query, URL-owned list filters in TanStack Router, and form drafts in TanStack Form.
- Use the shared typed Fetch client. Do not bypass the common error presentation layer or show duplicate feedback.
- Keep field errors beside their fields, preserve drafts after server rejection, prevent duplicate submissions, and show success only after backend confirmation.
- Do not invent endpoints, permissions, status meanings, fallback records, or business calculations to make the screen appear complete.

## QA and visual acceptance

The existing [agent testing playbook](../testing/agent-testing-playbook.md) is the standard; Marketing work extends it only when a new cross-module rule is confirmed.

For every implemented page and its important detail routes/overlays:

- Run focused automated tests, typecheck, lint, formatting checks, and the production build appropriate to the change. Automated mocks do not count as live visual or backend verification.
- Use the shared local OS entry at `http://localhost:5173/marketing/...` for browser verification. The standalone Marketing port does not validate the shared OS session. Confirm the backend runtime and database are non-production before using authorized synthetic mutations; verify external email/communications remain in console or controlled test mode.
- Review 320, 375, 600, 900, 1280, and 1600 CSS-pixel widths; test one pixel below, at, and above each relevant 480, 700, 1100, and 1440 breakpoint; include 200% zoom or equivalent reflow.
- Inspect all page sections and visible actions. Check keyboard navigation, focus order/return, touch targets, horizontal overflow, long text/data, narrow tables, responsive dialogs, sticky/fixed actions, and browser history.
- Cover relevant permissions and initial loading, populated, empty, filtered-empty, stale-refresh, retry, validation, pending mutation, success, and backend failure states. Use the correct role matrix and synthetic records; do not test production data.
- Capture viewport-labelled screenshots for visual changes and confirmed defects. Record findings, exact reproduction, evidence, root cause, remedy, and retest in `docs/testing/qa-findings.md` through the integration owner.

### Route acceptance gate

A Marketing route is ready for user review when:

- Its existing route and backend-supported behavior are preserved in the OS shell.
- Route entry and every action enforce the correct permission; direct links cannot bypass the route gate.
- Query ownership, freshness, invalidation, and all relevant feedback states match the documented route plan.
- No legacy global CSS or duplicate shell leaks into the host.
- Responsive and keyboard checks pass at the required widths and relevant breakpoint edges.
- Automated checks and live-browser checks are both recorded with their exact coverage and any mocked limitations.
- Confirmed differences from the reference are documented and approved by the user.

## Documentation ownership

- `marketing-integration-plan.md`: product boundary, target shell, route groupings, and integration-level milestones; link this implementation plan here.
- `marketing-implementation-plan.md`: Marketing visual contract, section ownership, worktree coordination, sequence, and slice acceptance gates.
- `route-inventory.md`: route-by-route owner, implementation status, permission, source, and linked implementation notes.
- `decisions.md`: only user-confirmed Marketing color, ownership, or behavior decisions. Keep recommendations marked pending until confirmed.
- `data-freshness.md`: shared data lifecycle rules; detailed route-specific plans live with the route implementation plan.
- `interaction-standards.md`: only interaction rules that apply across modules; do not copy all global standards into Marketing docs.
- `qa-findings.md`: confirmed defects and evidence from live or automated QA, maintained by the integration owner to avoid multi-chat conflicts.

## Open decision

- Confirm the proposed visual contract's Marketing accent: use the OS design system with a restrained legacy navy accent (`#1F3D7A`) and reserve legacy red (`#CC0000`) for brand/campaign content, while keeping OS blue for primary actions and danger semantics.
- Confirm CRM Pipeline as the first pilot (including the exact lead-detail scope) or choose another route.
