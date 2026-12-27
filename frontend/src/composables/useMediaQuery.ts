import {onBeforeUnmount, onMounted, ref} from 'vue'

/** Reactive media query; callers do not touch matchMedia listeners themselves. */
export function useMediaQuery(query: string) {
  const matches = ref(false)
  let media: MediaQueryList | undefined
  const update = () => { matches.value = !!media?.matches }
  if (typeof window !== 'undefined') {
    media = window.matchMedia(query)
    matches.value = media.matches
  }
  onMounted(() => {
    if (!media) media = window.matchMedia(query)
    update()
    media.addEventListener('change', update)
  })
  onBeforeUnmount(() => media?.removeEventListener('change', update))
  return matches
}
