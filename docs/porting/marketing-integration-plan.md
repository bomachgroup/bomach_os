# Marketing Integration into the Bomach OS Shell

## Status

**Sidebar hierarchy refined on 2026-12-03.** The shell home shows Favorites when destinations are pinned, My Work, and module choices. Company, HR, Operations, and Marketing open their own full navigation views. Services and Finance appear as disabled “Coming soon” choices only. Marketing's eight navigation subgroups are retained inside its module view. Earlier six-area and Revenue-to-Marketing sidebar descriptions below are superseded by this hierarchy.

The integrated shell currently shows 26 permission-filtered Marketing destinations. Leads & Pipeline (journal, Control Tower, CRM pipeline, registration, and dedicated lead-detail pages), the unified Command centre, Targets & progress, Revenue forecast, and Analytics & reports have React page bodies; remaining destinations are still being ported. Lead details are protected routes outside sidebar navigation. Links from the Journal, Control Tower, CRM Pipeline, and Command centre preserve the source route and validated search state for the detail page's Back action; direct links default to CRM Pipeline. The former Revenue command URL remains a hidden compatibility alias to Command centre, not a second sidebar destination. Automated checks and browser-review limits are recorded in [qa-findings.md](../testing/qa-findings.md).

## Current integration baseline

Before this slice, the inspected web projects used separate React/Vite frontends and repositories for Bomach OS, Marketing, and Services. Marketing has its own standalone router and shell, and its API calls use the same Bomach OS backend. The OS Vercel proxy to Marketing has been removed for `/marketing/*`; those URLs now resolve through the OS router. The standalone Marketing deployment remains available as a migration reference and rollback target. Services remains separately deployed under `/services`.

The Flutter route inventory remains the route and permission reference for Marketing. It lists Marketing destinations as standalone-app routes because that is how the current Flutter host reaches them; this is not the target React architecture.

## Target experience

- Bomach OS owns one persistent authenticated application shell and one TanStack Router instance.
- One global application header remains present across desktop, tablet, and mobile layouts; the sidebar is dedicated to page navigation.
- Marketing destinations become normal routes under their existing `/marketing/...` paths. Direct links, notification links, query state, and browser Back/Forward continue to work.
- Marketing is a first-level module in the Bomach OS sidebar. Its 26 visible destinations are permission-filtered and organized into eight subgroups. Selecting Marketing switches only the sidebar into its module view; opening a destination keeps the Bomach OS shell, header, navigation, search, and global notification experience in place.
- OS-to-Marketing navigation uses in-app routing. Marketing is not presented as a workspace to switch to, and it has no workspace transition overlay.
- Marketing's frontend moves into the OS React repository under `src/modules/marketing`. Marketing-specific business rules, endpoint contracts, query definitions, and page components remain within that feature boundary; its API calls use the existing Bomach OS backend through the shared typed client.
- The host owns the single authentication/session bootstrap, route registration, shell navigation, global feedback, and route-level permission gates. Marketing does not get a separate auth provider, API origin, or backend. The shared backend remains authoritative for permissions and business rules.
- The current Marketing deployment remains available as a migration reference and rollback target until route parity and the new host deployment are verified. It is not the normal destination once a route is integrated.
- Services remains separately deployed, and Finance pages remain outside this integration. Both appear in the shell's home module list as disabled “Coming soon” choices; neither has active navigation or page implementation in this slice.

## Recommended migration sequence

