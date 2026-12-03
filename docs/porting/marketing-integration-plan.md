# Marketing Integration into the Bomach OS Shell

## Status

**Direction confirmed by the user on 2026-12-01.** Marketing is the first product to move into the Bomach OS application shell. The detailed sidebar, header, footer, and responsive visual specification remains open for discussion before implementation.

This document records the product and architecture direction, not a claim that Marketing has already been integrated or visually verified.

## Current integration baseline

The inspected web projects use separate React/Vite applications and repositories for Bomach OS, Marketing, and Services. Marketing has its own router, auth and store providers, and navigation shell. The OS Vercel configuration composes Marketing under `/marketing/*` by proxying to its separate deployment. The OS app switcher uses a full-page navigation for product changes. This keeps the public host consistent, but replaces the OS shell when Marketing opens.

The Flutter route inventory remains the route and permission reference for Marketing. It lists Marketing destinations as standalone-app routes because that is how the current Flutter host reaches them; this is not the target React architecture.

## Target experience

- Bomach OS owns one persistent authenticated application shell and one TanStack Router instance.
- Marketing destinations become normal routes under their existing `/marketing/...` paths. Direct links, notification links, query state, and browser Back/Forward continue to work.
- Marketing appears as a permission-filtered group in the shared sidebar. Opening a Marketing page keeps the Bomach OS shell, header, navigation, search, and global notification experience in place.
- OS-to-Marketing navigation uses in-app routing. Marketing is not presented as a workspace to switch to, and it has no workspace transition overlay.
- Marketing's frontend moves into the OS React repository under `src/modules/marketing`. Marketing-specific business rules, API contracts, query definitions, and page components remain within that feature boundary.
- The host owns authentication/session bootstrap, route registration, shell navigation, global feedback, and route-level permission gates. The backend remains the authority for permissions and business rules.
- This is a frontend integration. It does not merge Marketing's backend, database, or APIs into the OS backend.
- The current Marketing deployment remains available as a migration reference and rollback target until route parity and the new host deployment are verified. It is not the normal destination once a route is integrated.
- Services remains separately deployed during this first integration. Finance remains outside the current integration until separately agreed.

## Recommended migration sequence

1. Agree the responsive application-shell design and Marketing navigation hierarchy. Keep existing route names and permission checks as the starting point; do not invent a new Marketing information architecture during the code move.
2. Inventory the live Marketing app routes, route-specific permissions, incoming links, auth assumptions, API contracts, and loading/empty/error/success states. Compare these with the Flutter route inventory and the deployed app before selecting the first slice.
3. Add the Marketing route contribution and permission-filtered sidebar group to the OS host. The recommended pilot is the Marketing overview at `/marketing/dashboard`, followed by a connected route group such as CRM Pipeline, Campaigns, and Content calendar.
4. Move each reviewed page and its feature-local API/query code into `src/modules/marketing`, preserving URLs and domain behavior. Reuse the OS session, shell, notification system, and agreed Bomach shared UI; do not copy a second global sidebar or auth provider into the host.
5. Keep new routes in a preview deployment until their direct links, permission matrix, data lifecycle, browser history, responsive states, and relevant user flows pass the route review. Do not expose a production sidebar link that falls through to the old separate shell.
6. Cut the integrated Marketing routes over on the Bomach OS host after the agreed route set is complete. Retain a rollback path to the old deployment until production behavior is confirmed; then retire the production proxy for integrated routes and redirect any legacy Marketing origin while preserving safe route/query/hash state.

Before implementing any Marketing page or workflow, add its query freshness, active-page revalidation, mutation invalidation targets, and refresh/error presentation to its route plan using [data-freshness.md](data-freshness.md).

## Constraints and open design questions

- Keep existing Marketing URLs, backend contracts, domain behavior, and permission requirements unless a verified source review or an explicit product decision changes them.
- Do not bypass Marketing routes currently blocked by the permission policy. Reassess those routes only through an explicit permission and product review.
- The Cloudflare-inspired navigation direction is the user's reference. Exact group labels, pinned/recent behavior, search placement, collapse behavior, and which items belong in the global header remain to be discussed.
- The header's mobile/tablet/desktop composition, persistent versus route-level actions, footer presence, and exact behavior at the existing 480px, 700px, 1100px, and 1440px cutovers are not yet approved.
- Review the shell at 375, 600, 900, 1280, and 1600 CSS pixels, plus 320px, zoom/reflow, and widths around any breakpoint that changes its layout. Preserve keyboard and touch operation, focus handling, permissions, and navigation history.
- Keep Bomach's identity and semantic tokens. Cloudflare is a navigation and continuity reference, not a visual copy target.

