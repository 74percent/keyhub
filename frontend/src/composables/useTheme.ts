import {ref, watch} from 'vue'

export type Theme = 'system' | 'light' | 'dark'

// Isolated from the legacy prototype's `kh.theme` key.
const themeKey = 'keyhub.vue.theme.v1'

function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(themeKey)
    if (saved === 'system' || saved === 'light' || saved === 'dark') return saved
  } catch { /* fall back to system preference */ }
  return 'system'
}

// Singleton: the header selector and any future personal-settings page share one state.
const theme = ref<Theme>(typeof window === 'undefined' ? 'system' : loadTheme())
const systemDark = ref(false)
let initialized = false
let schemeMedia: MediaQueryList | undefined

export function applyTheme() {
  const dark = theme.value === 'dark' || (theme.value === 'system' && systemDark.value)
  if (typeof document === 'undefined') return
  document.documentElement.dataset.dark = String(dark)
  document.documentElement.classList.toggle('dark', dark)
}

function onSchemeChange(event: MediaQueryListEvent) {
  systemDark.value = event.matches
  applyTheme()
}

export function useTheme() {
  if (!initialized && typeof window !== 'undefined') {
    initialized = true
    schemeMedia = window.matchMedia('(prefers-color-scheme: dark)')
    systemDark.value = schemeMedia.matches
    schemeMedia.addEventListener('change', onSchemeChange)
    applyTheme()
  }
  return {theme, applyTheme}
}

watch(theme, value => {
  try { localStorage.setItem(themeKey, value) } catch { /* still applies in this session */ }
  applyTheme()
})