1. Agree the responsive application-shell design and Marketing navigation hierarchy. Keep existing route names and permission checks as the starting point; do not invent a new Marketing information architecture during the code move.
2. Inventory the live Marketing app routes, route-specific permissions, incoming links, shared-session assumptions, API contracts, and loading/empty/error/success states. Compare these with the deployed app and verify endpoint behavior against the shared Bomach OS backend before selecting the first slice.
3. Add the Marketing route contribution and permission-filtered Marketing module view to the shared shell. Select the first page pilot only after its source, permission, API, and data-lifecycle review; candidate analysis is in [marketing-implementation-plan.md](marketing-implementation-plan.md#pilot-candidates--recommendation-pending). The command centre at `/marketing/dashboard` is an aggregate and should not be selected until its partial-permission behavior is understood.
4. Move each reviewed page and its feature-local API/query code into `src/modules/marketing`, preserving URLs and domain behavior. Reuse the OS session, shell, notification system, and agreed Bomach shared UI; do not copy a second global sidebar or auth provider into the host.
5. Keep new routes in a preview deployment until their direct links, permission matrix, data lifecycle, browser history, responsive states, and relevant user flows pass the route review. Do not expose a production sidebar link that falls through to the old separate shell.
6. Cut the integrated Marketing routes over on the Bomach OS host after the agreed route set is complete. Retain a rollback path to the old deployment until production behavior is confirmed; then retire the production proxy for integrated routes and redirect any legacy Marketing origin while preserving safe route/query/hash state.

Before implementing any Marketing page or workflow, add its query freshness, active-page revalidation, mutation invalidation targets, and refresh/error presentation to its route plan using [data-freshness.md](data-freshness.md).

## Confirmed shell decisions

- Keep one global header visible at every viewport. The header contains Bomach identity, the responsive navigation control, search, notifications, and account utilities. The sidebar contains route navigation only; there is no external product switcher in this shell slice.
- At widths below 1100px, the navigation opens as a focus-managed overlay drawer. This includes the agreed 700–1099px range. At 1100px and above, keep the sidebar persistent at 300px expanded or 72px collapsed, with an explicit toggle and no hover expansion.
- Keep the 26 visible Marketing destinations in their eight groups. Do not expose the seven hard-disabled routes. Keep the protected lead-detail route out of sidebar navigation and preserve validated source-aware Back navigation. `/marketing/revenue-command` redirects to `/marketing/dashboard` for old links.
- Preserve `/marketing/...` route paths. `/marketing` redirects to `/marketing/dashboard`; notification and post-login destinations use internal OS navigation. Keep the marketing detail route needed by notification links hidden from the sidebar.
- Show protected Coming Soon placeholders for these destinations until each Marketing page is reviewed and ported. Keep Services separately deployed under `/services` and Finance pages outside this integration. Their disabled home-sidebar choices must not navigate.
- Keep Bomach identity and semantic tokens. Cloudflare is a navigation continuity reference, not a visual copy target. Do not add a permanent page footer.
- Use the agreed home-and-module sidebar: home shows Favorites only when pinned destinations exist, followed by My Work and the module list Company, HR, Operations, Marketing, Services, and Finance. Company and HR appear beside each other. Active modules open a full sidebar view and hide Favorites/My Work; selecting a module does not navigate. Direct routes and browser history restore the route-owning module. Services and Finance remain visible but disabled as “Coming soon”; do not add their route actions or page implementations in this slice. Compliance Dashboard and Audit Log are grouped under Company > Governance & oversight while retaining their current `/company/...` paths and permissions.
- Keep the desktop sidebar expand/collapse control in its bottom footer. After route changes, expand the accessible module/subgroup and scroll the current destination into view. Apply subtle business-area accents to module labels, active routes, and their connector lines.
- Open one command palette from Ctrl/Cmd+K or the header/sidebar search controls. Show up to eight recent accessible OS or Marketing destinations before typing; filter accessible destinations as the user types. Store only route-manifest paths in per-user session storage, omit query strings, and clear the list at sign-out.
- Services is explicitly outside this shell refinement and remains unchanged; this palette searches Bomach OS and integrated Marketing routes only.
- The home view keeps Favorites and My Work; module views replace them with the selected module's full navigation. Favorites appears only when at least one destination is pinned. The collapsed rail keeps module icons and shows Favorites/My Work shortcut icons only on home. Selecting Marketing switches the sidebar view without navigation; a direct route or browser history change restores the module that owns the route. The mobile drawer stays open during module selection and closes when a destination is chosen. Services and Finance appear as disabled “Coming soon” entries only.
- Review the shell at 320, 375, 600, 900, 1280, and 1600 CSS pixels, widths immediately below/at/above each relevant breakpoint, and 200% zoom or equivalent reflow. Preserve keyboard/touch access, focus behavior, route permissions, and browser history.

## Marketing sidebar groups

Use these eight subgroups inside the Marketing module view, based on the actual Marketing screens. Marketing is a first-level module in the shell; route metadata and permission grouping remain unchanged:

| Subgroup                   | Destinations                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------- |
| **Overview & performance** | Command centre, Targets & progress, Revenue forecast, Analytics & reports           |
| **Leads & pipeline**       | Lead 360 journal, Lead control tower, CRM pipeline, Register new lead               |
| **Revenue execution**      | Daily execution, 13-week turnaround                                                 |
| **Campaigns & content**    | Campaigns, Content calendar, Media library, Content revenue studio, Email marketing |
| **Partners & placements**  | Partners & media, Media placements, Realtor network, Partner work portal            |
| **Customer operations**    | Customer support, Sales & allocation handoff                                        |
| **Team & enablement**      | Team directory, Sales playbooks, Coaching                                           |
| **Approvals & cadence**    | Approval center, Meetings & decisions                                               |

The partner directory includes realtor/influencer and billboard/radio-TV work; the traditional media register is its detailed placement workflow. Support and the read-only service-order handoff are post-sale operations. The Workdesk and seven hard-disabled screens stay out of this sidebar. Lead details remain a contextual, hidden route under Leads & pipeline. Navigation labels may clarify destinations without changing route titles or paths.

## Data lifecycle for the shell slice

The remaining Marketing placeholders have no feature API requests or query cache. Their access uses the existing authenticated-session query and backend permissions. Each implemented page area defines its query freshness, invalidation, and stale-data behavior in [data-freshness.md](data-freshness.md) and the implementation plan. Customer operations and enablement lifecycle rules are documented alongside their route plan. Global notifications retain their existing query lifecycle.

## Next slice

Continue porting Marketing page by page after reviewing each route's source widgets, permissions, API contract, and loading/empty/error/success states. Add each page's query freshness and mutation invalidation plan before implementation.

## Related guidance

- [Marketing port implementation plan](marketing-implementation-plan.md)
- [Port decisions](decisions.md)
- [Port architecture](architecture.md)
- [Porting plan](migration-plan.md)
- [Sidebar and route inventory](route-inventory.md)
- [Interaction standards](interaction-standards.md)
- [Data freshness](data-freshness.md)
