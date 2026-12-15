import type { Data, Q, Theme } from "./types";
import type { Locale } from "../i18n-types";

export const TYPES = {
  short: "Короткий ответ",
  long: "Абзац",
  one: "Один из списка",
  many: "Несколько из списка",
  select: "Раскрывающийся список",
  scale: "Шкала 1–10",
  stars: "Звёзды",
  email: "Почта",
  date: "Дата",
  time: "Время",
  file: "Загрузка файла",
  grid: "Сетка: один в строке",
  gridm: "Сетка: несколько в строке",
  phone: "Телефон",
  url: "Ссылка",
  number: "Число",
  nps: "Оценка NPS (0–10)",
  consent: "Согласие",
  signature: "Подпись",
  daterange: "Диапазон дат",
  section: "Новый раздел",
};

const theme = (bg: string, card: string, ink: string, accent: string): Theme => ({
  bg,
  card,
  ink,
  accent,
  font: "Onest",
  radius: 6,
  step: false,
});

/**
 * Curated palettes for public forms.
 *
 * Every preset is tuned as a complete system rather than four unrelated colors:
 * - ink stays highly readable on both the page and card surfaces;
 * - the card is visibly separated from the page background;
 * - the accent keeps sufficient contrast with the card because it is also used
 *   as a button/rating background with the card color as its foreground.
 */
export const THEMES: Record<string, Theme> = {
  "Sparkyard Black": theme("#101117", "#1c2029", "#f0f0ed", "#e9e4d8"),
  "Sparkyard Light": theme("#f6f5f1", "#ffffff", "#22231f", "#22231f"),
  "Кость": theme("#f1eee7", "#fffcf6", "#242520", "#496c57"),
  "Уголь": theme("#17191f", "#232832", "#f2f3f4", "#ee8358"),
  "Лёд": theme("#eaf0f5", "#fbfdff", "#1d2b39", "#326a9a"),
  "Мох": theme("#e7eee5", "#f8fbf5", "#243126", "#426d4c"),
  "Неон": theme("#0b1720", "#132632", "#eaf8fb", "#3dd6d0"),
  "Терракота": theme("#f3e9e2", "#fff9f4", "#352820", "#a64f38"),
  "Сумерки": theme("#1b1b2a", "#26273a", "#f3f1fc", "#a99aef"),
  "Лаванда": theme("#efebf5", "#fcfaff", "#30283c", "#70558f"),
  "Песок": theme("#f2e9d8", "#fffaf0", "#332b20", "#86602f"),
  "Морской": theme("#e7f0ef", "#f8fcfb", "#1d3132", "#2f6e68"),
  "Виноград": theme("#241923", "#352436", "#fff1f4", "#d98aad"),
};

export const FONTS = ["Onest", "Unbounded", "Lora", "JetBrains Mono"];

export const q = (
  title?: string,
  type: Q["type"] = "short",
  options?: string[],
  required = false,
  locale: Locale = "ru",
): Q => ({
  id: crypto.randomUUID(),
  title: title ?? (locale === "ru" ? "Новый вопрос" : "New question"),
  type,
  options: options ?? [locale === "ru" ? "Вариант 1" : "Option 1"],
  required,
});

export const blank = (locale: Locale = "ru"): Data => ({
  title: locale === "ru" ? "Новая форма" : "New form",
  about: "",
  thanks: locale === "ru" ? "Ответ отправлен. Спасибо!" : "Your response has been submitted. Thank you!",
  questions: [q(undefined, "short", [], false, locale)],
  theme: THEMES["Sparkyard Black"],
});

export const game = (locale: Locale = "ru"): Data => ({
  ...blank(locale),
  title: locale === "ru" ? "Отправить свою игру" : "Submit your game",
  thanks: locale === "ru" ? "Ответ отправлен. Спасибо!" : "Your submission has been received. Thank you!",
  questions: locale === "ru" ? [
    q("Ваше имя", "short", [], true, locale),
    q("Электронная почта", "email", [], true, locale),
    q("Откуда вы?", "short", [], false, locale),
    q("Название студии", "short", [], false, locale),
    q("Сколько человек в команде?", "short", [], false, locale),
    q("Название игры", "short", [], true, locale),
    q("Описание игры", "long", [], false, locale),
    q("Платформы", "many", ["ПК", "Xbox", "PlayStation", "Nintendo Switch", "Кроссплатформенная игра"], true, locale),
    q("Жанр", "short", [], false, locale),
    q("Количество игроков", "many", ["Одиночная игра", "Кооператив", "Мультиплеер"], false, locale),
    q("Что вы ищете?", "long", [], false, locale),
    q("Ссылка на видео игры", "short", [], false, locale),
    q("Ссылка на сборку игры", "short", [], false, locale),
  ] : [
    q("Your name", "short", [], true, locale),
    q("Contact email", "email", [], true, locale),
    q("Where are you from?", "short", [], false, locale),
    q("Studio name", "short", [], false, locale),
    q("How many people are on your team?", "short", [], false, locale),
    q("Game name", "short", [], true, locale),
    q("Game description", "long", [], false, locale),
    q("Platforms", "many", ["PC", "Xbox", "PlayStation", "Nintendo Switch", "Cross-platform"], true, locale),
    q("Genre", "short", [], false, locale),
    q("How many players?", "many", ["Single-player", "Co-op", "Multiplayer"], false, locale),
    q("What are you looking for?", "long", [], false, locale),
    q("Game video link", "short", [], false, locale),
    q("Game build link", "short", [], false, locale),
  ],
});
