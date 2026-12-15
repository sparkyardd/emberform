import type { Locale } from "../i18n-types";

export function authError(error: unknown, locale: Locale = "ru") {
  const message = error instanceof Error ? error.message : "";
  const lower = message.toLowerCase();
  const ru = locale === "ru";

  if (lower.includes("invalid login credentials")) {
    return ru
      ? "Неверная почта или пароль. Проверьте данные либо восстановите пароль."
      : "Incorrect email or password. Check your details or reset your password.";
  }
  if (lower.includes("user already registered")) {
    return ru
      ? "Аккаунт с такой почтой уже существует. Переключитесь на вход."
      : "An account with this email already exists. Switch to sign in.";
  }
  if (lower.includes("password should be at least")) {
    return ru
      ? "Пароль должен содержать не менее 8 символов."
      : "Password must be at least 8 characters long.";
  }
  if (lower.includes("email not confirmed")) {
    return ru
      ? "Сначала подтвердите адрес по ссылке в письме."
      : "Please confirm your email using the link we sent you.";
  }
  return message || (ru
    ? "Не удалось выполнить запрос. Попробуйте ещё раз."
    : "The request failed. Please try again.");
}