## Shell discussion proposal

This is the recommended starting point for the design discussion, not an approved redesign. The goal is to borrow Cloudflare's navigation clarity and continuity while keeping Bomach's current brand, route permissions, and content workflows.

### Navigation and sidebar

- Keep one OS-owned sidebar and one route tree. Marketing should appear as a top-level, permission-filtered section in the shared navigation. Opening a Marketing destination changes the page route, not the application shell.
- Keep the sidebar hierarchy shallow: global destinations first, then a collapsible **Marketing** group. Within it, group the existing destinations by user task (for example pipeline and lead work, campaigns and content, team and governance). Confirm names and membership against the Marketing route inventory before implementing; do not rename public routes.
- Put global route search near the top of the sidebar and make Ctrl/Cmd+K open it from anywhere. Search results must be permission-filtered and navigate through the OS router. A recent-items or pinned-items area could improve repeat navigation, but should be agreed after checking whether it adds value beyond the existing sidebar pin feature.
- Keep the active destination visible in its parent group, expand the relevant group on direct navigation, and preserve the sidebar state across in-app Marketing navigation. Do not show an app-switch animation or a Marketing workspace choice.

### Responsive shell proposal

Use the existing cutovers as the initial test plan, then decide whether the navigation pattern should change after reviewing the screens:

| Viewport range   | Recommended starting behavior                                                                                      | Main question for review                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| 320–479px        | Compact 64px top bar; sidebar opens as a touch-friendly overlay drawer; keep labels and search inside the drawer.  | Ensure the 320px drawer and page title/actions remain usable without horizontal scrolling. |
| 480–699px        | Same compact top bar and overlay drawer, with more room for search and group labels.                               | Avoid introducing a tablet-only interaction that users must relearn.                       |
| 700–1099px       | Keep the compact top bar; use an overlay drawer so tables and page content retain width.                           | Test 900px before deciding whether a persistent narrow rail is actually better.            |
| 1100–1439px      | Persistent sidebar using the existing expanded/collapsed model; page title and actions stay in the content header. | Check whether the Cloudflare-style grouping remains scannable at 300px.                    |
| 1440px and wider | Same persistent model, with content width constrained for readability rather than stretched edge to edge.          | Use the extra width for content, not an unnecessarily wider navigation column.             |

At all sizes, keep menu controls operable by keyboard and touch, preserve focus when opening/closing the drawer, close the drawer after route selection, and respect reduced-motion settings. The existing review matrix remains 375, 600, 900, 1280, and 1600 CSS pixels, plus 320px, zoom/reflow, and breakpoint-edge checks.

### Header and footer proposal

- Treat the top bar as global application chrome: Bomach identity, mobile/tablet menu control, global search access, permitted notifications, and account utilities. Avoid duplicating Marketing-specific navigation or breadcrumbs there.
- Keep each route's page title, breadcrumb context, and primary action in the content header. The title/action responsive rule already documented in `interaction-standards.md` remains a useful starting point.
- Do not add a permanent page footer. It consumes vertical space and makes operational pages feel like public marketing pages. Keep account/profile and support utilities in a distinct bottom area of the sidebar or account menu; page-specific sticky action bars remain part of the workflow that needs them.
- Decide in the visual review whether desktop global utilities belong in the sidebar's top/bottom areas or in a slim top bar shared across all viewport sizes. Do not implement both competing arrangements.

### Suggested discussion decisions before code

1. Approve or adjust the mobile/tablet drawer versus persistent-rail breakpoint.
2. Confirm Marketing's sidebar group names and whether it needs recents/pins in addition to global search.
3. Choose one placement for global search, notifications, and profile utilities at desktop sizes.
4. Confirm that the authenticated product has no global page footer, while allowing route-level workflow action bars.
5. Review a shell-only prototype at the viewport matrix before moving Marketing page code.

Once the user confirms these choices, update the responsive shell standards and this plan before implementing the shared navigation changes.

## Related guidance

- [Port decisions](decisions.md)
- [Port architecture](architecture.md)
- [Porting plan](migration-plan.md)
- [Sidebar and route inventory](route-inventory.md)
- [Interaction standards](interaction-standards.md)
- [Data freshness](data-freshness.md)
