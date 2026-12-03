import { useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'

import { Button } from '@/shared/ui/button'
import { Tooltip } from '@/shared/ui/tooltip'
import {
  destinationForPath,
  NAVIGATION_CATEGORIES,
  NAVIGATION_GROUPS,
  type NavigationCategoryId,
  type NavigationGroup,
  type NavigationSection,
  type ProtectedDestination,
} from '@/app/navigation/route-manifest'
import { ShellIcon } from './shell-icons'
import { navigationGroupLabel } from './shell-utils'

export interface SidebarPreferences {
  collapsed: boolean
  expandedGroups: NavigationGroup[]
  collapsedGroups: NavigationGroup[]
  expandedCategories: NavigationCategoryId[]
  collapsedCategories: NavigationCategoryId[]
  pinnedPaths: string[]
}

function navigationTitle(destination: ProtectedDestination) {
  return destination.navigationLabel ?? destination.title
}

const sectionTone: Record<
  NavigationSection,
  { text: string; active: string; border: string; guide: string; branch: string; dot: string }
> = {
  Workspace: {
    text: 'text-primary',
    active: 'bg-primary-subtle/80',
    border: 'border-primary/20',
    guide: 'border-primary-soft/80',
    branch: 'bg-primary/40',
    dot: 'bg-primary',
  },
  People: {
    text: 'text-nav-area-people',
    active: 'bg-nav-area-people-soft',
    border: 'border-nav-area-people-line',
    guide: 'border-nav-area-people-line',
    branch: 'bg-nav-area-people/45',
    dot: 'bg-nav-area-people',
  },
  Operations: {
    text: 'text-nav-area-operations',
    active: 'bg-nav-area-operations-soft',
    border: 'border-nav-area-operations-line',
    guide: 'border-nav-area-operations-line',
    branch: 'bg-nav-area-operations/45',
    dot: 'bg-nav-area-operations',
  },
  Revenue: {
    text: 'text-nav-area-revenue',
    active: 'bg-nav-area-revenue-soft',
    border: 'border-nav-area-revenue-line',
    guide: 'border-nav-area-revenue-line',
    branch: 'bg-nav-area-revenue/45',
    dot: 'bg-nav-area-revenue',
  },
  Insights: {
    text: 'text-nav-area-insights',
    active: 'bg-nav-area-insights-soft',
    border: 'border-nav-area-insights-line',
    guide: 'border-nav-area-insights-line',
    branch: 'bg-nav-area-insights/45',
    dot: 'bg-nav-area-insights',
  },
}

export type SidebarModule = 'Company' | 'HR' | 'Operations' | 'Marketing'
export type SidebarView = SidebarModule | null
export type SidebarFocusTarget = 'areas' | 'favorites' | 'my-work' | `module-${SidebarModule}`

const marketingTone = {
  text: 'text-nav-area-marketing',
  active: 'bg-nav-area-marketing-soft',
  border: 'border-nav-area-marketing-line',
  guide: 'border-nav-area-marketing-line',
  branch: 'bg-nav-area-marketing/45',
  dot: 'bg-nav-area-marketing',
}

const moduleDefinitions: Record<
  SidebarModule,
  { group: NavigationGroup; section: NavigationSection; icon: string }
> = {
  Company: { group: 'Company', section: 'Workspace', icon: 'building' },
  HR: { group: 'HR/Admin', section: 'People', icon: 'people' },
  Operations: { group: 'Operations', section: 'Operations', icon: 'briefcase' },
  Marketing: { group: 'Marketing & Sales', section: 'Revenue', icon: 'broadcast' },
}

const moduleTone: Record<SidebarModule, (typeof sectionTone)[NavigationSection]> = {
  Company: sectionTone.Workspace,
  HR: sectionTone.People,
  Operations: sectionTone.Operations,
  Marketing: marketingTone,
}

const deferredModules = [
  { id: 'Services', label: 'Services', icon: 'briefcase', disabled: true },
  { id: 'Finance', label: 'Finance', icon: 'money', disabled: true },
] as const

type SidebarAreaEntry =
  | {
      id: SidebarModule
      label: SidebarModule
      icon: string
      disabled: false
    }
  | (typeof deferredModules)[number]

export function Sidebar({
  activePath,
  expandedPath = activePath,
  destinations,
  preferences,
  onPreferencesChange,
  onOpenSearch,
  onNavigate,
  onCloseDrawer,
  onToggleCollapse,
  focusedGroup,
  onFocusGroup,
  selectedModule,
  onSelectModule,
  onFocusSidebarTarget,
}: {
  activePath: string
  expandedPath?: string
  destinations: ProtectedDestination[]
  preferences: SidebarPreferences
  onPreferencesChange: (updater: (current: SidebarPreferences) => SidebarPreferences) => void
  onOpenSearch: () => void
  onNavigate: () => void
  onCloseDrawer?: () => void
  onToggleCollapse?: () => void
  focusedGroup?: NavigationGroup | null
  onFocusGroup?: (group: NavigationGroup, scrollIntoView: boolean) => void
  selectedModule: SidebarView
  onSelectModule: (module: SidebarView) => void
  onFocusSidebarTarget: (target: SidebarFocusTarget) => void
}) {
  const collapsed = preferences.collapsed && !onCloseDrawer
  const currentDestination = destinationForPath(expandedPath)
  const activeDestination = destinationForPath(activePath)
  const pinned = destinations.filter((item) => preferences.pinnedPaths.includes(item.path))
  const areaEntries: SidebarAreaEntry[] = [
    ...(['Company', 'HR', 'Operations', 'Marketing'] as const)
      .filter((module) =>
        destinations.some((item) => item.group === moduleDefinitions[module].group),
      )
      .map((module) => ({
        id: module,
        label: module,
        icon: moduleDefinitions[module].icon,
        disabled: false as const,
      })),
    ...deferredModules,
  ]
  const selectedDefinition = selectedModule ? moduleDefinitions[selectedModule] : null
  const selectedTone = selectedModule ? moduleTone[selectedModule] : null
  const myWorkDestinations = destinations.filter(
    (item) => item.group === 'Dashboard' && item.path !== '/dashboard',
  )
  const defaultMyWorkCategory = NAVIGATION_CATEGORIES.Dashboard.find((category) =>
    myWorkDestinations.some((destination) => destination.navigationCategory === category.id),
  )
  const defaultExpandedCategories = new Set(
    NAVIGATION_GROUPS.map(
      (group) =>
        NAVIGATION_CATEGORIES[group].find((category) =>
          destinations.some(
            (destination) =>
              destination.group === group && destination.navigationCategory === category.id,
          ),
        )?.id,
    ).filter((category): category is NavigationCategoryId => Boolean(category)),
  )

  function selectModule(module: SidebarModule | null) {
    onSelectModule(module)
    onFocusSidebarTarget(module ? `module-${module}` : 'areas')
    if (collapsed) {
      onPreferencesChange((current) => ({ ...current, collapsed: false }))
    }
    if (module) {
      const group = moduleDefinitions[module].group
      onPreferencesChange((current) => ({
        ...current,
        expandedGroups: [...new Set([...current.expandedGroups, group])],
        collapsedGroups: current.collapsedGroups.filter((item) => item !== group),
      }))
    }
  }

  function focusShortcut(target: 'favorites' | 'my-work') {
    onFocusSidebarTarget(target)
    if (collapsed) {
      onPreferencesChange((current) => ({ ...current, collapsed: false }))
    }
  }

  function toggleGroup(group: NavigationGroup) {
    onFocusGroup?.(group, collapsed)
    if (collapsed) {
      onPreferencesChange((current) => ({
        ...current,
        collapsed: false,
        expandedGroups: [...new Set([...current.expandedGroups, group])],
        collapsedGroups: current.collapsedGroups.filter((item) => item !== group),
      }))
      return
    }
    const isOpen =
      preferences.expandedGroups.includes(group) ||
      (currentDestination?.group === group && !preferences.collapsedGroups.includes(group))
    onPreferencesChange((current) => ({
      ...current,
      expandedGroups: isOpen
        ? current.expandedGroups.filter((item) => item !== group)
        : [...current.expandedGroups, group],
      collapsedGroups: isOpen
        ? [...new Set([...current.collapsedGroups, group])]
        : current.collapsedGroups.filter((item) => item !== group),
    }))
  }

  function togglePin(path: string) {
    onPreferencesChange((current) => ({
      ...current,
      pinnedPaths: current.pinnedPaths.includes(path)
        ? current.pinnedPaths.filter((item) => item !== path)
        : [...current.pinnedPaths, path],
    }))
  }

  function activateDestination(item: ProtectedDestination) {
    onPreferencesChange((current) => ({
      ...current,
      expandedGroups: [...new Set([...current.expandedGroups, item.group])],
      collapsedGroups: current.collapsedGroups.filter((group) => group !== item.group),
      ...(item.navigationCategory
        ? {
            expandedCategories: [
              ...new Set([...current.expandedCategories, item.navigationCategory]),
            ],
            collapsedCategories: current.collapsedCategories.filter(
              (category) => category !== item.navigationCategory,
            ),
          }
        : {}),
    }))
    onNavigate()
  }

  function toggleCategory(category: NavigationCategoryId) {
    const defaultOpen =
      defaultExpandedCategories.has(category) && preferences.expandedCategories.length === 0
    const isOpen =
      preferences.expandedCategories.includes(category) ||
      (defaultOpen && !preferences.collapsedCategories.includes(category)) ||
      (currentDestination?.navigationCategory === category &&
        !preferences.collapsedCategories.includes(category))
    onPreferencesChange((current) => ({
      ...current,
      expandedCategories: isOpen
        ? current.expandedCategories.filter((item) => item !== category)
        : [...current.expandedCategories, category],
      collapsedCategories: isOpen
        ? [...new Set([...current.collapsedCategories, category])]
        : current.collapsedCategories.filter((item) => item !== category),
    }))
  }

  return (
    <div className="bg-surface border-border-subtle flex h-full min-h-0 w-full flex-col border-r">
      {onCloseDrawer ? (
        <div className="border-border-subtle flex h-14 shrink-0 items-center justify-between border-b px-4">
          <span className="text-label font-semibold">Navigation</span>
          <Button
            data-drawer-close
            variant="ghost"
            size="icon"
            aria-label="Close navigation menu"
            onClick={onCloseDrawer}
          >
            <ShellIcon name="close" className="size-5" />
          </Button>
        </div>
      ) : null}

      <div className={`relative z-30 shrink-0 px-3 pt-3 ${collapsed ? 'flex justify-center' : ''}`}>
        {collapsed ? (
          <Button
            variant="outline"
            size="icon"
            aria-label="Search pages"
            title="Search pages (Ctrl/Cmd K)"
            onClick={onOpenSearch}
            leadingIcon={<ShellIcon name="search" className="size-[18px] shrink-0" />}
          />
        ) : (
          <Button
            variant="outline"
            className="min-h-10 w-full justify-start gap-2 px-3"
            aria-label="Search pages"
            title="Search pages (Ctrl/Cmd K)"
            onClick={onOpenSearch}
            leadingIcon={<ShellIcon name="search" className="size-[18px] shrink-0" />}
          >
            <span className="min-w-0 flex-1 truncate text-left">Search pages</span>
            <kbd className="bg-surface-muted text-text-muted rounded-xs px-1.5 py-0.5 text-[10px]">
              Ctrl/⌘ K
            </kbd>
          </Button>
        )}
      </div>

      <nav
        aria-label="Main navigation"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-3 pb-4"
      >
        {collapsed ? (
          <div className="flex flex-col items-center gap-1" aria-label="Navigation shortcuts">
            <Tooltip content="All modules" placement="right" showDelayMs={1000}>
              <button
                type="button"
                className={`nav-area-rail-button rounded-control focus-visible:shadow-focus-ring flex size-11 items-center justify-center border transition-colors focus-visible:outline-none ${selectedModule === null ? 'bg-primary-subtle border-primary/20 text-primary' : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary border-transparent'}`}
                aria-label="All modules"
                aria-pressed={selectedModule === null}
                onClick={() => selectModule(null)}
              >
                <ShellIcon name="workspace" className="size-5" />
              </button>
            </Tooltip>
            {areaEntries.map((entry) => {
              const tone = entry.disabled ? null : moduleTone[entry.id]
              const active = !entry.disabled && selectedModule === entry.id
              const button = (
                <button
                  type="button"
                  disabled={entry.disabled}
                  className={`nav-area-rail-button rounded-control focus-visible:shadow-focus-ring flex size-11 items-center justify-center border transition-colors focus-visible:outline-none ${entry.disabled ? 'text-text-muted cursor-not-allowed border-transparent opacity-45' : active && tone ? `${tone.active} ${tone.border} ${tone.text}` : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary border-transparent'}`}
                  aria-label={
                    entry.disabled ? `${entry.label}, coming soon` : `${entry.label} module`
                  }
                  aria-pressed={entry.disabled ? undefined : active}
                  onClick={entry.disabled ? undefined : () => selectModule(entry.id)}
                >
                  <ShellIcon name={entry.icon} className="size-5" />
                </button>
              )
              return (
                <Tooltip
                  key={entry.id}
                  content={entry.disabled ? `${entry.label} · Coming soon` : entry.label}
                  placement="right"
                  showDelayMs={1000}
                >
                  {button}
                </Tooltip>
              )
            })}
            {selectedModule === null && (pinned.length > 0 || myWorkDestinations.length > 0) ? (
              <span className="bg-border-subtle my-2 h-px w-8" aria-hidden="true" />
            ) : null}
            {selectedModule === null && pinned.length > 0 ? (
              <Tooltip content="Favorites" placement="right" showDelayMs={1000}>
                <button
                  type="button"
                  className="nav-area-rail-button text-text-secondary hover:bg-surface-muted hover:text-primary focus-visible:shadow-focus-ring rounded-control flex size-11 items-center justify-center border border-transparent focus-visible:outline-none"
                  aria-label="Focus Favorites"
                  onClick={() => focusShortcut('favorites')}
                >
                  <ShellIcon name="pin" className="size-5" />
                </button>
              </Tooltip>
            ) : null}
            {selectedModule === null && myWorkDestinations.length > 0 ? (
              <Tooltip content="My Work" placement="right" showDelayMs={1000}>
                <button
                  type="button"
                  className="nav-area-rail-button text-text-secondary hover:bg-surface-muted hover:text-primary focus-visible:shadow-focus-ring rounded-control flex size-11 items-center justify-center border border-transparent focus-visible:outline-none"
                  aria-label="Focus My Work"
                  onClick={() => focusShortcut('my-work')}
                >
                  <ShellIcon name="task" className="size-5" />
                </button>
              </Tooltip>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {selectedModule === null && pinned.length > 0 ? (
              <section
                aria-label="Favorites"
                data-sidebar-focus="favorites"
                tabIndex={-1}
                className="bg-surface-muted/35 border-border-subtle rounded-surface border p-2 focus-visible:outline-none"
              >
                <h2 className="text-overline text-text-muted flex items-center gap-2 px-2 pt-1 pb-2">
                  <ShellIcon name="pin" className="size-3.5" />
                  FAVORITES
                </h2>
                <div className="space-y-1">
                  {pinned.map((item) => (
                    <NavigationLink
                      key={`pinned-${item.path}`}
                      destination={item}
                      activePath={activePath}
                      collapsed={false}
                      onNavigate={() => activateDestination(item)}
                      pinned
                      onTogglePin={togglePin}
                      suppressCurrent
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {selectedModule === null && myWorkDestinations.length > 0 ? (
              <section
                aria-label="My Work"
                data-sidebar-focus="my-work"
                tabIndex={-1}
                className="focus-visible:outline-none"
              >
                <h2 className="text-overline text-text-muted flex items-center gap-2 px-3 pt-1 pb-2">
                  <ShellIcon name="task" className="size-3.5" />
                  MY WORK
                  <span className="bg-border-subtle h-px flex-1" aria-hidden="true" />
                </h2>
                <div className="border-primary-soft/80 relative ml-2 space-y-1 border-l pl-2">
                  {NAVIGATION_CATEGORIES.Dashboard.map((category) => {
                    const entries = myWorkDestinations.filter(
                      (item) => item.navigationCategory === category.id,
                    )
                    if (entries.length === 0) return null
                    const categoryCurrent = currentDestination?.navigationCategory === category.id
                    const categoryExpanded =
                      preferences.expandedCategories.includes(category.id) ||
                      (preferences.expandedCategories.length === 0 &&
                        category.id === defaultMyWorkCategory?.id &&
                        !preferences.collapsedCategories.includes(category.id)) ||
                      (categoryCurrent && !preferences.collapsedCategories.includes(category.id))
                    return (
                      <div key={category.id}>
                        <button
                          type="button"
                          className={`nav-category-trigger focus-visible:shadow-focus-ring rounded-control text-caption flex min-h-9 w-full items-center gap-2 px-2.5 text-left font-semibold transition-colors focus-visible:outline-none ${categoryCurrent ? 'text-primary' : 'text-text-muted hover:bg-surface-muted hover:text-text-primary'}`}
                          aria-label={`${category.label} navigation subgroup`}
                          aria-expanded={categoryExpanded}
                          onClick={() => toggleCategory(category.id)}
                        >
                          <span className="min-w-0 flex-1 leading-snug whitespace-normal">
                            {category.label}
                          </span>
                          <ShellIcon
                            name={categoryExpanded ? 'chevron-down' : 'chevron'}
                            className="size-3.5 shrink-0 transition-transform"
                          />
                        </button>
                        {categoryExpanded ? (
                          <div className="border-primary-soft/80 mt-0.5 ml-2 space-y-1 border-l pl-2">
                            {entries.map((item) => (
                              <div key={item.path} className="relative">
                                <span
                                  className="bg-primary/40 absolute top-1/2 -left-2 h-px w-[18px]"
                                  aria-hidden="true"
                                />
                                <NavigationLink
                                  destination={item}
                                  activePath={activePath}
                                  collapsed={false}
                                  onNavigate={() => activateDestination(item)}
                                  pinned={preferences.pinnedPaths.includes(item.path)}
                                  onTogglePin={togglePin}
                                />
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </section>
            ) : null}

            {selectedModule === null ? (
              <section
                aria-label="Business modules"
                data-sidebar-focus="areas"
                tabIndex={-1}
                className="focus-visible:outline-none"
              >
                <h2 className="text-overline text-text-muted px-3 pt-2 pb-2">MODULES</h2>
                <div className="space-y-1">
                  {areaEntries.map((entry) => {
                    const tone = entry.disabled ? null : moduleTone[entry.id]
                    const active = !entry.disabled && selectedModule === entry.id
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        disabled={entry.disabled}
                        className={`rounded-control text-label flex min-h-11 w-full items-center gap-3 px-3 text-left font-semibold transition-colors ${entry.disabled ? 'text-text-muted cursor-not-allowed opacity-60' : `${tone?.text} hover:bg-surface-muted`}`}
                        aria-label={
                          entry.disabled ? `${entry.label}, coming soon` : `${entry.label} module`
                        }
                        aria-pressed={entry.disabled ? undefined : active}
                        onClick={entry.disabled ? undefined : () => selectModule(entry.id)}
                      >
                        <ShellIcon name={entry.icon} className="size-[18px] shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        {entry.disabled ? (
                          <span className="bg-surface-muted text-caption text-text-muted rounded-pill shrink-0 px-2 py-1 font-medium">
                            Coming soon
                          </span>
                        ) : (
                          <ShellIcon name="chevron" className="size-4 shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            ) : (
              <section
                aria-label={`${selectedModule} navigation`}
                data-sidebar-focus={`module-${selectedModule}`}
                tabIndex={-1}
                className="focus-visible:outline-none"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-text-secondary mb-2 min-h-9 justify-start gap-2 px-2"
                  aria-label="Back to all modules"
                  onClick={() => selectModule(null)}
                  leadingIcon={<ShellIcon name="chevron" className="size-4 rotate-180" />}
                >
                  All modules
                </Button>
                <h2
                  className={`text-overline flex items-center gap-2 px-3 pt-1 pb-2 ${selectedTone?.text}`}
                >
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${selectedTone?.dot}`}
                    aria-hidden="true"
                  />
                  <span>{selectedModule.toUpperCase()}</span>
                  <span className="bg-border-subtle h-px flex-1" aria-hidden="true" />
                </h2>
              </section>
            )}
          </div>
        )}

        {!collapsed && selectedModule !== null && selectedDefinition
          ? [selectedDefinition].map(({ group }) => {
              const tone = selectedTone ?? sectionTone.Workspace
              const sectionDestinations = destinations.filter((item) => item.group === group)
              const primaryDestinations = sectionDestinations.filter(
                (item) => item.path === '/dashboard',
              )
              const groups = sectionDestinations.some((item) => item.path !== '/dashboard')
                ? [group]
                : []
              if (groups.length === 0 && primaryDestinations.length === 0) return null
              return (
                <section
                  key={selectedModule}
                  aria-label={`${selectedModule} pages`}
                  className="mb-4"
                >
                  <div
                    className={`relative space-y-1 ${collapsed ? '' : `ml-2 border-l ${tone.guide} pl-2`}`}
                  >
                    {primaryDestinations.map((item) => (
                      <div key={item.path} className="relative">
                        {!collapsed ? (
                          <span
                            className={`absolute top-1/2 -left-2 h-px w-[18px] ${tone.branch}`}
                            aria-hidden="true"
                          />
                        ) : null}
                        <NavigationLink
                          destination={item}
                          activePath={activePath}
                          collapsed={collapsed}
                          onNavigate={() => activateDestination(item)}
                          pinned={preferences.pinnedPaths.includes(item.path)}
                          onTogglePin={togglePin}
                        />
                      </div>
                    ))}
                    {groups.map((group) => {
                      const entries = sectionDestinations.filter(
                        (item) => item.group === group && item.path !== '/dashboard',
                      )
                      const moduleGroupView = true
                      const groupTone = selectedTone ?? tone
                      const expanded =
                        moduleGroupView ||
                        preferences.expandedGroups.includes(group) ||
                        (currentDestination?.group === group &&
                          currentDestination.path !== '/dashboard' &&
                          !preferences.collapsedGroups.includes(group)) ||
                        (Boolean(onCloseDrawer) &&
                          currentDestination?.group === group &&
                          currentDestination.path !== '/dashboard')
                      const groupLabel =
                        group === 'Marketing & Sales' ? 'Marketing' : navigationGroupLabel(group)
                      const groupIcon =
                        group === 'Dashboard'
                          ? 'task'
                          : group === 'Company'
                            ? 'building'
                            : group === 'Operations'
                              ? 'briefcase'
                              : group === 'Marketing & Sales'
                                ? 'broadcast'
                                : 'people'
                      const activeGroup =
                        (activeDestination?.group === group &&
                          activeDestination.path !== '/dashboard') ||
                        focusedGroup === group
                      const categories = NAVIGATION_CATEGORIES[group]
                        .map((category) => ({
                          ...category,
                          entries: entries.filter(
                            (item) => item.navigationCategory === category.id,
                          ),
                        }))
                        .filter((category) => category.entries.length > 0)
                      const directEntries = entries.filter((item) => !item.navigationCategory)
                      return (
                        <div key={group} className="relative">
                          {!collapsed && !moduleGroupView ? (
                            <span
                              className={`absolute top-[22px] -left-2 h-px w-[18px] ${groupTone.branch}`}
                              aria-hidden="true"
                            />
                          ) : null}
                          {!moduleGroupView ? (
                            <button
                              type="button"
                              className={`nav-group-trigger focus-visible:shadow-focus-ring rounded-control text-label flex min-h-11 w-full items-center gap-3 border px-3 text-left font-semibold transition-colors focus-visible:outline-none ${activeGroup ? `${groupTone.border} ${groupTone.active} ${groupTone.text}` : 'text-text-secondary hover:border-border-subtle hover:bg-surface-muted hover:text-text-primary border-transparent'} ${collapsed ? 'justify-center px-0' : ''}`}
                              aria-label={`${groupLabel} navigation group`}
                              aria-expanded={!collapsed && expanded}
                              title={collapsed ? groupLabel : undefined}
                              onClick={() => toggleGroup(group)}
                            >
                              <ShellIcon
                                name={groupIcon}
                                className={`size-[19px] shrink-0 ${groupTone.text}`}
                              />
                              {!collapsed ? (
                                <>
                                  <span className="min-w-0 flex-1 truncate">{groupLabel}</span>
                                  <ShellIcon
                                    name={expanded ? 'chevron-down' : 'chevron'}
                                    className="size-4 transition-transform"
                                  />
                                </>
                              ) : null}
                            </button>
                          ) : null}
                          {expanded && !collapsed ? (
                            <div className={`mt-1 ml-5 space-y-1 border-l pl-2 ${groupTone.guide}`}>
                              {directEntries.map((item) => (
                                <div key={item.path} className="relative">
                                  <span
                                    className={`absolute top-1/2 -left-2 h-px w-[18px] ${groupTone.branch}`}
                                    aria-hidden="true"
                                  />
                                  <NavigationLink
                                    destination={item}
                                    activePath={activePath}
                                    collapsed={false}
                                    onNavigate={() => activateDestination(item)}
                                    pinned={preferences.pinnedPaths.includes(item.path)}
                                    onTogglePin={togglePin}
                                  />
                                </div>
                              ))}
                              {categories.map((category) => {
                                const categoryCurrent =
                                  currentDestination?.navigationCategory === category.id
                                const categoryActive =
                                  activeDestination?.navigationCategory === category.id
                                const firstCategoryDefaultsOpen =
                                  category.id === categories[0]?.id &&
                                  preferences.expandedCategories.length === 0 &&
                                  !preferences.collapsedCategories.includes(category.id)
                                const categoryExpanded =
                                  preferences.expandedCategories.includes(category.id) ||
                                  firstCategoryDefaultsOpen ||
                                  (Boolean(onCloseDrawer) && categoryCurrent) ||
                                  (categoryCurrent &&
                                    !preferences.collapsedCategories.includes(category.id))
                                return (
                                  <div key={category.id} className="relative">
                                    <span
                                      className={`absolute top-[22px] -left-2 h-px w-[18px] ${groupTone.branch}`}
                                      aria-hidden="true"
                                    />
                                    <Tooltip
                                      content={category.label}
                                      placement="top"
                                      showDelayMs={1000}
                                      className="min-w-0 flex-1"
                                    >
                                      <button
                                        type="button"
                                        className={`nav-category-trigger focus-visible:shadow-focus-ring rounded-control text-caption flex min-h-9 w-full items-center gap-2 px-2.5 text-left font-semibold transition-colors focus-visible:outline-none ${categoryActive ? groupTone.text : 'text-text-muted hover:bg-surface-muted hover:text-text-primary'}`}
                                        aria-label={`${category.label} navigation subgroup`}
                                        aria-expanded={categoryExpanded}
                                        onClick={() => toggleCategory(category.id)}
                                      >
                                        <span className="min-w-0 flex-1 leading-snug whitespace-normal">
                                          {category.label}
                                        </span>
                                        <ShellIcon
                                          name={categoryExpanded ? 'chevron-down' : 'chevron'}
                                          className="size-3.5 shrink-0 transition-transform"
                                        />
                                      </button>
                                    </Tooltip>
                                    {categoryExpanded ? (
                                      <div
                                        className={`mt-0.5 ml-2 space-y-1 border-l pl-2 ${groupTone.guide}`}
                                      >
                                        {category.entries.map((item) => (
                                          <div key={item.path} className="relative">
                                            <span
                                              className={`absolute top-1/2 -left-2 h-px w-[18px] ${tone.branch}`}
                                              aria-hidden="true"
                                            />
                                            <NavigationLink
                                              destination={item}
                                              activePath={activePath}
                                              collapsed={false}
                                              onNavigate={() => activateDestination(item)}
                                              pinned={preferences.pinnedPaths.includes(item.path)}
                                              onTogglePin={togglePin}
                                            />
                                          </div>
                                        ))}
                                      </div>
                                    ) : null}
                                  </div>
                                )
                              })}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })
          : null}
      </nav>
      {onToggleCollapse ? (
        <div className="border-border-subtle shrink-0 border-t p-2">
          <Tooltip
            content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            placement={collapsed ? 'right' : 'top'}
            showDelayMs={1000}
          >
            <Button
              variant="ghost"
              size={collapsed ? 'icon' : 'sm'}
              className={collapsed ? 'mx-auto' : 'w-full justify-start px-3'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              aria-controls="desktop-navigation"
              onClick={onToggleCollapse}
              leadingIcon={
                <ShellIcon
                  name={collapsed ? 'expand' : 'collapse'}
                  className="size-[18px] shrink-0"
                />
              }
            >
              {collapsed ? null : 'Collapse sidebar'}
            </Button>
          </Tooltip>
        </div>
      ) : null}
    </div>
  )
}

function NavigationLink({
  destination,
  activePath,
  collapsed,
  onNavigate,
  pinned,
  onTogglePin,
  suppressCurrent = false,
}: {
  destination: ProtectedDestination
  activePath: string
  collapsed: boolean
  onNavigate: () => void
  pinned: boolean
  onTogglePin: (path: string) => void
  suppressCurrent?: boolean
}) {
  const active =
    activePath === destination.path ||
    (destination.path === '/works/projects' && activePath.startsWith('/works/projects/')) ||
    (destination.path.includes('$') &&
      destination.path.split('/').length === activePath.split('/').length &&
      destination.path
        .split('/')
        .every(
          (segment, index) => segment.startsWith('$') || segment === activePath.split('/')[index],
        ))
  const [touchMenuOpen, setTouchMenuOpen] = useState(false)
  const touchMenuId = useId()
  const tone =
    destination.group === 'Marketing & Sales' ? marketingTone : sectionTone[destination.section]
  const navRowRef = useRef<HTMLDivElement>(null)
  const touchMenuTriggerRef = useRef<HTMLButtonElement>(null)
  const label = navigationTitle(destination)

  useEffect(() => {
    if (!touchMenuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!navRowRef.current?.contains(event.target as Node)) setTouchMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setTouchMenuOpen(false)
        touchMenuTriggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [touchMenuOpen])

  return (
    <div
      ref={navRowRef}
      className={`nav-row rounded-control group relative flex min-w-0 items-center transition-colors ${active ? `${tone.active} ${tone.text}` : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'}`}
    >
      {active ? (
        <span
          className={`absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full ${tone.dot}`}
          aria-hidden="true"
        />
      ) : null}
      <Tooltip
        content={label}
        placement={collapsed ? 'right' : 'top'}
        showDelayMs={1000}
        className="min-w-0 flex-1"
      >
        <Link
          to={destination.path as never}
          aria-current={active && !suppressCurrent ? 'page' : undefined}
          onClick={onNavigate}
          className={`focus-visible:shadow-focus-ring rounded-control text-label flex min-h-10 w-full min-w-0 flex-1 items-center gap-3 px-3 focus-visible:outline-none ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <ShellIcon name={destination.icon} className={`size-[17px] shrink-0 ${tone.text}`} />
          {!collapsed ? <span className="min-w-0 flex-1 truncate">{label}</span> : null}
        </Link>
      </Tooltip>
      {collapsed && pinned ? (
        <span
          className="bg-surface text-primary absolute top-1 right-1 z-10 flex size-4 items-center justify-center rounded-full shadow-sm"
          title="Pinned"
          aria-hidden="true"
        >
          <ShellIcon name="pin" className="size-2.5 fill-current" />
        </span>
      ) : null}
      {!collapsed ? (
        <>
          {pinned ? (
            <button
              type="button"
              className="nav-pinned-toggle focus-visible:shadow-focus-ring text-primary hover:text-primary-strong rounded-control mr-1 size-8 shrink-0 items-center justify-center focus-visible:outline-none"
              aria-label={`Unpin ${label}`}
              title="Remove from Pinned"
              onClick={() => onTogglePin(destination.path)}
            >
              <ShellIcon name="pin" className="size-4 fill-current" />
            </button>
          ) : (
            <>
              <button
                type="button"
                className="nav-row-action nav-row-action--desktop focus-visible:shadow-focus-ring text-text-muted hover:text-primary rounded-control mr-1 size-8 shrink-0 items-center justify-center focus-visible:outline-none"
                aria-label={`Pin ${label}`}
                title="Add to Pinned"
                onClick={() => onTogglePin(destination.path)}
              >
                <ShellIcon name="pin" className="size-4" />
              </button>
              <button
                ref={touchMenuTriggerRef}
                type="button"
                className="nav-row-action nav-row-action--touch focus-visible:shadow-focus-ring text-text-secondary hover:bg-surface-muted rounded-control mr-1 size-8 shrink-0 items-center justify-center focus-visible:outline-none"
                aria-label={`More actions for ${label}`}
                aria-haspopup="menu"
                aria-expanded={touchMenuOpen}
                aria-controls={touchMenuOpen ? touchMenuId : undefined}
                onClick={() => setTouchMenuOpen((open) => !open)}
              >
                <ShellIcon name="more" className="size-4" />
              </button>
              {touchMenuOpen ? (
                <div
                  id={touchMenuId}
                  role="menu"
                  aria-label={`Actions for ${label}`}
                  className="bg-surface border-border-subtle shadow-elevation-md rounded-control absolute top-full right-1 z-40 min-w-48 border p-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="focus-visible:shadow-focus-ring rounded-control text-label hover:bg-surface-muted flex min-h-10 w-full items-center gap-2 px-3 text-left focus-visible:outline-none"
                    onClick={() => {
                      onTogglePin(destination.path)
                      setTouchMenuOpen(false)
                    }}
                  >
                    <ShellIcon name="pin" className="size-4" />
                    Add to Pinned
                  </button>
                </div>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </div>
  )
}
