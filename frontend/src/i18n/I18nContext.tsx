import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { LANGUAGES, TRANSLATIONS, type LanguageCode, type LanguageOption } from "./translations";

const LANG_STORAGE_KEY = "cloudops_lang";

interface I18nContextValue {
  lang: LanguageCode;
  currentLanguage: LanguageOption;
  setLang: (code: LanguageCode) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  currentLanguage: LANGUAGES[0],
  setLang: () => undefined,
  t: (key: string) => TRANSLATIONS.en[key] ?? key,
});

export const useI18n = () => useContext(I18nContext);

function getInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as LanguageCode | null;
    if (saved && saved in TRANSLATIONS) {
      return saved;
    }
  } catch {
    // ignore storage errors in tests/private mode
  }
  return "en";
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LanguageCode>(getInitialLanguage);

  const setLang = useCallback((code: LanguageCode) => {
    setLangState(code);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, code);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: string) => TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key,
    [lang]
  );

  const currentLanguage = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  return (
    <I18nContext.Provider value={{ lang, currentLanguage, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};
