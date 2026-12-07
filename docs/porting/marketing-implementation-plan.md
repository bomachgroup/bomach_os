# Marketing Port Implementation Plan

## Status

**Accepted; implementation in progress, 2026-12-04.** The Marketing shell and eight-group navigation are in place. CRM Pipeline and contextual lead details/actions are implemented, along with the unified Command centre, Targets & progress, Revenue forecast, and Analytics & reports. These performance routes use verified backend contracts and the Marketing indigo accent; route-level QA and known repository checks are recorded in the route inventory and QA findings log. The remaining Marketing routes are still being ported page by page.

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
- The eight navigation groups reflect the current Marketing screens. The shell shows 26 visible destinations after Revenue command was merged into Command centre; the old Revenue command URL remains a hidden compatibility redirect. See [marketing-integration-plan.md](marketing-integration-plan.md#marketing-sidebar-groups).

### Dashboard source review

The standalone `/dashboard` has nine requests across unrelated data areas and does not reliably handle independent failures or accurate empty values. It is not the source for the unified Command centre. The user approved combining it with Revenue command around the backend's current revenue-execution contracts, showing sections only when their required permission is present, and reusing the canonical My Scorecard data for the personal card.

The previous route manifest gate (`marketing_campaigns:list` or `stats:view`) did not match the command-centre endpoint's `revenue_execution:view` permission. Correct the gate as part of this slice. Keep the legacy route `/marketing/revenue-command` as a compatibility alias to `/marketing/dashboard`, not as a second navigation item.

### Pilot candidates — reviewed

- **CRM Pipeline — selected first pilot.** Its page is a focused pipeline board, reads through the leads API (`leads:list`), and its route gate uses the same permission. Its filters, empty/error states, responsive stage layout, and linked lead details exercise URL state and shared OS data handling without combining unrelated domains. The hidden lead-detail route was reviewed against its separate `leads:view` permission and is included in the slice.
- **Campaigns** currently combines portfolio, requests/intake, workspace activity, campaign public pages, lookup data, and multiple mutations. Split those workflows into smaller slices before porting them.
- **Command centre** was selected by the user as the overview/performance slice after reviewing the available backend metrics. The implementation uses current revenue-execution contracts, permission-gated sections, and the existing personal scorecard data; see its implementation record below.

Confirmed first pilot: CRM Pipeline with its contextual lead-detail route, permission-gated stage changes, and activity logging. The user confirmed the existing Marketing indigo token for route accents on 2026-12-03.

### CRM Pipeline pilot — implementation record

**Status:** Implemented in the Marketing port. A protected-route regression test and live queue → lead detail → Back path are verified. Comprehensive stage-change, activity-logging, permission-persona, and responsive workflow QA remain outstanding.

**Confirmed scope:** CRM Pipeline board at `/marketing/pipeline` and its hidden, contextual lead-detail route at `/marketing/leads-detail`. Stage changes and activity logging are available only when the session has the matching backend permission. Lead details stay out of sidebar navigation; notification links and pipeline cards are the incoming paths.

**Current source behavior and gaps to correct in the port:**

- `marketing/src/components/screens/pipeline/PipelinePage.tsx` loads the pipeline with a date window and division filter. Those controls were local component state; the OS port makes division, search, priority, SLA, and date bounds validated URL search state so links, reloads, and Back/Forward preserve the selected view.
- If the pipeline returns zero cards, the standalone page requests up to 100 leads without the selected date range. That can show records outside the chosen period. The OS port should trust the filtered pipeline response and show its real empty state instead of falling back to an unfiltered register.
- On a failed load the standalone page resets its data to zero and renders both the request error and the “No leads” state. The OS port should distinguish a first-load failure, a failed background refresh with cached data, and a successful empty result.
- `marketing/src/components/screens/LeadsDetailPage.tsx` looks up the lead in persisted `StoreContext` state instead of calling the existing lead-detail endpoint. A direct notification link can therefore say “not found” when the record is absent from that local store. The OS detail route should fetch the record by ID from the backend and show a real not-found or permission state.
- The OS route manifest previously let either `leads:view` or `leads:list` open `/marketing/leads-detail`, but the backend detail endpoint requires `leads:view`. The port now aligns the hidden route guard with `leads:view`; list-only users can see pipeline cards but do not receive an unusable detail link.

**Backend contract verified from the current backend router and API tests:**

| Flow                     | Endpoint                                  | Required permission | Contract                                                                                                                                                   |
| ------------------------ | ----------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pipeline board           | `GET /api/v1/leads/pipeline`              | `leads:list`        | Accepts division, search/priority/SLA, and inclusive `date_from` / `date_to` filters. Returns server-scoped summary plus ordered status columns and cards. |
| Lead detail and timeline | `GET /api/v1/leads/pipeline/{lead_id}`    | `leads:view`        | Returns the lead record and its activity timeline; the selector applies the backend's owner/branch scope.                                                  |
| Change stage             | `PATCH /api/v1/leads/{lead_id}/status`    | `leads:update`      | Accepts `{ status }`; the backend validates the lead, updates SLA/score fields, and records a funnel event on a real stage change.                         |
| Log activity             | `POST /api/v1/leads/{lead_id}/activities` | `leads:create`      | Creates an activity and applies its follow-up/status effects transactionally.                                                                              |

The backend applies owner and branch visibility through `_lead_queryset`; the client must not treat a query filter or route guard as the security boundary. The current backend tests exercise board columns, branch/division filters, detail/timeline shape, and permission failures. The router also accepts inclusive date filters; add explicit date-bound coverage to the pilot checks. Do not infer that `leads:list` implies `leads:view` or mutation permissions.

**Implemented data lifecycle:**

| Query                             | Scope/key                                                                                                                                                                    | Freshness and refresh                                                                                                                                                                                             | Mutation invalidation                                                                                                          | Refresh and failure behavior                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pipeline board                    | Signed-in user and employee scope plus URL filters `division`, `q`, `priority`, `sla`, `dateFrom`, and `dateTo`; the backend remains responsible for owner and branch scope. | `standard` (60 seconds). Fetch on route entry; revalidate stale data on revisit, focus, and reconnect. No interval polling. HTML date values pass through unchanged as inclusive `date_from` / `date_to` strings. | Confirmed stage or activity changes invalidate this user's pipeline-board variants and the affected lead detail.               | Show stage/summary skeletons on first load. Keep cached cards visible during refresh and identify a filter update in progress. On background failure retain cached data with a retryable warning; on first-load failure show the error/retry state without zero metrics or a false empty-board message. A successful zero-result filter is an empty state, with current filters available to clear. |
| Lead detail and activity timeline | Signed-in user and employee scope plus validated lead ID; enabled only with `leads:view`.                                                                                    | `standard` (60 seconds). Fetch on entry; revalidate stale data on revisit, focus, and reconnect. No interval polling.                                                                                             | Stage and activity mutations invalidate this detail query and all affected pipeline-board variants after backend confirmation. | Show a detail skeleton on first load, retain cached detail while refreshing, and distinguish load failure, missing/out-of-scope record, permission denial, and empty timeline. Preserve activity form drafts after rejected mutations; show stage failures beside the stage control.                                                                                                                |

Stage changes require `leads:update`; activity logging requires `leads:create`. Do not optimistically show success. Keep those actions hidden or disabled when their permission is absent, preserve the current lead and draft on rejection, and show field-level validation next to the relevant input.

**Confirmed visual direction:** Use the OS Poppins font and semantic components/tokens, with the existing Marketing indigo accent token (`--color-nav-area-marketing`, `#4338ca`) for restrained identity cues, OS primary blue for primary actions, and semantic status colors for lead stages and SLA. Keep legacy campaign red inside actual brand creative. Preserve the current board content and its responsive stage layout as the source baseline, then review it across the required OS viewport matrix before accepting the route.

### Command centre — slice plan

**Status:** Implemented in this slice. The focused Command centre route test passes **5/5**. Live local verification confirmed the speed-to-lead queue opens a real lead detail and Back returns to Pipeline. Broader widget-by-widget permission, refresh/error, and action QA remains outstanding.

**Route and permission contract:** `/marketing/dashboard` is the only Command centre destination. `/marketing/revenue-command` redirects to it. The dashboard route is available to users with `revenue_execution:view` or their own/full `monthly_scorecards:view_own` / `monthly_scorecards:view`, so a user with only scorecard access can still see the personal scorecard panel. The revenue panels are fetched only with `revenue_execution:view`; the personal scorecard is fetched only when the session has an employee and scorecard permission. If neither section is permitted, use the standard access-denied state and make no panel requests.

**Current backend contracts:**

| Panel                             | Endpoint                                                                                                      | Permission                                                                        | Supported content / behavior                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Executive and operational summary | `GET /api/v1/revenue-execution/command-center?period_start=…&period_end=…`                                    | `revenue_execution:view`                                                          | Backend health/status, target and weighted-forecast values, KPI cards, current daily priorities, period funnel counts, date range, and constraints.                    |
| Speed-to-lead queue               | `GET /api/v1/revenue-execution/speed-to-lead-queue?limit=20`                                                  | `revenue_execution:view`                                                          | Current active leads requiring response/action, with server-provided SLA, owner, score, and recommendation.                                                            |
| Activity scorecard                | `GET /api/v1/revenue-execution/activity-scorecard`                                                            | `revenue_execution:view`                                                          | Current-day role-level action, SLA, and activity summary. Rows identify role labels, not individual employees.                                                         |
| Complete/reopen daily priority    | `POST /api/v1/revenue-execution/actions/{id}/complete` / `POST /api/v1/revenue-execution/actions/{id}/reopen` | `revenue_execution:complete`                                                      | Backend confirms each state change; refresh all cached command-centre period summaries and the activity scorecard after success.                                       |
| Personal performance card         | Existing `GET /api/v1/performance-scorecards/me?year=…&month=…` query/options shared with My Scorecard        | `monthly_scorecards:view_own` or `monthly_scorecards:view`, with employee profile | Published monthly result only; display the canonical status/result and link to `/hr/monthly-scorecard` for details. Reuse the existing query key and scoring contract. |

The OS page uses the current typed Fetch client and independent TanStack Query entries so a failed queue or activity panel does not erase a successful summary. The summary and operational panels use the `live` 30-second stale-age class; the personal scorecard keeps My Scorecard's existing `history` 120-second freshness. All revalidate on route entry/revisit, focus, and reconnect; there is no interval polling. Retain cached results during background refresh and show a panel-local retry if refresh fails. Completing/reopening an action invalidates all period-specific command-centre summaries for the current user and the activity scorecard. A CSV/export action is not claimed because Revenue command has no supported export contract.

**Metric boundaries:** Render server-provided values without recomputing them. Label won-lead value as an estimate rather than collected revenue, and label the backend's qualified `value` as a count of qualified leads (the payload does not contain a currency amount for that card). Do not present the static `management_rhythm`, fixed `diagnosis`, unsupported `executive_risks`, anonymous role snapshot as named employee performance, or awareness/loyalty stages as measured outcomes. The funnel should identify only the real counts available from the payload and state that repeat/referral and collected-payment outcomes are not tracked here. The personal card uses the monthly published scorecard, never a second dashboard score calculation.

**Reporting period:** The URL-backed control offers Last 7 days, Month to date (default), and Last 90 days. It sends `period_start` and `period_end` to the existing endpoint and includes both dates in the summary query key. The selected range scopes closed revenue, revenue targets, and lead-funnel counts. Active weighted pipeline, follow-up compliance, response queue, daily priorities, and today's activity remain current; helper copy makes that distinction visible. On a period change, reuse the matching cached summary or show its loading state while it loads. Browser Back restores the prior period.

## Confirmed visual contract

1. **Application foundation:** Use Bomach OS Poppins, semantic color tokens, page layouts, headings, buttons, inputs, tables, cards, dialogs, alerts, toasts, spacing, focus states, and responsive breakpoints. Avoid a second global theme inside Marketing.
2. **Primary actions:** Use the OS primary blue and shared button variants for save, create, continue, and other primary actions. Keep semantic success, warning, danger, and information tones consistent with the rest of the app.
3. **Marketing identity:** Use the existing Marketing indigo token (`--color-nav-area-marketing`, `#4338ca`) for module markers and small data emphasis. Keep labels and icons with color cues so meaning is never communicated by color alone.
4. **Brand red:** Keep the legacy red in campaign artwork, uploaded creative, or other explicit brand content. Use the OS danger token for errors and destructive actions.
5. **Data visualization:** Reuse shared chart foundations when available. Define a small, consistent Marketing series palette only where real reports need it; keep status meaning tied to backend status and the shared status component.
6. **CSS and reuse:** Keep Marketing-specific reusable components inside `src/modules/marketing`. Build them after reviewing actual repeated page behavior. Promote a component to `src/shared/ui` only when it is generic and has a real cross-module use case.
7. **Form controls and dialogs:** Use the shared OS `DropdownSelect` for select fields and `DatePickerField` / `TimePickerField` for dates and times. Keep dates as ISO `YYYY-MM-DD` and times as `HH:mm`; use `FormControl` for field labels, descriptions, and validation. Use the shared `Dialog` and group editable fields in `FormSection`; show field errors through `FormControl` and form-wide failures in one `Alert` above the form while retaining the draft. Do not add native `select`, `input[type="date"]`, or `input[type="time"]` controls or route-local picker variants. This applies to existing and future Marketing routes.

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

- **Foundation and pilot — complete:** The Marketing module boundary, shared shell, visual contract, route ownership, and CRM Pipeline pilot are established. Continue porting independently scoped routes without reopening the shared shell or adding unsupported metrics.
- **Leads & pipeline:** Lead 360 journal, Lead control tower, CRM pipeline, register lead, and the hidden lead-detail route. Keep shared lead types, queries, and mutations under one owner to prevent duplicate cache contracts.
- **Campaigns & content:** Campaigns, Content calendar, Media library, Content revenue studio, and Email marketing. Verify upload/preview behavior and external-send protections before exposing actions.
- **Revenue execution:** Revenue command, Daily execution, and 13-week turnaround. Coordinate shared metric and forecast definitions with the overview/reporting owner.
- **Partners & placements:** Partners & media, Media placements, Realtor network, and Partner work portal. Keep partner, placement, and external portal boundaries grounded in their actual API and access rules.
- **Customer operations:** Customer support and Sales & allocation handoff. Confirm which data is editable versus read-only and preserve the current backend authority.
- **Team & enablement:** Team directory, Sales playbooks, and Coaching. Verify employee/role visibility and media/document handling before implementation.
- **Approvals & cadence:** Approval center and Meetings & decisions. Treat approve/reject and decision capture as mutations requiring backend-confirmed outcomes and precise invalidation.
- **Overview & performance — implemented in this slice:** Targets & progress, Revenue forecast, and Analytics & reports use existing Revenue Execution and employee-target data. Pipeline is explicitly labeled current while selected dates scope employee targets; no target, aggregate, or unsupported metric is fabricated.

**Forecast methodology:** Revenue forecast displays the API's source label, stage weights, and limitations. Weights are decimal probabilities presented as percentages. Translate the current known limitation copy into plain user-facing language; do not expose internal “slice” wording. Keep estimated pipeline distinct from collected revenue and explain that active pipeline is current rather than filtered by expected close date.

**Deferred Analytics follow-up — campaign economics:** After Campaigns is ported, reassess whether Analytics should show campaign budget, spend, estimated cost per lead, and stored impressions from the existing aggregate response. Confirm definitions, attribution, data source, and freshness with the campaign workflow before display. Do not infer ROI from campaign-attributed leads or won revenue, and do not treat stored impressions as live platform totals.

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

## Confirmed pilot choices

- CRM Pipeline plus its direct lead-detail route, stage changes, and activity logging, each guarded by the verified permission.
- Existing Marketing indigo token as the accent; Bomach OS retains control of fonts, semantic surfaces, primary actions, and status colors.
