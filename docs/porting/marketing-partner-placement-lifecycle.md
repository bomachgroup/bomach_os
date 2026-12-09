# Marketing Partner and Placement Lifecycle

This slice keeps server-owned data in TanStack Query and uses URL state for list filters, search, and pagination. Query keys include the authenticated employee and a sorted permission/scope signature so branch or role changes cannot reuse a broader cached result.

| Data                                        | Freshness                                                  | Refresh triggers                        | Mutation invalidation                                                                       |
| ------------------------------------------- | ---------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------- |
| Partner portfolio and performance directory | Standard (60s)                                             | Route entry, window focus, reconnect    | Partner portfolio/dashboard and affected lead/task/report/commission lists                  |
| Realtor referral and commission register    | Standard (60s)                                             | Route entry, window focus, reconnect    | Referral list, partner portfolio, commission register and summaries                         |
| Media placement dashboard/register/detail   | History (120s) for register/detail; standard for dashboard | Route entry, window focus, reconnect    | Placement list, detail, dashboard, export URL is fetched on demand                          |
| Staff task and report review queues         | Standard (60s)                                             | Route entry, window focus, reconnect    | Task list/detail, report queue, portfolio summary                                           |
| Partner Marketing task workspace            | Standard (60s)                                             | Work tab entry, window focus, reconnect | Partner task list/detail after start/report submission; report detail after review response |
| Static task, placement, and role choices    | Reference (300s)                                           | Route entry, window focus, reconnect    | No invalidation unless the source choices change                                            |

No route uses background polling. Cached data remains visible during a refresh. First-load failures get a section-local retry, and independent sections may still render if another endpoint fails. Mutations show the backend's validation or permission message and do not optimistically claim an upload, assignment, decision, or payment succeeded.

## Lifecycle invariants

- Partner identity for `/partner/marketing/*` comes only from the authenticated partner session.
- Only active Realtors or explicitly mapped active professionals may receive Marketing tasks.
- A report submission creates an immutable attempt; rejection permits a new attempt, while approval closes the task.
- Report and placement evidence uses separate private records and authorization checks; storage URLs are never returned.
- Commissions are staff-created and explicitly reviewed/paid; referral status changes do not create commissions.
- CSV export is generated from the currently selected server filters and downloads a real response.
