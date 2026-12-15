"use client";

import { useI18n } from "../preferences";

function ThemeIcon({ mode }: { mode: "sun" | "moon" }) {
  if (mode === "sun") {
    return (
      <svg className="theme-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </svg>
    );
  }

  return (
    <svg className="theme-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.6 8.6 0 1 0 20.2 15.1Z" />
      <path d="M16.5 4.5v3m-1.5-1.5h3" />
    </svg>
  );
}

export default function AppControls({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, uiTheme, toggleTheme, t } = useI18n();
  return (
    <div className={`app-controls${compact ? " compact" : ""}`}>
      <div className="language-switch" role="group" aria-label={t("language")}>
        <button type="button" className={locale === "ru" ? "active" : ""} aria-pressed={locale === "ru"} onClick={() => setLocale("ru")}>RU</button>
        <button type="button" className={locale === "en" ? "active" : ""} aria-pressed={locale === "en"} onClick={() => setLocale("en")}>EN</button>
      </div>
      <button
        type="button"
        className="theme-switch"
        onClick={toggleTheme}
        aria-label={t("switchTheme")}
        title={uiTheme === "dark" ? t("lightTheme") : t("darkTheme")}
      >
        <ThemeIcon mode={uiTheme === "dark" ? "sun" : "moon"} />
        {!compact && <span>{uiTheme === "dark" ? t("lightTheme") : t("darkTheme")}</span>}
      </button>
    </div>
  );
}
