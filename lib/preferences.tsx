"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { Locale, UiTheme } from "./i18n-types";
import { db, isConfigured } from "./db";
export type { Locale, UiTheme } from "./i18n-types";

const messages = {
  ru: {
    language: "Язык",
    switchTheme: "Переключить тему",
    lightTheme: "Светлая тема",
    darkTheme: "Тёмная тема",
    signOut: "Выйти",
    forms: "Формы",
    blankForm: "Пустая форма",
    gameTemplate: "Шаблон заявки на игру",
    open: "Открыта",
    draft: "Черновик",
    untitled: "Без названия",
    delete: "Удалить",
    empty: "Пока пусто",
    deleteForm: "Удалить форму?",
    deleteWarning: "и все ответы будут удалены безвозвратно.",
    cancel: "Отмена",
    deleting: "Удаляем…",
    authNewPassword: "Новый пароль",
    password: "Пароль",
    passwordHint: "8+ символов",
    video: "Видео",
    save: "Сохранить",
    saving: "Сохраняем…",
    login: "Вход",
    signup: "Регистрация",
    email: "Почта",
    hidePassword: "Скрыть пароль",
    showPassword: "Показать пароль",
    hide: "Скрыть",
    show: "Показать",
    forgotPassword: "Забыли пароль?",
    createAccount: "Создать аккаунт",
    loginAction: "Войти",
    account: "Аккаунт",
    sections: "Разделы",
    questions: "Вопросы",
    design: "Дизайн",
    answers: "Ответы",
    settings: "Настройки",
    saved: "Сохранено",
    saveError: "Ошибка",
    loading: "Загрузка",
    openForm: "Открыть",
    link: "Ссылка",
    publish: "Опубликовать",
    closeIntake: "Закрыть приём",
    presets: "Пресеты",
    colors: "Цвета",
    background: "Фон",
    cards: "Карточки",
    text: "Текст",
    accent: "Акцент",
    font: "Шрифт",
    radius: "Скругление",
    oneQuestion: "По одному вопросу на экране",
    formTitle: "Название формы",
    title: "Название",
    description: "Описание",
    afterSubmit: "После отправки",
    question: "Вопрос",
    section: "Раздел",
    extra: "Дополнительно",
    showScore: "Показывать баллы",
    cover: "Обложка",
    imageUrl: "URL изображения",
    fieldType: "Тип поля",
    questionText: "Текст вопроса",
    options: "Варианты",
    rows: "Строки",
    columns: "Столбцы",
    nextInOrder: "Дальше по порядку",
    finishForm: "Завершить форму",
    required: "Обязательный",
    moveUp: "Выше",
    moveDown: "Ниже",
    duplicate: "Дублировать",
    correctAnswer: "Верный ответ",
    answerAndEnter: "Ответ и Enter",
    addOptionsFirst: "Сначала добавьте варианты",
    points: "Баллы",
    media: "Медиа",
    mediaUrl: "URL изображения или YouTube",
    image: "Изображение",
    remove: "Убрать",
    upload: "Загрузка…",
    uploadImage: "Загрузить изображение",
    imageOnly: "Нужно изображение",
    imageTooLarge: "Изображение больше 5 МБ",
    imageLimit: "до 5 МБ",
    fileLimit: "до 10 МБ",
    replaceFile: "Заменить файл",
    fileUploaded: "Файл загружен",
    imageUploaded: "Изображение загружено",
    imageUploadFailed: "Не удалось загрузить изображение",
    file: "Файл",
    noAnswers: "Пока нет ответов",
    notificationsOn: "Уведомления включены",
    allowInBrowser: "Разрешить в браузере",
    notifications: "Уведомления",
    fileLabel: "Файл",
    yourName: "Ваше имя",
    next: "Далее",
    submit: "Отправить",
    submitting: "Отправляем…",
    back: "Назад",
    startOver: "Заново",
    home: "На главную",
    fileTooLarge: "Файл больше 10 МБ.",
    filesPreview: "В предпросмотре файлы не сохраняются.",
    uploadUnavailable: "Загрузка сейчас недоступна.",
    fileNotUploaded: "Файл не загрузился.",
    uploadFailed: "Не удалось загрузить файл.",
    selectOption: "Выберите вариант",
    uploadFile: "Загрузите файл",
    fillRows: "Заполните все строки",
    fillRequired: "Заполните",
    checkAnswer: "Проверьте ответ",
    sendFailed: "Не удалось отправить. Проверьте соединение.",
    unavailableForm: "Форма недоступна",
    supabaseNotConnected: "Сервис пока не подключён к Supabase.",
    savingStatus: "Сохраняем…",
    newQuestion: "Новый вопрос",
    option1: "Вариант 1",
    newSection: "Новый раздел",
    fieldShort: "Короткий ответ",
    fieldLong: "Абзац",
    fieldOne: "Один из списка",
    fieldMany: "Несколько из списка",
    fieldSelect: "Раскрывающийся список",
    fieldScale: "Шкала 1–10",
    fieldStars: "Звёзды",
    fieldEmail: "Почта",
    fieldDate: "Дата",
    fieldTime: "Время",
    fieldFile: "Загрузка файла",
    fieldGrid: "Сетка: один в строке",
    fieldGridm: "Сетка: несколько в строке",
    fieldPhone: "Телефон",
    fieldUrl: "Ссылка",
    fieldNumber: "Число",
    fieldNps: "Оценка NPS (0–10)",
    fieldConsent: "Согласие",
    fieldSignature: "Подпись",
    fieldDaterange: "Диапазон дат",
    fieldSection: "Новый раздел",
    presetSparkyardBlack: "Sparkyard Black",
    presetSparkyardLight: "Sparkyard Light",
    presetBone: "Кость",
    presetCoal: "Уголь",
    presetIce: "Лёд",
    presetMoss: "Мох",
    presetNeon: "Неон",
    presetTerracotta: "Терракота",
    presetTwilight: "Сумерки",
    presetLavender: "Лаванда",
    presetSand: "Песок",
    presetSea: "Морской",
    presetGrape: "Виноград",
  },
  en: {
    language: "Language",
    switchTheme: "Switch theme",
    lightTheme: "Light theme",
    darkTheme: "Dark theme",
    signOut: "Sign out",
    forms: "Forms",
    blankForm: "Blank form",
    gameTemplate: "Game submission template",
    open: "Published",
    draft: "Draft",
    untitled: "Untitled",
    delete: "Delete",
    empty: "Nothing here yet",
    deleteForm: "Delete form?",
    deleteWarning: "and all its responses will be permanently deleted.",
    cancel: "Cancel",
    deleting: "Deleting…",
    authNewPassword: "New password",
    password: "Password",
    passwordHint: "8+ characters",
    video: "Video",
    save: "Save",
    saving: "Saving…",
    login: "Sign in",
    signup: "Sign up",
    email: "Email",
    hidePassword: "Hide password",
    showPassword: "Show password",
    hide: "Hide",
    show: "Show",
    forgotPassword: "Forgot password?",
    createAccount: "Create account",
    loginAction: "Sign in",
    account: "Account",
    sections: "Sections",
    questions: "Questions",
    design: "Design",
    answers: "Responses",
    settings: "Settings",
    saved: "Saved",
    saveError: "Error",
    loading: "Loading",
    openForm: "Open",
    link: "Link",
    publish: "Publish",
    closeIntake: "Close submissions",
    presets: "Presets",
    colors: "Colors",
    background: "Background",
    cards: "Cards",
    text: "Text",
    accent: "Accent",
    font: "Font",
    radius: "Corner radius",
    oneQuestion: "One question per screen",
    formTitle: "Form title",
    title: "Title",
    description: "Description",
    afterSubmit: "After submission",
    question: "Question",
    section: "Section",
    extra: "Additional settings",
    showScore: "Show score",
    cover: "Cover image",
    imageUrl: "Image URL",
    fieldType: "Field type",
    questionText: "Question text",
    options: "Options",
    rows: "Rows",
    columns: "Columns",
    nextInOrder: "Continue in order",
    finishForm: "Finish form",
    required: "Required",
    moveUp: "Move up",
    moveDown: "Move down",
    duplicate: "Duplicate",
    correctAnswer: "Correct answer",
    answerAndEnter: "Answer and press Enter",
    addOptionsFirst: "Add options first",
    points: "Points",
    media: "Media",
    mediaUrl: "Image URL or YouTube link",
    image: "Image",
    remove: "Remove",
    upload: "Uploading…",
    uploadImage: "Upload image",
    imageOnly: "Please choose an image",
    imageTooLarge: "Image is larger than 5 MB",
    imageLimit: "up to 5 MB",
    fileLimit: "up to 10 MB",
    replaceFile: "Replace file",
    fileUploaded: "File uploaded",
    imageUploaded: "Image uploaded",
    imageUploadFailed: "Could not upload image",
    file: "File",
    noAnswers: "No responses yet",
    notificationsOn: "Notifications enabled",
    allowInBrowser: "Allow in browser settings",
    notifications: "Notifications",
    fileLabel: "File",
    yourName: "Your name",
    next: "Next",
    submit: "Submit",
    submitting: "Submitting…",
    back: "Back",
    startOver: "Start over",
    home: "Home",
    fileTooLarge: "File is larger than 10 MB.",
    filesPreview: "Files are not saved in preview mode.",
    uploadUnavailable: "Uploads are currently unavailable.",
    fileNotUploaded: "The file was not uploaded.",
    uploadFailed: "Could not upload the file.",
    selectOption: "Choose an option",
    uploadFile: "Upload a file",
    fillRows: "Complete every row",
    fillRequired: "Complete",
    checkAnswer: "Check your answer",
    sendFailed: "Could not submit. Check your connection.",
    unavailableForm: "Form unavailable",
    supabaseNotConnected: "Supabase is not configured yet.",
    savingStatus: "Saving…",
    newQuestion: "New question",
    option1: "Option 1",
    newSection: "New section",
    fieldShort: "Short answer",
    fieldLong: "Paragraph",
    fieldOne: "Single choice",
    fieldMany: "Multiple choice",
    fieldSelect: "Dropdown",
    fieldScale: "Scale 1–10",
    fieldStars: "Star rating",
    fieldEmail: "Email",
    fieldDate: "Date",
    fieldTime: "Time",
    fieldFile: "File upload",
    fieldGrid: "Grid: single choice per row",
    fieldGridm: "Grid: multiple choices per row",
    fieldPhone: "Phone number",
    fieldUrl: "Website URL",
    fieldNumber: "Number",
    fieldNps: "NPS score (0–10)",
    fieldConsent: "Consent",
    fieldSignature: "Signature",
    fieldDaterange: "Date range",
    fieldSection: "New section",
    presetSparkyardBlack: "Sparkyard Black",
    presetSparkyardLight: "Sparkyard Light",
    presetBone: "Bone",
    presetCoal: "Coal",
    presetIce: "Ice",
    presetMoss: "Moss",
    presetNeon: "Neon",
    presetTerracotta: "Terracotta",
    presetTwilight: "Twilight",
    presetLavender: "Lavender",
    presetSand: "Sand",
    presetSea: "Sea",
    presetGrape: "Grape",
  },
} as const;

