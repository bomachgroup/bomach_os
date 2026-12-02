import { isServicesWorkspaceHref } from '@/shared/auth/navigation'

type NavigateFn = (opts: never) => unknown

/** Open an in-app notification destination, including cross-workspace deep links. */
export function openNotificationHref(href: string, navigate: NavigateFn) {
  if (isServicesWorkspaceHref(href)) {
    // Services remains a separately hosted product. Keep its navigation in the
    // current browser history so Back returns to the notification source.
    window.location.assign(href)
    return
  }

  const url = new URL(href, window.location.origin)
  void navigate({
    to: url.pathname,
    search: Object.fromEntries(url.searchParams),
    hash: url.hash || undefined,
  } as never)
}
