"use client";

import type { FormEvent } from "react";

import Icon from "../ui/Icon";
import { useI18n } from "../preferences";
import AppControls from "../ui/AppControls";

type AuthMode = "login" | "signup";

type AuthScreenProps = {
  recovery: boolean;
  authMode: AuthMode;
  email: string;
  password: string;
  showPassword: boolean;
  newPassword: string;
  busy: boolean;
  error: string;
  message: string;
  onAuthModeChange: (mode: AuthMode) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onTogglePassword: () => void;
  onNewPasswordChange: (value: string) => void;
  onSubmitAuth: (event: FormEvent) => void;
  onSendReset: () => void;
  onSaveNewPassword: (event: FormEvent) => void;
};

export default function AuthScreen({
  recovery,
  authMode,
  email,
  password,
  showPassword,
  newPassword,
  busy,
  error,
  message,
  onAuthModeChange,
  onEmailChange,
  onPasswordChange,
  onTogglePassword,
  onNewPasswordChange,
  onSubmitAuth,
  onSendReset,
  onSaveNewPassword,
}: AuthScreenProps) {
  const { t } = useI18n();
  return (
    <section className="auth-panel">
      <div className="auth-preferences"><AppControls /></div>
      <div className="auth-box">
        {recovery ? (
          <>
            <h1 className="auth-title">{t("authNewPassword")}</h1>
            <form className="stack" onSubmit={onSaveNewPassword}>
              <label className="fld">
                <span>{t("password")}</span>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(event) => onNewPasswordChange(event.target.value)}
                  placeholder={t("passwordHint")}
                />
              </label>
              <button className="btn primary wide" disabled={busy}>
                {busy ? t("saving") : t("save")}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="seg" role="tablist" aria-label={t("account")}>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "login"}
                className={authMode === "login" ? "on" : ""}
                onClick={() => onAuthModeChange("login")}
              >
                {t("login")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "signup"}
                className={authMode === "signup" ? "on" : ""}
                onClick={() => onAuthModeChange("signup")}
              >
                {t("signup")}
              </button>
            </div>

            <form className="stack" onSubmit={onSubmitAuth}>
              <label className="fld">
                <span>{t("email")}</span>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => onEmailChange(event.target.value)}
                  placeholder="name@example.com"
                />
              </label>

              <label className="fld">
                <span>{t("password")}</span>
                <div className="pw">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      authMode === "signup"
                        ? "new-password"
                        : "current-password"
                    }
                    minLength={authMode === "signup" ? 8 : undefined}
                    required
                    value={password}
                    onChange={(event) => onPasswordChange(event.target.value)}
                    placeholder={authMode === "signup" ? t("passwordHint") : ""}
                  />
                  <button
                    type="button"
                    className="pw-toggle"
                    onClick={onTogglePassword}
                    aria-label={
                      showPassword ? t("hidePassword") : t("showPassword")
                    }
                  >
                    {showPassword ? t("hide") : t("show")}
                  </button>
                </div>
              </label>

              {authMode === "login" && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={onSendReset}
                  disabled={busy}
                >
                  {t("forgotPassword")}
                </button>
              )}

              <button className="btn primary wide" disabled={busy}>
                {busy
                  ? "…"
                  : authMode === "signup"
                    ? t("createAccount")
                    : t("loginAction")}
                <Icon name="right" />
              </button>
            </form>
          </>
        )}

        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="notice ok" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
