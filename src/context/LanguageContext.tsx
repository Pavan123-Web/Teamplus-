import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
  getPreferredLanguage,
  setPreferredLanguage as setStoredLanguage,
  isAutoTranslateEnabled,
  setAutoTranslateEnabled as setStoredAutoTranslate,
  getLanguageCode,
  getLanguageName,
  getLanguageObj,
} from '../services/translation';
import { translateUI, TranslationKey } from '../services/i18n';

interface LanguageContextType {
  currentLanguage: string;
  currentLanguageCode: string;
  currentLanguageObj: SupportedLanguage;
  autoTranslate: boolean;
  setLanguage: (langNameOrCode: string) => void;
  setAutoTranslate: (enabled: boolean) => void;
  t: (key: TranslationKey, fallback?: string) => string;
  supportedLanguages: SupportedLanguage[];
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentLanguage, setCurrentLanguageState] = useState<string>(() => getPreferredLanguage());
  const [autoTranslate, setAutoTranslateState] = useState<boolean>(() => isAutoTranslateEnabled());

  const currentLanguageCode = useMemo(() => getLanguageCode(currentLanguage), [currentLanguage]);
  const currentLanguageObj = useMemo(() => getLanguageObj(currentLanguage), [currentLanguage]);

  useEffect(() => {
    const handleLangChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const lang = typeof detail === 'string' ? detail : detail?.language || detail?.name;
      if (lang) {
        const resolved = getLanguageName(lang);
        setCurrentLanguageState(resolved);
      }
    };

    const handleAutoChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const enabled = typeof detail === 'boolean' ? detail : detail?.enabled ?? detail?.autoTranslate;
      if (typeof enabled === 'boolean') {
        setAutoTranslateState(enabled);
      }
    };

    window.addEventListener('teampulse_language_changed', handleLangChange);
    window.addEventListener('teampulse_auto_translate_changed', handleAutoChange);

    return () => {
      window.removeEventListener('teampulse_language_changed', handleLangChange);
      window.removeEventListener('teampulse_auto_translate_changed', handleAutoChange);
    };
  }, []);

  const setLanguage = useCallback((langNameOrCode: string) => {
    const resolved = getLanguageName(langNameOrCode);
    setCurrentLanguageState(resolved);
    setStoredLanguage(resolved);
  }, []);

  const setAutoTranslate = useCallback((enabled: boolean) => {
    setAutoTranslateState(enabled);
    setStoredAutoTranslate(enabled);
  }, []);

  const t = useCallback(
    (key: TranslationKey, fallback?: string): string => {
      return translateUI(key, currentLanguageCode, fallback);
    },
    [currentLanguageCode]
  );

  const value = useMemo(
    () => ({
      currentLanguage,
      currentLanguageCode,
      currentLanguageObj,
      autoTranslate,
      setLanguage,
      setAutoTranslate,
      t,
      supportedLanguages: SUPPORTED_LANGUAGES,
    }),
    [currentLanguage, currentLanguageCode, currentLanguageObj, autoTranslate, setLanguage, setAutoTranslate, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
