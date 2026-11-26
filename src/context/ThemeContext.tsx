import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';

export type ColorTheme =
  | 'slate-pro'
  | 'deep-navy'
  | 'forest-emerald'
  | 'cyber-violet'
  | 'nordic-frost'
  | 'crimson-nebula';

export interface ThemeOption {
  id: ColorTheme;
  name: string;
  tagline: string;
  category: 'light' | 'dark';
  accentColor: string;
  previewBg: string;
  previewSurface: string;
  previewBorder: string;
  iconName: 'sun' | 'moon' | 'leaf' | 'flame' | 'shield' | 'snowflake';
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'slate-pro',
    name: 'Slate & Indigo Pro',
    tagline: 'Clean studio canvas with pure slate and vibrant indigo',
    category: 'light',
    accentColor: '#4F46E5',
    previewBg: '#F8FAFC',
    previewSurface: '#FFFFFF',
    previewBorder: '#E2E8F0',
    iconName: 'sun',
  },
  {
    id: 'deep-navy',
    name: 'Midnight Sapphire',
    tagline: 'Deep twilight obsidian slate with brilliant sapphire glow',
    category: 'dark',
    accentColor: '#38BDF8',
    previewBg: '#0B0F19',
    previewSurface: '#131C2E',
    previewBorder: '#1E293B',
    iconName: 'moon',
  },
  {
    id: 'forest-emerald',
    name: 'Emerald Matrix',
    tagline: 'Dark graphite and radiant pine emerald for high focus',
    category: 'dark',
    accentColor: '#10B981',
    previewBg: '#09120E',
    previewSurface: '#11221B',
    previewBorder: '#1C382D',
    iconName: 'leaf',
  },
  {
    id: 'cyber-violet',
    name: 'Cyber Violet',
    tagline: 'Ultra-deep AMOLED black with glowing electric purple',
    category: 'dark',
    accentColor: '#A855F7',
    previewBg: '#0B0813',
    previewSurface: '#140E24',
    previewBorder: '#271B42',
    iconName: 'shield',
  },
  {
    id: 'nordic-frost',
    name: 'Nordic Frost',
    tagline: 'Airy Scandinavian minimalism with crisp royal azure',
    category: 'light',
    accentColor: '#2563EB',
    previewBg: '#F1F5F9',
    previewSurface: '#FFFFFF',
    previewBorder: '#CBD5E1',
    iconName: 'snowflake',
  },
  {
    id: 'crimson-nebula',
    name: 'Crimson Nebula',
    tagline: 'High-contrast dark charcoal with rose-gold and crimson accents',
    category: 'dark',
    accentColor: '#F43F5E',
    previewBg: '#121014',
    previewSurface: '#1D161F',
    previewBorder: '#342337',
    iconName: 'flame',
  },
];

interface ThemeContextValue {
  theme: ColorTheme;
  setTheme: (theme: ColorTheme) => void;
  toggleTheme: () => void;
  availableThemes: ThemeOption[];
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_STORAGE_KEY = 'teampulse_color_theme';

const ALL_THEME_IDS: ColorTheme[] = [
  'slate-pro',
  'deep-navy',
  'forest-emerald',
  'cyber-violet',
  'nordic-frost',
  'crimson-nebula',
];

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ColorTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as string;
      if (saved === 'cream') return 'slate-pro';
      if (ALL_THEME_IDS.includes(saved as ColorTheme)) {
        return saved as ColorTheme;
      }
    }
    return 'slate-pro';
  });

  const applyThemeToDOM = (selectedTheme: ColorTheme) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const body = document.body;

    root.setAttribute('data-theme', selectedTheme);

    // Remove any previous theme class
    ALL_THEME_IDS.forEach((t) => {
      root.classList.remove(`theme-${t}`);
      body.classList.remove(`theme-${t}`);
    });
    root.classList.remove('theme-cream');
    body.classList.remove('theme-cream');

    // Add current theme class
    if (selectedTheme !== 'slate-pro') {
      root.classList.add(`theme-${selectedTheme}`);
      body.classList.add(`theme-${selectedTheme}`);
    }

    // Sync Apple iOS Safari status bar / browser chrome theme-color with the active header surface
    const themeOption = THEME_OPTIONS.find((t) => t.id === selectedTheme);
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor && themeOption) {
      metaThemeColor.setAttribute('content', themeOption.previewSurface);
    }
  };

  useEffect(() => {
    applyThemeToDOM(theme);
  }, [theme]);

  // Global Alt+T / Option+T shortcut to quickly cycle color themes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.altKey && (e.key === 't' || e.key === 'T')) {
        if (!isInput) {
          e.preventDefault();
          toggleTheme();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [theme]);

  const setTheme = (newTheme: ColorTheme) => {
    setThemeState(newTheme);
    applyThemeToDOM(newTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleTheme = () => {
    const currentIndex = ALL_THEME_IDS.indexOf(theme);
    const nextIndex = (currentIndex + 1) % ALL_THEME_IDS.length;
    setTheme(ALL_THEME_IDS[nextIndex]);
  };

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      availableThemes: THEME_OPTIONS,
    }),
    [theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