export type MessageKey = keyof typeof messages.ru;

type PreferencesContextValue = {
  locale: Locale;
  uiTheme: UiTheme;
  setLocale: (locale: Locale) => void;
  toggleTheme: () => void;
  t: (key: MessageKey) => string;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ru");
  const [uiTheme, setUiTheme] = useState<UiTheme>("dark");
  const localeRef = useRef<Locale>("ru");
  const localeChangeVersion = useRef(0);
  const localePendingSave = useRef(false);
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let authEventReceived = false;

    const applyLocale = (next: Locale) => {
      localeRef.current = next;
      setLocaleState(next);
      try { window.localStorage.setItem("emberform-locale", next); } catch { /* ignore */ }
    };

    try {
      const savedLocale = window.localStorage.getItem("emberform-locale");
      const savedTheme = window.localStorage.getItem("emberform-ui-theme");
      if (savedLocale === "ru" || savedLocale === "en") {
        localeRef.current = savedLocale;
        setLocaleState(savedLocale);
      }
      if (savedTheme === "dark" || savedTheme === "light") setUiTheme(savedTheme);
    } catch {
      // Preferences remain usable for the current session when storage is disabled.
    }

    const loadUserLocale = async (userId: string) => {
      // A language explicitly chosen before sign-in should become the new
      // account preference instead of being overwritten by an older profile value.
      if (localePendingSave.current) {
        const pendingVersion = localeChangeVersion.current;
        const { error: pendingSaveError } = await db.from("user_preferences").upsert(
          { user_id: userId, locale: localeRef.current },
          { onConflict: "user_id" },
        );
        if (pendingSaveError) {
          console.warn("Could not save the selected language preference:", pendingSaveError.message);
        } else if (active && userIdRef.current === userId && localeChangeVersion.current === pendingVersion) {
          localePendingSave.current = false;
        }
        return;
      }

      const versionAtStart = localeChangeVersion.current;
      const { data, error } = await db
        .from("user_preferences")
        .select("locale")
        .eq("user_id", userId)
        .maybeSingle();

      if (!active || userIdRef.current !== userId) return;
      if (error) {
        console.warn("Could not load the saved language preference:", error.message);
        return;
      }

      if (data?.locale === "ru" || data?.locale === "en") {
        // A manual language choice made while the profile was loading takes priority.
        if (localeChangeVersion.current === versionAtStart) applyLocale(data.locale);
        return;
      }

      // Migrate the current device preference to the user profile on first sign-in.
      const seedVersion = localeChangeVersion.current;
      const localeToSave = localeRef.current;
      const { error: saveError } = await db.from("user_preferences").upsert(
        { user_id: userId, locale: localeToSave },
        { onConflict: "user_id" },
      );
      if (saveError) {
        console.warn("Could not save the initial language preference:", saveError.message);
        return;
      }
      if (active && userIdRef.current === userId && localeChangeVersion.current === seedVersion) {
        localePendingSave.current = false;
      }

      // If the user switched languages while the initial row was being created,
      // immediately persist the newer choice as the final value.
      if (active && userIdRef.current === userId && localeChangeVersion.current !== seedVersion) {
        const { error: latestSaveError } = await db.from("user_preferences").upsert(
          { user_id: userId, locale: localeRef.current },
          { onConflict: "user_id" },
        );
        if (latestSaveError) console.warn("Could not update the language preference:", latestSaveError.message);
        else if (active && userIdRef.current === userId) localePendingSave.current = false;
      }
    };

    const onAuthenticatedUser = (userId: string | null) => {
      if (userIdRef.current === userId) return;
      userIdRef.current = userId;
      if (userId && isConfigured) {
        // Defer the query until the Supabase auth callback has returned.
        void Promise.resolve().then(() => loadUserLocale(userId));
      }
    };

    const { data: { subscription } } = db.auth.onAuthStateChange((_event, session) => {
      authEventReceived = true;
      onAuthenticatedUser(session?.user?.id ?? null);
    });

    // The INITIAL_SESSION event is preferred; getSession is a fallback for
    // Supabase versions/configurations that do not emit it in time.
    void db.auth.getSession().then(({ data, error }) => {
      if (!active || authEventReceived) return;
      onAuthenticatedUser(error ? null : data.session?.user?.id ?? null);
    }).catch(() => {
      // Local language preference remains available when auth is offline.
    });

    return () => {
      active = false;
      userIdRef.current = null;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.uiTheme = uiTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", uiTheme === "dark" ? "#0c0d11" : "#f6f5f1");
  }, [locale, uiTheme]);

  const setLocale = useCallback((next: Locale) => {
    localeRef.current = next;
    localeChangeVersion.current += 1;
    localePendingSave.current = true;
    setLocaleState(next);
    try { window.localStorage.setItem("emberform-locale", next); } catch { /* ignore */ }

    const userId = userIdRef.current;
    if (userId && isConfigured) {
      const savedVersion = localeChangeVersion.current;
      void db.from("user_preferences").upsert(
        { user_id: userId, locale: next },
        { onConflict: "user_id" },
      ).then(({ error }) => {
        if (error) console.warn("Could not save the language preference:", error.message);
        else if (userIdRef.current === userId && localeChangeVersion.current === savedVersion) {
          localePendingSave.current = false;
        }
      });
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setUiTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      try { window.localStorage.setItem("emberform-ui-theme", next); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const t = useCallback((key: MessageKey) => messages[locale][key], [locale]);
  const value = useMemo(() => ({ locale, uiTheme, setLocale, toggleTheme, t }), [locale, uiTheme, setLocale, toggleTheme, t]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function useI18n() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("useI18n must be used within AppPreferencesProvider");
  return context;
}

export function getTypeLabel(type: string, locale: Locale) {
  const keys: Record<string, MessageKey> = {
    short: "fieldShort", long: "fieldLong", one: "fieldOne", many: "fieldMany",
    select: "fieldSelect", scale: "fieldScale", stars: "fieldStars", email: "fieldEmail",
    date: "fieldDate", time: "fieldTime", file: "fieldFile", grid: "fieldGrid",
    gridm: "fieldGridm", phone: "fieldPhone", url: "fieldUrl", number: "fieldNumber",
    nps: "fieldNps", consent: "fieldConsent", signature: "fieldSignature", daterange: "fieldDaterange", section: "fieldSection",
  };
  return messages[locale][keys[type] ?? "fieldShort"];
}

export function getPresetLabel(name: string, locale: Locale) {
  const keys: Record<string, MessageKey> = {
    "Sparkyard Black": "presetSparkyardBlack",
    "Sparkyard Light": "presetSparkyardLight",
    "Кость": "presetBone", "Уголь": "presetCoal",
    "Лёд": "presetIce", "Мох": "presetMoss", "Неон": "presetNeon",
    "Терракота": "presetTerracotta", "Сумерки": "presetTwilight",
    "Лаванда": "presetLavender", "Песок": "presetSand", "Морской": "presetSea",
    "Виноград": "presetGrape",
  };
  return messages[locale][keys[name] ?? "presetSparkyardBlack"];
}
