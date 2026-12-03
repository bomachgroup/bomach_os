import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'

import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { Alert } from '@/shared/ui/alert'
import { StatusChip } from '@/shared/ui/status-chip'
import { authApi } from '@/shared/auth/auth.api'
import {
  authSessionQueryOptions,
  hasPermission,
  type AuthenticatedSession,
} from '@/shared/auth/session'
import { SESSION_ESTABLISHED_KEY, SESSION_EXPIRED_NOTICE_KEY } from '@/shared/api/api-client'
import {
  NAVIGATION_CATEGORY_IDS,
  NAVIGATION_GROUPS,
  canVisitDestination,
  destinationForPath,
  type NavigationCategoryId,
  sidebarDestinationsFor,
  type NavigationGroup,
  type ProtectedDestination,
} from '@/app/navigation/route-manifest'
import { clearWorkspaceMemory, saveWorkspaceLocation } from '@/shared/auth/workspace-memory'
import { clearWorkspaceMode } from '@/shared/auth/workspace-mode'
import { ShellIcon } from './shell-icons'
import { NotificationCenter, NotificationDeliveryBridge } from './notification-center'
import {
  Sidebar,
  type SidebarFocusTarget,
  type SidebarPreferences,
  type SidebarView,
} from './sidebar'
import { CommandPalette } from './command-palette'
import { handleDrawerKeyDown, navigationGroupLabel } from './shell-utils'
import { displayName, initials } from './account-utils'
import { PageLayout } from '@/shared/ui/page-layout'
import { Skeleton } from '@/shared/ui/feedback-states'

const PREFERENCES_KEY = 'bomach.sidebar.preferences.v2'
const LEGACY_PREFERENCES_KEY = 'bomach.sidebar.preferences.v1'
const RECENT_DESTINATIONS_KEY = 'bomach.navigation.recent.v1'
const MAX_RECENT_DESTINATIONS = 8

function sidebarViewForPath(
  pathname: string,
  permissions?: AuthenticatedSession['permissions'],
): SidebarView {
  const destination = destinationForPath(pathname)
  if (!destination || (permissions && !canVisitDestination(destination, permissions))) return null
  switch (destination.group) {
    case 'Company':
      return 'Company'
    case 'HR/Admin':
      return 'HR'
    case 'Operations':
      return 'Operations'
    case 'Marketing & Sales':
      return 'Marketing'
    case 'Dashboard':
      return null
    default:
      return null
  }
}

function recentDestinationsKey(userId: string | number) {
  return `${RECENT_DESTINATIONS_KEY}:${userId}`
}

function readRecentDestinations(key: string) {
  try {
    const value = window.sessionStorage.getItem(key)
    const paths: unknown = value ? JSON.parse(value) : []
    return Array.isArray(paths)
      ? paths.filter((path): path is string => typeof path === 'string')
      : []
  } catch {
    return []
  }
}

function writeRecentDestinations(key: string, paths: string[]) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(paths))
  } catch {
    // Recent destinations are a convenience; navigation remains available without storage.
  }
}

const initialPreferences: SidebarPreferences = {
  collapsed: false,
  expandedGroups: ['Dashboard'],
  collapsedGroups: [],
  expandedCategories: [],
  collapsedCategories: [],
  pinnedPaths: [],
}

function loadPreferences(): SidebarPreferences {
  try {
    const currentRaw = window.localStorage.getItem(PREFERENCES_KEY)
    const isLegacyPreferences = currentRaw === null
    const raw = currentRaw ?? window.localStorage.getItem(LEGACY_PREFERENCES_KEY)
    if (!raw) return initialPreferences
    const parsed = JSON.parse(raw) as Partial<SidebarPreferences>
    return {
      collapsed: parsed.collapsed === true,
      expandedGroups: Array.isArray(parsed.expandedGroups)
        ? parsed.expandedGroups.filter((group): group is NavigationGroup =>
            NAVIGATION_GROUPS.includes(group as NavigationGroup),
          )
        : initialPreferences.expandedGroups,
      collapsedGroups: Array.isArray(parsed.collapsedGroups)
        ? parsed.collapsedGroups.filter((group): group is NavigationGroup =>
            NAVIGATION_GROUPS.includes(group as NavigationGroup),
          )
        : [],
      expandedCategories:
        !isLegacyPreferences && Array.isArray(parsed.expandedCategories)
          ? parsed.expandedCategories.filter((category): category is NavigationCategoryId =>
              NAVIGATION_CATEGORY_IDS.includes(category as NavigationCategoryId),
            )
          : [],
      collapsedCategories:
        !isLegacyPreferences && Array.isArray(parsed.collapsedCategories)
          ? parsed.collapsedCategories.filter((category): category is NavigationCategoryId =>
              NAVIGATION_CATEGORY_IDS.includes(category as NavigationCategoryId),
            )
          : [],
      pinnedPaths: Array.isArray(parsed.pinnedPaths)
        ? parsed.pinnedPaths.filter((path): path is string => typeof path === 'string')
        : [],
    }
  } catch {
    return initialPreferences
  }
}

