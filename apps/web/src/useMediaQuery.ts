import { useMemo, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string) {
  const media = useMemo(() => {
    const matcher = typeof window === 'undefined' ? null : window.matchMedia(query)
    return {
      subscribe(notify: () => void) {
        matcher?.addEventListener('change', notify)
        return () => matcher?.removeEventListener('change', notify)
      },
      matches: () => matcher?.matches ?? false,
    }
  }, [query])
  return useSyncExternalStore(media.subscribe, media.matches, () => false)
}
