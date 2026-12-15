"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { db, isConfigured, THEMES, upload } from "../../../lib/db";
import FormView from "../../../lib/form/FormView";
import { useI18n } from "../../../lib/preferences";

export default function Public() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [form, setForm] = useState<any>();
  const [settings, setSettings] = useState<any>({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isConfigured) {
      setError(locale === "ru" ? "Сервис пока не подключён к Supabase." : "Supabase is not configured yet.");
      setForm(null);
      return;
    }

    let active = true;

    Promise.all([
      db.from("forms").select("data").eq("id", id).eq("published", true).maybeSingle(),
      db.rpc("get_public_form_settings", { fid: id }),
    ]).then(async ([formResult, settingsResult]) => {
      if (!active) return;
      if (formResult.error) setError(formResult.error.message);
      setForm(formResult.data);
      setSettings(settingsResult.data ?? {});
      if (formResult.data) await db.rpc("track_form_view", { fid: id });
    });

    return () => {
      active = false;
    };
  }, [id, locale]);

  if (form === undefined) {
    return (
      <main className="center-state">
        <span className="spinner" />
      </main>
    );
  }

  if (!form) {
    return (
      <main className="center-state">
        <a href="/" className="brand">
          <span className="glyph" aria-hidden />
          emberform
        </a>
        <h1 className="auth-title">{t("unavailableForm")}</h1>
        {error && <p className="notice error">{error}</p>}
      </main>
    );
  }

  const data = {
    ...form.data,
    title: form.data?.title ?? "",
    questions: form.data?.questions ?? [],
    theme: { ...THEMES["Sparkyard Black"], ...(form.data?.theme ?? {}) },
  };

  return (
    <FormView
      data={data}
      passwordRequired={Boolean(settings.password_required)}
      onUnlock={async (password) => {
        const result = await db.rpc("verify_form_password", { fid: id, p_password: password });
        return Boolean(result.data) && !result.error;
      }}
      shuffleQuestions={Boolean(settings.shuffle_questions)}
      shuffleOptions={Boolean(settings.shuffle_options)}
      durationSeconds={settings.duration_seconds == null ? null : Number(settings.duration_seconds)}
      redirectUrl={settings.redirect_url ?? null}
      resultTitle={settings.result_title ?? null}
      resultMessage={settings.result_message ?? null}
      resultButtonText={settings.result_button_text ?? null}
      onFile={(file) => upload("files", id, file)}
      onSend={async (answers, password, completionSeconds) => {
        const result = await db.rpc("submit", { fid: id, ans: answers, p_password: password ?? null, p_duration_seconds: completionSeconds ?? null });
        if (result.error) return { error: result.error.message };
        let leaderboard: any[] = [];
        if (settings.show_leaderboard) {
          const board = await db.rpc("get_quiz_leaderboard", { fid: id });
          leaderboard = Array.isArray(board.data) ? board.data : [];
        }
        return { ...(result.data ?? {}), leaderboard, redirect_url: settings.redirect_url ?? null };
      }}
    />
  );
}
