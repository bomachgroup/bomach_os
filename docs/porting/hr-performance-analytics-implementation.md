# HR Performance Analytics

## Scope and Source Parity

This slice covers Monthly Scorecard, Employee Evaluation, and Performance Engine.
The Flutter sources are `MonthlyScorecardPage`, `EmployeeEvaluationPage`, and
`PerformanceEnginePage` in `bomach_os/lib/pages/hr/`.

The legacy scorecard and evaluation contracts remain available at
`/api/v1/monthly-scorecards` and `/api/v1/employee-evaluations`. The evidence-based
monthly cycle is additive at `/api/v1/performance-scorecards`; it does not rewrite
legacy scorecard rows or change the Employee Evaluation workflow. React keeps the
existing `/hr/monthly-scorecard` route and reads the new contract. Performance
Engine now manages this supported monthly cycle rather than presenting roadmap
capabilities as live.

## Supported React Behavior

- Navigation ownership follows the audience and behavior rather than the Flutter source folder: the employee's own read-only Monthly Scorecard appears in Workspace > My Work > My tasks & goals as **My Scorecard**. Its `/hr/monthly-scorecard` route and permission contract are unchanged. Cross-employee reporting remains under HR/Admin.
- Monthly Scorecard shows only the signed-in employee's published monthly result.
  An unpublished cycle is an explicit state, not an empty score or an implicit
  generation request. The five categories are displayed against the agreed
  maxima (25 daily reports, 40 KPI/targets, 15 attendance, 5 branch contribution,
  15 behaviour), with a 100-point cap. Employees can submit a review request
  within five business days; the UI shows their own request status and HR response
  without exposing reviewer identities or private comments.
- Employee Evaluation is a manager workflow. A selectable employee is evaluated
  by the signed-in employee record; the signed-in employee cannot be the subject
  of their own evaluation. Existing evaluations for that evaluator and period are
  loaded for editing only when both view and update permissions allow it. Create
  and update actions use the backend's manager comments and three recommendation
  flags. Employee selection is shown only with employee-list permission; an
  own-only evaluation role can read evaluations addressed to their own record.
- The Flutter PDF action is a no-op and the API has no PDF export endpoint. The
  React page therefore does not render a nonfunctional export control.
- Performance Engine configures a cycle close date, reviews employee scorecards
  and blockers, records eligible peer/management/branch reviews, assigns alternate
  reviewers, approves manually entered KPI actuals, resolves employee review
  requests, and finalizes, publishes, or reopens a scorecard. Review eligibility
  is computed by the backend; role grants alone do not let a user review every
  employee. Private review comments and evidence remain in the authorized HR view.
- Performance Leaderboard reads published scorecards from the new API; draft,
  pending, excluded, or finalized-but-unpublished scores are not ranked.

## Access and Backend Rules

- Employee scorecard reads require `monthly_scorecards:view` or `view_own`. The
  new self endpoint returns a score only after publication. The employee-ID
  detail endpoint explicitly enforces ownership for `view_own` callers and
  branch scope for broad viewers. HR list/detail, review, cycle configuration,
  finalization, publishing, reopening, and review-request resolution each use
  their dedicated `monthly_scorecards` action.
- Evaluation reads require `employee_evaluations:list` or `list_own`; details
  require `view` or `view_own`; writes require their matching create/update
  permission. Branch-limited access is scoped through the employee's branch.
- Creation must reject an evaluator ID that differs from the authenticated
  employee, self-evaluation, employees outside the caller's branch scope, and a
  duplicate employee/evaluator/month/year record. Run model validation before
  persisting the evaluation.
- These are server-side rules. Client-side permission checks only hide unavailable
  controls and do not substitute for backend authorization.

## URL State and Data Lifecycle

- Monthly Scorecard, Performance Engine, Performance Leaderboard own URL-backed
  `month` and `year` search parameters; Employee Evaluation owns
  `employee_id`, `month`, and `year`. Defaults are the current period, and
  valid period choices cover the current year plus/minus two years.
- Published scorecards and leaderboard history use the `history` freshness
  class (120s), with focus/reconnect revalidation and no polling. Cycle catalogs
  use `reference` freshness (300s); HR queues and employee review requests use
  `standard` freshness (60s). Mutations invalidate only the selected cycle's
  list, detail, cycle, review-request, or leaderboard keys that depend on them.
- Evaluation creation/update invalidates the selected employee/period's
  evaluation list and detail. Creation also invalidates the matching scorecard
  query because the backend may generate a scorecard as part of that workflow.
- The cycle and review queue revalidate on route entry, focus, reconnect, manual
  refresh, and targeted mutation invalidation. No repeating timer is used.
- Initial loading uses content-shaped skeletons. First-load failures have local
  retry. A missing scorecard is a distinct empty state. A failed background
  refresh retains cached data with a local stale-data notice.

## Verification Plan

- React: route/search validation, published/unpublished scorecard states, appeal
  requests, queue/detail loading/error states, reviewer eligibility, review and
  lifecycle actions, KPI decisions, private review evidence, leaderboard
  publication filtering, evaluation employee selection, and recoverable mutation
  errors.
- Backend: score formula boundaries and cap, workday/leave/attendance rules,
  evidence blockers, manual KPI approval, branch and reviewer eligibility,
  own-scorecard privacy, review-request window/resolution, audit history,
  finalization/publication/reopen transitions, and unchanged legacy evaluation
  behavior.
- Browser: direct route and navigation, keyboard/accessible labels, long names,
  missing optional fields, empty periods, and 320/375/480/600/699/700/900/1100/
  1280/1440/1600 CSS-pixel widths plus 200% zoom. Check all loading, empty,
  forbidden, validation, success, and recoverable API-error states.
- Backend tests use Django's isolated test database. The confirmed local
  development database is SQLite with `DEBUG=True` and console email; its seed
  records are preserved. Any live smoke-test fixture must be synthetic and
  identified by its exact ID; cleanup must use a supported endpoint or a
  disposable test-database reset.

## Known Contract Limits

- The additive scorecard calculation currently evaluates source records on read;
  the HR list endpoint should be profiled and moved to batch materialization if
  employee count makes per-person calculations slow.
- KPI and target rows need explicit monthly period, target, direction, and weights
  totalling 100 before the component can score. Existing rows are not guessed or
  backfilled; HR must configure them. Semi-automatic and manual KPI actuals need
  explicit approval; automated/system actuals are trusted.
- Daily work report and attendance scores are based on actual scheduled workdays;
  approved leave/absence and company closures are excluded. Pending source/review
  approvals block finalization rather than being scored as zero.
- The evaluation list endpoint returns compact rows; detail is needed for manager
  comments. The UI should request detail only for the selected employee's
  matching evaluator/period record.
- The unrelated performance-engine paths listed by Flutter remain unsupported;
  the live route calls only `/api/v1/performance-scorecards` for this agreed
  monthly cycle.
- There is no evaluation delete endpoint. Keep browser smoke-test evaluations
  synthetic and identify them by ID; do not remove them with a direct database
  delete.
