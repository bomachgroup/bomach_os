import { useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'

import { Dialog } from '@/shared/ui/dialog'
import { destinationForPath, type ProtectedDestination } from '@/app/navigation/route-manifest'
import { navigationCategoryLabel, navigationGroupLabel } from './shell-utils'
import { ShellIcon } from './shell-icons'

function navigationTitle(destination: ProtectedDestination) {
  return destination.navigationLabel ?? destination.title
}

export function CommandPalette({
  open,
  onOpenChange,
  destinations,
  recentPaths,
  activePath,
  onSelect,
  returnFocusRef,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  destinations: ProtectedDestination[]
  recentPaths: string[]
  activePath: string
  onSelect: (destination: ProtectedDestination) => void
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const normalizedQuery = query.trim().toLowerCase()

  const recentDestinations = useMemo(
    () =>
      recentPaths
        .map((path) => destinations.find((destination) => destination.path === path))
        .filter((destination): destination is ProtectedDestination => Boolean(destination)),
    [destinations, recentPaths],
  )

  const results = useMemo(() => {
    if (!normalizedQuery) return recentDestinations
    return destinations
      .filter((destination) => {
        const category = navigationCategoryLabel(destination) ?? ''
        const fields = [
          navigationTitle(destination),
          destination.title,
          navigationGroupLabel(destination.group),
          destination.group,
          category,
          destination.section,
          destination.path,
        ]
        return fields.join(' ').toLowerCase().includes(normalizedQuery)
      })
      .slice(0, 12)
  }, [destinations, normalizedQuery, recentDestinations])

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setQuery('')
      setActiveIndex(0)
    }
    onOpenChange(nextOpen)
  }

  function choose(destination: ProtectedDestination) {
    onSelect(destination)
    handleOpenChange(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp' && results.length > 0) {
      event.preventDefault()
      setActiveIndex((index) => (index - 1 + results.length) % results.length)
    } else if (event.key === 'Enter' && results.length > 0) {
      event.preventDefault()
      choose(results[selectedIndex] ?? results[0]!)
    }
  }

  const listLabel = normalizedQuery ? 'Matching destinations' : 'Recent destinations'
  const selectedIndex = results.length ? Math.min(activeIndex, results.length - 1) : 0
  const activeOptionId = results.length ? `${listboxId}-${selectedIndex}` : undefined
  const activeDestinationPath = destinationForPath(activePath)?.path

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Search pages"
      description="Jump to an accessible Bomach OS or Marketing destination."
      size="lg"
      fitContent
      closeLabel="Close page search"
      initialFocusRef={inputRef}
      returnFocusRef={returnFocusRef}
      className="tablet:w-[min(46rem,calc(100vw-2rem))] w-[calc(100vw-1.5rem)]"
      bodyClassName="space-y-4"
      footer={
        <div className="text-caption text-text-muted mr-auto flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <kbd className="bg-surface-muted rounded-xs px-1.5 py-0.5">↑</kbd>{' '}
            <kbd className="bg-surface-muted rounded-xs px-1.5 py-0.5">↓</kbd> move
          </span>
          <span>
            <kbd className="bg-surface-muted rounded-xs px-1.5 py-0.5">Enter</kbd> open
          </span>
          <span>
            <kbd className="bg-surface-muted rounded-xs px-1.5 py-0.5">Esc</kbd> close
          </span>
        </div>
      }
    >
      <label htmlFor={`${listboxId}-input`} className="sr-only">
        Search accessible Bomach OS and Marketing destinations
      </label>
      <div className="border-border-strong bg-surface focus-within:shadow-focus-ring rounded-control flex min-h-12 items-center gap-3 border px-3.5">
        <ShellIcon name="search" className="text-text-muted size-5 shrink-0" />
        <input
          ref={inputRef}
          id={`${listboxId}-input`}
          role="combobox"
          aria-label="Search pages"
          aria-autocomplete="list"
          aria-expanded={results.length > 0}
          aria-controls={results.length ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-describedby={`${listboxId}-help`}
          className="text-body-sm text-text-primary placeholder:text-text-muted min-w-0 flex-1 bg-transparent py-3 outline-none"
          type="text"
          autoComplete="off"
          placeholder="Search pages, teams, or sections"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            className="focus-visible:shadow-focus-ring text-text-muted hover:text-text-primary rounded-control flex size-8 shrink-0 items-center justify-center focus-visible:outline-none"
            onClick={() => {
              setQuery('')
              setActiveIndex(0)
              inputRef.current?.focus()
            }}
          >
            <ShellIcon name="close" className="size-4" />
          </button>
        ) : null}
      </div>
      <p id={`${listboxId}-help`} className="text-caption text-text-muted">
        Search by page name, business area, category, or route.
      </p>

      {results.length > 0 ? (
        <div>
          <h3 className="text-overline text-text-muted mb-2 px-1">{listLabel}</h3>
          <div
            id={listboxId}
            role="listbox"
            aria-label={listLabel}
            className="border-border-subtle rounded-control max-h-[min(48dvh,24rem)] space-y-1 overflow-y-auto border p-1"
          >
            {results.map((destination, index) => {
              const current = activeDestinationPath === destination.path
              const meta = [
                destination.section,
                navigationGroupLabel(destination.group),
                navigationCategoryLabel(destination),
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <button
                  type="button"
                  role="option"
                  tabIndex={-1}
                  id={`${listboxId}-${index}`}
                  aria-selected={index === selectedIndex}
                  key={destination.path}
                  className={`focus-visible:shadow-focus-ring rounded-control flex min-h-14 w-full items-center gap-3 px-3 text-left focus-visible:outline-none ${index === selectedIndex ? 'bg-primary-subtle text-primary' : 'hover:bg-surface-muted text-text-primary'}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(destination)}
                >
                  <span className="bg-surface rounded-control border-border-subtle flex size-9 shrink-0 items-center justify-center border">
                    <ShellIcon name={destination.icon} className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-label block truncate font-semibold">
                      {navigationTitle(destination)}
                    </span>
                    <span className="text-caption text-text-muted block truncate">{meta}</span>
                  </span>
                  {current ? (
                    <span className="text-caption text-text-secondary shrink-0">Current</span>
                  ) : null}
                  <ShellIcon name="chevron" className="text-text-muted size-4 shrink-0" />
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="bg-surface-muted rounded-control px-4 py-7 text-center" role="status">
          <p className="text-label font-semibold">
            {normalizedQuery ? 'No matching destinations' : 'No recent destinations yet'}
          </p>
          <p className="text-caption text-text-secondary mt-1">
            {normalizedQuery
              ? `No accessible Bomach OS or Marketing pages match “${query.trim()}”.`
              : 'Pages you visit in this session will appear here.'}
          </p>
        </div>
      )}
    </Dialog>
  )
}