function revealDestinationInPreferences(
  current: SidebarPreferences,
  destination: ProtectedDestination | undefined,
  availableDestinations?: readonly ProtectedDestination[],
): SidebarPreferences {
  if (!destination || destination.path === '/dashboard') return current
  if (
    availableDestinations &&
    !availableDestinations.some((item) => item.group === destination.group)
  ) {
    return current
  }

  const expandedGroups = current.expandedGroups.includes(destination.group)
    ? current.expandedGroups
    : [...current.expandedGroups, destination.group]
  const collapsedGroups = current.collapsedGroups.filter((group) => group !== destination.group)
  const categoryId = destination.navigationCategory
  const hasVisibleCategory = Boolean(
    categoryId &&
    (!availableDestinations ||
      availableDestinations.some(
        (item) => item.group === destination.group && item.navigationCategory === categoryId,
      )),
  )
  const expandedCategories =
    categoryId && hasVisibleCategory && !current.expandedCategories.includes(categoryId)
      ? [...current.expandedCategories, categoryId]
      : current.expandedCategories
  const collapsedCategories =
    categoryId && hasVisibleCategory
      ? current.collapsedCategories.filter((category) => category !== categoryId)
      : current.collapsedCategories

  if (
    expandedGroups === current.expandedGroups &&
    collapsedGroups === current.collapsedGroups &&
    expandedCategories === current.expandedCategories &&
    collapsedCategories === current.collapsedCategories
  ) {
    return current
  }
  return { ...current, expandedGroups, collapsedGroups, expandedCategories, collapsedCategories }
}

function savePreferences(preferences: SidebarPreferences) {
  try {
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences))
  } catch {
    // The navigation remains usable if browser storage is unavailable.
  }
}

function RouteTransitionSkeleton() {
  return (
    <div role="status" aria-label="Loading destination page" aria-busy="true" className="min-w-0">
      <div className="bg-surface border-border-subtle desktop:sticky desktop:top-16 desktop:z-20 border-b">
        <div
          aria-hidden="true"
          className="tablet:px-6 wide:px-8 mx-auto flex min-h-16 w-full max-w-[1440px] items-center gap-3 px-4 py-3"
        >
          <Skeleton className="size-10 shrink-0 motion-reduce:animate-none" />
          <Skeleton variant="title" className="h-7 w-2/5 max-w-60 motion-reduce:animate-none" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="phone:px-5 tablet:px-6 tablet:py-6 wide:px-8 wide:py-8 mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5"
      >
        <Skeleton className="rounded-control h-24 motion-reduce:animate-none" />
        <div className="tablet:grid-cols-2 desktop:grid-cols-3 grid grid-cols-1 gap-4">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="rounded-control h-28 motion-reduce:animate-none" />
          ))}
        </div>
        <Skeleton className="rounded-control h-56 motion-reduce:animate-none" />
      </div>
    </div>
  )
}

