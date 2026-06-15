import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark' | 'auto';
export type EffectiveTheme = 'light' | 'dark';

function resolveTheme(mode: ThemeMode): EffectiveTheme {
  if (mode === 'auto') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode;
}

function applyDomTheme(mode: ThemeMode) {
  document.documentElement.setAttribute('data-theme', mode);
  localStorage.setItem('kms-theme', mode);
}

interface ThemeState {
  mode: ThemeMode;
  effective: EffectiveTheme;
  setTheme: (mode: ThemeMode) => void;
}

const initialMode: ThemeMode =
  (localStorage.getItem('kms-theme') as ThemeMode) || 'light';

// System theme change listener — always active, re-evaluates when mode is 'auto'
const systemMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
systemMediaQuery.addEventListener('change', () => {
  const state = useThemeStore.getState();
  if (state.mode === 'auto') {
    useThemeStore.setState({ effective: resolveTheme('auto') });
  }
});

export const useThemeStore = create<ThemeState>((set) => ({
  mode: initialMode,
  effective: resolveTheme(initialMode),
  setTheme: (mode) => {
    applyDomTheme(mode);
    set({ mode, effective: resolveTheme(mode) });
  },
}));
