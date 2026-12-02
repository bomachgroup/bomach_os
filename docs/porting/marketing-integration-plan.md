# Marketing Integration into the Bomach OS Shell

## Status

**First shell slice implemented on 2026-12-01.** The user confirmed one global header across desktop and mobile, full Marketing navigation with route replacement, no external product switcher in the OS header, and an overlay drawer from 700px through 1099px. The sidebar is dedicated to navigation.

This slice registers the 27 Marketing destinations as permission-filtered routes and displays Coming Soon placeholders. No Marketing page bodies have been ported. Automated checks and browser-review limits are recorded in [qa-findings.md](../testing/qa-findings.md).

## Current integration baseline

Before this slice, the inspected web projects used separate React/Vite frontends and repositories for Bomach OS, Marketing, and Services. Marketing has its own standalone router and shell, and its API calls use the same Bomach OS backend. The OS Vercel proxy to Marketing has been removed for `/marketing/*`; those URLs now resolve through the OS router. The standalone Marketing deployment remains available as a migration reference and rollback target. Services remains separately deployed under `/services`.

The Flutter route inventory remains the route and permission reference for Marketing. It lists Marketing destinations as standalone-app routes because that is how the current Flutter host reaches them; this is not the target React architecture.

## Target experience

- Bomach OS owns one persistent authenticated application shell and one TanStack Router instance.
- One global application header remains present across desktop, tablet, and mobile layouts; the sidebar is dedicated to page navigation.
- Marketing destinations become normal routes under their existing `/marketing/...` paths. Direct links, notification links, query state, and browser Back/Forward continue to work.
- Marketing appears as a permission-filtered group in the shared sidebar. Opening a Marketing page keeps the Bomach OS shell, header, navigation, search, and global notification experience in place.
- OS-to-Marketing navigation uses in-app routing. Marketing is not presented as a workspace to switch to, and it has no workspace transition overlay.
- Marketing's frontend moves into the OS React repository under `src/modules/marketing`. Marketing-specific business rules, endpoint contracts, query definitions, and page components remain within that feature boundary; its API calls use the existing Bomach OS backend through the shared typed client.
- The host owns the single authentication/session bootstrap, route registration, shell navigation, global feedback, and route-level permission gates. Marketing does not get a separate auth provider, API origin, or backend. The shared backend remains authoritative for permissions and business rules.
- The current Marketing deployment remains available as a migration reference and rollback target until route parity and the new host deployment are verified. It is not the normal destination once a route is integrated.
- Services remains separately deployed during this first integration. Finance remains outside the current integration until separately agreed.

## Recommended migration sequence

1. Agree the responsive application-shell design and Marketing navigation hierarchy. Keep existing route names and permission checks as the starting point; do not invent a new Marketing information architecture during the code move.
2. Inventory the live Marketing app routes, route-specific permissions, incoming links, shared-session assumptions, API contracts, and loading/empty/error/success states. Compare these with the deployed app and verify endpoint behavior against the shared Bomach OS backend before selecting the first slice.
3. Add the Marketing route contribution and permission-filtered sidebar group to the OS host. The recommended pilot is the Marketing overview at `/marketing/dashboard`, followed by a connected route group such as CRM Pipeline, Campaigns, and Content calendar.
4. Move each reviewed page and its feature-local API/query code into `src/modules/marketing`, preserving URLs and domain behavior. Reuse the OS session, shell, notification system, and agreed Bomach shared UI; do not copy a second global sidebar or auth provider into the host.
5. Keep new routes in a preview deployment until their direct links, permission matrix, data lifecycle, browser history, responsive states, and relevant user flows pass the route review. Do not expose a production sidebar link that falls through to the old separate shell.
6. Cut the integrated Marketing routes over on the Bomach OS host after the agreed route set is complete. Retain a rollback path to the old deployment until production behavior is confirmed; then retire the production proxy for integrated routes and redirect any legacy Marketing origin while preserving safe route/query/hash state.

Before implementing any Marketing page or workflow, add its query freshness, active-page revalidation, mutation invalidation targets, and refresh/error presentation to its route plan using [data-freshness.md](data-freshness.md).

## Confirmed shell decisions

- Keep one global header visible at every viewport. The header contains Bomach identity, the responsive navigation control, search, notifications, and account utilities. The sidebar contains route navigation only; there is no external product switcher in this shell slice.
- At widths below 1100px, the navigation opens as a focus-managed overlay drawer. This includes the agreed 700–1099px range. At 1100px and above, keep the sidebar persistent at 300px expanded or 72px collapsed, with an explicit toggle and no hover expansion.
- Add a Marketing & Sales group under Revenue with the complete set of 27 permitted sidebar destinations, organized in the existing Revenue categories. Do not register or expose the seven hard-disabled routes.
- Preserve `/marketing/...` route paths. `/marketing` redirects to `/marketing/dashboard`; notification and post-login destinations use internal OS navigation. Keep the marketing detail route needed by notification links hidden from the sidebar.
- Show protected Coming Soon placeholders for these destinations until each Marketing page is reviewed and ported. Keep Services separately deployed under `/services`; Finance remains outside this integration.
- Keep Bomach identity and semantic tokens. Cloudflare is a navigation continuity reference, not a visual copy target. Do not add a permanent page footer.
- Review the shell at 320, 375, 600, 900, 1280, and 1600 CSS pixels, widths immediately below/at/above each relevant breakpoint, and 200% zoom or equivalent reflow. Preserve keyboard/touch access, focus behavior, route permissions, and browser history.

## Data lifecycle for the shell slice

Marketing placeholders have no feature API requests or query cache. Their access uses the existing authenticated-session query and backend permissions. This slice adds no polling, page-level revalidation, mutation invalidation, or stale-data presentation. Global notifications retain their existing query lifecycle. Define freshness and invalidation for each page when that route is planned for implementation.

## Next slice

Choose the first Marketing page to port after reviewing its current route, source widgets, permissions, API contract, and loading/empty/error/success states. Add that page's query freshness and mutation invalidation plan before implementation.

## Related guidance

- [Port decisions](decisions.md)
- [Port architecture](architecture.md)
- [Porting plan](migration-plan.md)
- [Sidebar and route inventory](route-inventory.md)
- [Interaction standards](interaction-standards.md)
- [Data freshness](data-freshness.md)