export function AppShell({ children }: { children?: ReactNode }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const locationHref = useRouterState({ select: (state) => state.location.href })
  const [pendingPathname, setPendingPathname] = useState<string | null>(null)
  const [expandedPathname, setExpandedPathname] = useState(pathname)
  const { data: session } = useQuery(authSessionQueryOptions())
  const [preferences, setPreferences] = useState<SidebarPreferences>(() =>
    revealDestinationInPreferences(loadPreferences(), destinationForPath(pathname)),
  )
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1100px)').matches)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [signOutOpen, setSignOutOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [sidebarViewOverride, setSidebarViewOverride] = useState<{
    pathname: string
    view: SidebarView
  } | null>(null)
  const [focusedNavigationGroup, setFocusedNavigationGroup] = useState<NavigationGroup | null>(null)
  const [sidebarFocusSequence, setSidebarFocusSequence] = useState(0)
  const drawerRef = useRef<HTMLDivElement>(null)
  const desktopSidebarRef = useRef<HTMLElement>(null)
  const drawerTriggerRef = useRef<HTMLButtonElement>(null)
  const searchTriggerRef = useRef<HTMLButtonElement>(null)
  const routeScrollPending = useRef(true)
  const pendingNavigationGroupFocus = useRef<NavigationGroup | null>(null)
  const pendingSidebarFocus = useRef<SidebarFocusTarget | null>(null)
  const previousDrawerOpen = useRef(false)
  const previousDesktopMode = useRef(isDesktop)
  const previousSidebarCollapsed = useRef(preferences.collapsed)
  const sidebarDestinations = useMemo(
    () => (session ? sidebarDestinationsFor(session.permissions) : []),
    [session],
  )
  const activePath = pendingPathname ?? pathname
  const selectedModule =
    sidebarViewOverride?.pathname === pathname
      ? sidebarViewOverride.view
      : sidebarViewForPath(pathname, session?.permissions)
  const recentPaths = useMemo(() => {
    if (!session) return []
    const key = recentDestinationsKey(session.user.id)
    const availablePaths = new Set(sidebarDestinations.map((destination) => destination.path))
    let paths = readRecentDestinations(key).filter((path) => availablePaths.has(path))
    const current = destinationForPath(pathname)
    if (current && availablePaths.has(current.path)) {
      paths = [current.path, ...paths.filter((path) => path !== current.path)]
    }
    return paths.slice(0, MAX_RECENT_DESTINATIONS)
  }, [pathname, session, sidebarDestinations])

  const selectSidebarModule = useCallback(
    (view: SidebarView) => setSidebarViewOverride({ pathname, view }),
    [pathname],
  )

  useEffect(() => {
    const unsubscribeBeforeNavigate = router.subscribe('onBeforeNavigate', (event) => {
      setPendingPathname((current) => {
        if (event.pathChanged) {
          setSidebarViewOverride(null)
          return event.toLocation.pathname
        }
        if (current === event.toLocation.pathname) return current
        return null
      })
    })
    const unsubscribeResolved = router.subscribe('onResolved', () => {
      routeScrollPending.current = true
      pendingNavigationGroupFocus.current = null
      setFocusedNavigationGroup(null)
      setPendingPathname(null)
      const resolvedPathname = router.state.location.pathname
      setExpandedPathname(resolvedPathname)
      setPreferences((current) =>
        revealDestinationInPreferences(
          current,
          destinationForPath(resolvedPathname),
          sidebarDestinations,
        ),
      )
    })

    return () => {
      unsubscribeBeforeNavigate()
      unsubscribeResolved()
    }
  }, [router, sidebarDestinations])

  useEffect(() => {
    savePreferences(preferences)
  }, [preferences])

  useEffect(() => {
    if (!session) return
    writeRecentDestinations(recentDestinationsKey(session.user.id), recentPaths)

    const destination = destinationForPath(pathname)
    if (!destination || !canVisitDestination(destination, session.permissions)) return
    saveWorkspaceLocation(session.user.id, 'os', locationHref)
  }, [locationHref, pathname, recentPaths, session])

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1100px)')
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches)
      if (event.matches) setDrawerOpen(false)
    }
    media.addEventListener('change', closeOnDesktop)
    return () => media.removeEventListener('change', closeOnDesktop)
  }, [])

  useEffect(() => {
    if (!drawerOpen) return
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    drawerRef.current?.querySelector<HTMLElement>('[data-drawer-close]')?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [drawerOpen])

  useLayoutEffect(() => {
    const drawerJustOpened = drawerOpen && !previousDrawerOpen.current
    const desktopModeChanged = isDesktop !== previousDesktopMode.current
    const sidebarCollapseChanged = preferences.collapsed !== previousSidebarCollapsed.current
    const groupFocusPending = pendingNavigationGroupFocus.current
    const sidebarFocusPending = pendingSidebarFocus.current
    previousDrawerOpen.current = drawerOpen
    previousDesktopMode.current = isDesktop
    previousSidebarCollapsed.current = preferences.collapsed

    if (
      !routeScrollPending.current &&
      !drawerJustOpened &&
      !desktopModeChanged &&
      !sidebarCollapseChanged &&
      !groupFocusPending &&
      !sidebarFocusPending
    ) {
      return
    }

    const sidebarRoot = isDesktop
      ? desktopSidebarRef.current
      : drawerOpen
        ? drawerRef.current
        : null
    const navigation = sidebarRoot?.querySelector<HTMLElement>('nav[aria-label="Main navigation"]')
    if (!navigation) return
    if (sidebarFocusPending) {
      const focusTarget = Array.from(
        navigation.querySelectorAll<HTMLElement>('[data-sidebar-focus]'),
      ).find((element) => element.dataset.sidebarFocus === sidebarFocusPending)
      if (!focusTarget) return
      const navigationBounds = navigation.getBoundingClientRect()
      const targetBounds = focusTarget.getBoundingClientRect()
      navigation.scrollTop = Math.max(
        0,
        navigation.scrollTop + targetBounds.top - navigationBounds.top - 12,
      )
      focusTarget.focus({ preventScroll: true })
      pendingSidebarFocus.current = null
      routeScrollPending.current = false
      return
    }
    if (groupFocusPending) {
      const groupLabel = `${navigationGroupLabel(groupFocusPending)} navigation group`
      const groupTrigger = Array.from(
        navigation.querySelectorAll<HTMLButtonElement>('button[aria-label]'),
      ).find((button) => button.getAttribute('aria-label') === groupLabel)
      if (!groupTrigger) return
      const navigationBounds = navigation.getBoundingClientRect()
      const groupBounds = groupTrigger.getBoundingClientRect()
      navigation.scrollTop = Math.max(
        0,
        navigation.scrollTop + groupBounds.top - navigationBounds.top - 12,
      )
      groupTrigger.focus({ preventScroll: true })
      pendingNavigationGroupFocus.current = null
      routeScrollPending.current = false
      return
    }
    const currentDestination = destinationForPath(pathname)
    const navigationLinks = Array.from(navigation.querySelectorAll<HTMLElement>('a[href]'))
    const activeLinks = Array.from(
      navigation.querySelectorAll<HTMLElement>('a[aria-current="page"]'),
    )
    const activeLink =
      navigationLinks.find(
        (link) =>
          !link.closest('[aria-label="Pinned destinations"]') &&
          (link.getAttribute('href') === pathname ||
            link.getAttribute('href') === currentDestination?.path),
      ) ??
      activeLinks.find((link) => !link.closest('[aria-label="Pinned destinations"]')) ??
      activeLinks[0]
    if (!activeLink) return
    routeScrollPending.current = false
    const activeRow = activeLink.closest<HTMLElement>('.nav-row') ?? activeLink
    const navigationBounds = navigation.getBoundingClientRect()
    const activeBounds = activeRow.getBoundingClientRect()
    if (drawerOpen) {
      const centeredScrollTop =
        navigation.scrollTop +
        activeBounds.top -
        navigationBounds.top -
        (navigation.clientHeight - activeBounds.height) / 2
      navigation.scrollTop = Math.max(0, centeredScrollTop)
      return
    }
    if (activeBounds.top < navigationBounds.top) {
      navigation.scrollTop -= navigationBounds.top - activeBounds.top
    } else if (activeBounds.bottom > navigationBounds.bottom) {
      navigation.scrollTop += activeBounds.bottom - navigationBounds.bottom
    }
  }, [
    drawerOpen,
    expandedPathname,
    isDesktop,
    pathname,
    preferences.collapsed,
    preferences.collapsedCategories,
    preferences.collapsedGroups,
    preferences.expandedCategories,
    preferences.expandedGroups,
    focusedNavigationGroup,
    selectedModule,
    sidebarFocusSequence,
  ])

  const focusNavigationGroup = useCallback((group: NavigationGroup, scrollIntoView: boolean) => {
    setFocusedNavigationGroup(group)
    pendingNavigationGroupFocus.current = scrollIntoView ? group : null
  }, [])

  const focusSidebarTarget = useCallback((target: SidebarFocusTarget) => {
    pendingSidebarFocus.current = target
    setSidebarFocusSequence((sequence) => sequence + 1)
  }, [])

  const updatePreferences = useCallback(
    (updater: (current: SidebarPreferences) => SidebarPreferences) => {
      setPreferences(updater)
    },
    [],
  )

  const openCommandPalette = useCallback(() => {
    setDrawerOpen(false)
    setCommandPaletteOpen(true)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openCommandPalette()
      }
      if (event.key === 'Escape' && drawerOpen && !commandPaletteOpen) setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [commandPaletteOpen, drawerOpen, openCommandPalette])

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSuccess: async () => {
      clearWorkspaceMemory(session?.user.id)
      if (session) {
        try {
          window.sessionStorage.removeItem(recentDestinationsKey(session.user.id))
        } catch {
          // Sign-out should not fail because browser storage is unavailable.
        }
      }
      window.sessionStorage.removeItem(SESSION_ESTABLISHED_KEY)
      window.sessionStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY)
      clearWorkspaceMode()
      queryClient.clear()
      setSignOutOpen(false)
      setProfileOpen(false)
      await navigate({ to: '/login' })
    },
  })

  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  if (!session) {
    return (
      <main className="bg-background flex min-h-svh items-center justify-center px-4" role="status">
        <span
          aria-hidden="true"
          className="border-primary size-8 animate-spin rounded-full border-4 border-r-transparent"
        />
        <span className="sr-only">Loading your workspace</span>
      </main>
    )
  }

  return (
    <div className="bg-background text-text-primary flex min-h-svh flex-col">
      <header
        aria-label="Workspace header"
        className="bg-surface border-border-subtle phone:px-4 tablet:px-6 sticky top-0 z-50 flex h-16 shrink-0 items-center gap-2 border-b px-3"
      >
        <div className="flex min-w-0 items-center gap-2">
          {!isDesktop ? (
            <Button
              ref={drawerTriggerRef}
              variant="ghost"
              size="icon"
              className="-ml-1"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls={drawerOpen ? 'workspace-navigation' : undefined}
              onClick={() => setDrawerOpen(true)}
            >
              <ShellIcon name="menu" className="size-5" />
            </Button>
          ) : null}
          <Link
            to="/dashboard"
            aria-label="Bomach OS home"
            className="focus-visible:shadow-focus-ring rounded-control flex min-w-0 items-center focus-visible:outline-none"
          >
            <img
              src="/bomach-logo.png"
              alt="Bomach OS"
              className="phone:w-[100px] h-9 w-[78px] shrink-0 object-contain object-left"
            />
          </Link>
        </div>

        <div className="phone:gap-2 ml-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="phone:px-3 min-h-10 px-2"
            ref={searchTriggerRef}
            aria-label="Search pages"
            title="Search pages (Ctrl/Cmd K)"
            onClick={openCommandPalette}
            leadingIcon={<ShellIcon name="search" className="size-[18px] shrink-0" />}
          >
            <span className="phone:inline hidden">Search</span>
            <kbd className="text-caption text-text-muted desktop:inline hidden">Ctrl/⌘ K</kbd>
          </Button>
          {hasPermission(session.permissions, 'notifications', 'list') ? (
            <NotificationCenter session={session} />
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Open profile for ${displayName(session)}`}
            aria-haspopup="dialog"
            aria-expanded={profileOpen}
            title="Your profile"
            onClick={() => setProfileOpen(true)}
          >
            <span className="bg-primary-subtle text-primary text-label flex size-9 items-center justify-center rounded-full font-semibold">
              {initials(session)}
            </span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          ref={desktopSidebarRef}
          id="desktop-navigation"
          className={`desktop:sticky desktop:top-16 desktop:z-30 desktop:flex desktop:h-[calc(100svh-4rem)] desktop:shrink-0 hidden transition-[width] duration-200 ease-in-out motion-reduce:transition-none ${preferences.collapsed ? 'desktop:w-[72px]' : 'desktop:w-[300px]'}`}
        >
          <Sidebar
            activePath={activePath}
            expandedPath={expandedPathname}
            destinations={sidebarDestinations}
            preferences={preferences}
            onPreferencesChange={updatePreferences}
            onOpenSearch={openCommandPalette}
            onNavigate={closeDrawer}
            focusedGroup={focusedNavigationGroup}
            onFocusGroup={focusNavigationGroup}
            selectedModule={selectedModule}
            onSelectModule={selectSidebarModule}
            onFocusSidebarTarget={focusSidebarTarget}
            onToggleCollapse={() =>
              updatePreferences((current) => ({ ...current, collapsed: !current.collapsed }))
            }
          />
        </aside>

        <div className="flex min-h-[calc(100svh-4rem)] min-w-0 flex-1 flex-col">
          <main className="min-w-0 flex-1">
            {pendingPathname ? <RouteTransitionSkeleton /> : (children ?? <Outlet />)}
          </main>
          {hasPermission(session.permissions, 'notifications', 'list') ? (
            <NotificationDeliveryBridge session={session} />
          ) : null}
        </div>
      </div>

      {drawerOpen ? (
        <div className="desktop:hidden fixed inset-0 z-[60]">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 size-full cursor-default bg-neutral-900/45"
            onClick={closeDrawer}
          />
          <div
            ref={drawerRef}
            id="workspace-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            className="bg-surface shadow-elevation-lg relative flex h-dvh w-[min(300px,calc(100vw-2.5rem))] max-w-full flex-col"
            onKeyDown={handleDrawerKeyDown}
          >
            <Sidebar
              activePath={activePath}
              expandedPath={expandedPathname}
              destinations={sidebarDestinations}
              preferences={{ ...preferences, collapsed: false }}
              onPreferencesChange={updatePreferences}
              onOpenSearch={openCommandPalette}
              onNavigate={closeDrawer}
              onCloseDrawer={closeDrawer}
              focusedGroup={focusedNavigationGroup}
              onFocusGroup={focusNavigationGroup}
              selectedModule={selectedModule}
              onSelectModule={selectSidebarModule}
              onFocusSidebarTarget={focusSidebarTarget}
            />
          </div>
        </div>
      ) : null}

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        destinations={sidebarDestinations}
        recentPaths={recentPaths}
        activePath={activePath}
        returnFocusRef={searchTriggerRef}
        onSelect={(destination) => {
          updatePreferences((current) => ({
            ...current,
            expandedGroups: [...new Set([...current.expandedGroups, destination.group])],
            collapsedGroups: current.collapsedGroups.filter((group) => group !== destination.group),
            ...(destination.navigationCategory
              ? {
                  expandedCategories: [
                    ...new Set([...current.expandedCategories, destination.navigationCategory]),
                  ],
                  collapsedCategories: current.collapsedCategories.filter(
                    (category) => category !== destination.navigationCategory,
                  ),
                }
              : {}),
          }))
          void navigate({ to: destination.path as never })
        }}
      />

      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        session={session}
        onSignOut={() => {
          setProfileOpen(false)
          setSignOutOpen(true)
        }}
      />

      <Dialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        title="Sign out of Bomach OS?"
        description="This will close your current session on this device."
        size="sm"
        fitContent
        compactOnMobile
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setSignOutOpen(false)}
              disabled={logoutMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={logoutMutation.isPending}
              onClick={() => logoutMutation.mutate()}
            >
              Sign out
            </Button>
          </>
        }
      >
        {logoutMutation.error ? (
          <Alert tone="danger" title="Could not sign out">
            Check your connection and try again.
          </Alert>
        ) : (
          <div className="rounded-control border-border-subtle bg-surface-muted flex items-center gap-3 border p-3">
            <span className="text-danger-foreground bg-surface flex size-9 shrink-0 items-center justify-center rounded-full">
              <ShellIcon name="logout" className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="text-caption text-text-secondary">Signed in as</p>
              <p className="text-body-sm text-text-primary truncate font-semibold">
                {session.user.email}
              </p>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}

function ProfileDialog({
  open,
  onOpenChange,
  session,
  onSignOut,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: AuthenticatedSession
  onSignOut: () => void
}) {
  const name = displayName(session)
  const roleNames = session.roles.map((role) => role.name).filter(Boolean)

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Your profile"
      description="Account details and profile access"
      size="sm"
      fitContent
      compactOnMobile
      footer={
        <div className="phone:flex-row phone:justify-between flex w-full flex-col gap-2">
          <Link
            to="/dashboard/my-profile"
            className="border-border-strong bg-surface text-primary focus-visible:shadow-focus-ring rounded-control text-label hover:bg-surface-muted phone:w-auto inline-flex min-h-11 w-full items-center justify-center gap-2 border px-4 font-semibold transition-colors focus-visible:outline-none"
            onClick={() => onOpenChange(false)}
          >
            <ShellIcon name="user" className="size-4" />
            View full profile
          </Link>
          <Button
            variant="danger"
            leadingIcon={<ShellIcon name="logout" className="size-4" />}
            className="phone:w-auto w-full"
            onClick={() => {
              onOpenChange(false)
              onSignOut()
            }}
          >
            Sign out
          </Button>
        </div>
      }
    >
      <div className="bg-surface-muted/35 border-border-strong rounded-surface flex items-center gap-4 border p-4">
        <span
          className="bg-primary-subtle text-primary text-h2 ring-primary/15 flex size-14 shrink-0 items-center justify-center rounded-full font-semibold ring-1"
          aria-hidden="true"
        >
          {initials(session)}
        </span>
        <div className="min-w-0">
          <p className="text-h3 truncate font-semibold">{name}</p>
          <p className="text-body-sm text-text-secondary mt-0.5 truncate">{session.user.email}</p>
          <p className="text-body-sm text-text-secondary mt-1 truncate">
            {session.employee.designation || 'Bomach OS account'}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusChip
              label={session.user.is_verified ? 'Verified' : 'Not verified'}
              tone={session.user.is_verified ? 'success' : 'warning'}
              dense
            />
            {typeof session.employee.is_active === 'boolean' ? (
              <StatusChip
                label={session.employee.is_active ? 'Active' : 'Inactive'}
                tone={session.employee.is_active ? 'success' : 'danger'}
                dense
              />
            ) : null}
          </div>
        </div>
      </div>
      {roleNames.length > 0 ? (
        <section className="mt-5" aria-labelledby="account-roles-heading">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 id="account-roles-heading" className="text-label font-semibold">
              Access roles
            </h3>
            <span className="text-caption text-text-secondary">
              {roleNames.length} {roleNames.length === 1 ? 'role' : 'roles'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {roleNames.map((role) => (
              <span
                key={role}
                className="bg-primary-subtle text-primary rounded-pill text-caption ring-primary/15 px-3 py-1 ring-1"
              >
                {role}
              </span>
            ))}
          </div>
        </section>
      ) : null}
    </Dialog>
  )
}

export function ComingSoonPage({ destination }: { destination: ProtectedDestination }) {
  return (
    <PageLayout title={destination.title}>
      <section
        className="bg-surface border-border-subtle shadow-elevation-sm rounded-surface phone:p-6 flex items-center gap-4 border p-5"
        aria-labelledby="coming-soon-title"
      >
        <div className="bg-primary-subtle text-primary rounded-control flex size-11 shrink-0 items-center justify-center">
          <ShellIcon name={destination.icon} className="size-5" />
        </div>
        <h2 id="coming-soon-title" className="text-label font-semibold">
          This page is coming soon
        </h2>
      </section>
    </PageLayout>
  )
}

export function NoAccessContent() {
  return (
    <PageLayout title="No available workspace page">
      <div className="mx-auto max-w-2xl">
        <section className="bg-surface border-border-subtle shadow-elevation-sm rounded-surface phone:p-6 tablet:p-8 border p-5">
          <div className="bg-warning-subtle text-warning-foreground rounded-control mb-5 flex size-11 items-center justify-center">
            <ShellIcon name="shield" className="size-5" />
          </div>
          <p className="text-body-sm text-text-secondary">
            Your account does not currently have access to any workspace pages. Contact your
            administrator if you need access.
          </p>
        </section>
      </div>
    </PageLayout>
  )
}
