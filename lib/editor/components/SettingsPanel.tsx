"use client";

import { useEffect, useState, type FormEvent } from "react";
import { db } from "../../db";
import { useI18n } from "../../preferences";

type Settings = {
  max_responses: string;
  closes_at: string;
  one_response_per_user: boolean;
  redirect_url: string;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  duration_seconds: string;
  show_leaderboard: boolean;
  result_title: string;
  result_message: string;
  result_button_text: string;
};

type Integrations = {
  notification_email: string;
  email_notifications: boolean;
  resend_api_key: string;
  email_from: string;
  resend_configured: boolean;
  telegram_configured: boolean;
  telegram_webhook: string;
  telegram_bot_token: string;
  telegram_chat_id: string;
  telegram_notifications: boolean;
  discord_webhook: string;
  discord_notifications: boolean;
  google_sheets_webhook: string;
  google_sheets_enabled: boolean;
  webhook_url: string;
  webhook_enabled: boolean;
};

type ApiKey = { id: string; label: string; token_prefix: string; created_at: string; last_used_at: string | null };
type Member = { id: string; email: string; role: "editor" | "viewer" };
type Version = { id: number; created_at: string; snapshot: any };

const emptySettings: Settings = {
  max_responses: "", closes_at: "", one_response_per_user: false,
  redirect_url: "", shuffle_questions: false, shuffle_options: false,
  duration_seconds: "", show_leaderboard: false,
  result_title: "", result_message: "", result_button_text: "",
};
const emptyIntegrations: Integrations = {
  notification_email: "", email_notifications: false,
  resend_api_key: "", email_from: "", resend_configured: false,
  telegram_bot_token: "", telegram_chat_id: "", telegram_configured: false,
  telegram_webhook: "", telegram_notifications: false,
  discord_webhook: "", discord_notifications: false,
  google_sheets_webhook: "", google_sheets_enabled: false,
  webhook_url: "", webhook_enabled: false,
};

export default function SettingsPanel({
  formId,
  ownerId,
  userId,
  responseCount,
  onMessage,
  onRestoreSnapshot,
}: {
  formId: string;
  ownerId: string;
  userId: string;
  responseCount: number;
  onMessage: (message: string) => void;
  onRestoreSnapshot: (snapshot: any) => void;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const isOwner = ownerId === userId;
  const [settings, setSettings] = useState<Settings>(emptySettings);
  const [integrations, setIntegrations] = useState<Integrations>(emptyIntegrations);
  const [members, setMembers] = useState<Member[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [views, setViews] = useState(0);
  const [workspace, setWorkspace] = useState({ public_visible: false, custom_slug: "" });
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [newApiKey, setNewApiKey] = useState("");
  const [apiKeyLabel, setApiKeyLabel] = useState("Main API key");
  const [password, setPassword] = useState("");
  const [passwordExists, setPasswordExists] = useState(false);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"editor" | "viewer">("editor");
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [telegramTestMessage, setTelegramTestMessage] = useState("");
  const [telegramTestResult, setTelegramTestResult] = useState<"success" | "error" | "pending" | "">("");
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      db.rpc("get_form_settings", { fid: formId }),
      isOwner ? db.rpc("get_form_integrations", { fid: formId }) : Promise.resolve({ data: null, error: null }),
      db.from("form_members").select("id,email,role").eq("form_id", formId).order("created_at"),
      db.from("form_versions").select("id,created_at,snapshot").eq("form_id", formId).order("created_at", { ascending: false }).limit(25),
      db.from("form_analytics").select("views").eq("form_id", formId).maybeSingle(),
      db.rpc("get_form_workspace", { fid: formId }),
      isOwner ? db.rpc("list_form_api_keys", { p_form_id: formId }) : Promise.resolve({ data: [], error: null }),
    ]).then(([settingsResult, integrationsResult, membersResult, versionsResult, analyticsResult, workspaceResult, apiKeysResult]) => {
      if (!active) return;
      if (settingsResult.data) {
        const row = settingsResult.data;
        setSettings({
          max_responses: row.max_responses == null ? "" : String(row.max_responses),
          closes_at: row.closes_at
            ? new Date(new Date(row.closes_at).getTime() - new Date(row.closes_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
            : "",
          one_response_per_user: Boolean(row.one_response_per_user),
          redirect_url: row.redirect_url ?? "",
          shuffle_questions: Boolean(row.shuffle_questions),
          shuffle_options: Boolean(row.shuffle_options),
          duration_seconds: row.duration_seconds == null ? "" : String(row.duration_seconds),
          show_leaderboard: Boolean(row.show_leaderboard),
          result_title: row.result_title ?? "",
          result_message: row.result_message ?? "",
          result_button_text: row.result_button_text ?? "",
        });
        setPasswordExists(Boolean(row.password_required));
      }
      if (integrationsResult.data) setIntegrations({
        ...emptyIntegrations,
        ...integrationsResult.data,
        notification_email: integrationsResult.data.notification_email ?? "",
        email_from: integrationsResult.data.email_from ?? "",
        telegram_chat_id: integrationsResult.data.telegram_chat_id ?? "",
        telegram_webhook: integrationsResult.data.telegram_webhook ?? "",
        discord_webhook: integrationsResult.data.discord_webhook ?? "",
        google_sheets_webhook: integrationsResult.data.google_sheets_webhook ?? "",
        webhook_url: integrationsResult.data.webhook_url ?? "",
        resend_api_key: "",
        telegram_bot_token: "",
      });
      setMembers((membersResult.data ?? []) as Member[]);
      setVersions((versionsResult.data ?? []) as Version[]);
      setViews(Number(analyticsResult.data?.views ?? 0));
      if (workspaceResult.data) setWorkspace({
        public_visible: Boolean(workspaceResult.data.public_visible),
        custom_slug: workspaceResult.data.custom_slug ?? "",
      });
      setApiKeys(Array.isArray(apiKeysResult.data) ? apiKeysResult.data : []);
      const schemaIssue = [settingsResult.error, integrationsResult.error, versionsResult.error, workspaceResult.error, apiKeysResult.error].find(Boolean);
      if (schemaIssue) onMessage(ru ? "Часть новых настроек недоступна. Выполните обновлённый supabase.sql." : "Some new settings are unavailable. Run the updated supabase.sql migration.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [formId, isOwner, ru, onMessage]);

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    setSavingSettings(true);
    const payload = {
      max_responses: settings.max_responses ? Number(settings.max_responses) : null,
      closes_at: settings.closes_at ? new Date(settings.closes_at).toISOString() : null,
      one_response_per_user: settings.one_response_per_user,
      redirect_url: settings.redirect_url.trim(),
      shuffle_questions: settings.shuffle_questions,
      shuffle_options: settings.shuffle_options,
      duration_seconds: settings.duration_seconds ? Number(settings.duration_seconds) : null,
      show_leaderboard: settings.show_leaderboard,
      result_title: settings.result_title.trim(),
      result_message: settings.result_message.trim(),
      result_button_text: settings.result_button_text.trim(),
    };
    const result = await db.rpc("save_form_settings", {
      p_form_id: formId,
      p_settings: payload,
      p_access_password: password === "" ? null : password,
    });
    setSavingSettings(false);
    if (result.error) {
      onMessage(`${ru ? "Не удалось сохранить настройки" : "Could not save settings"}: ${result.error.message}`);
      return;
    }
    if (password) setPasswordExists(true);
    setPassword("");
    onMessage(ru ? "Настройки публикации сохранены" : "Publishing settings saved");
  }

  async function removePassword() {
    setSavingSettings(true);
    const payload = {
      max_responses: settings.max_responses ? Number(settings.max_responses) : null,
      closes_at: settings.closes_at ? new Date(settings.closes_at).toISOString() : null,
      one_response_per_user: settings.one_response_per_user,
      redirect_url: settings.redirect_url.trim(),
      shuffle_questions: settings.shuffle_questions,
      shuffle_options: settings.shuffle_options,
      duration_seconds: settings.duration_seconds ? Number(settings.duration_seconds) : null,
      show_leaderboard: settings.show_leaderboard,
      result_title: settings.result_title.trim(),
      result_message: settings.result_message.trim(),
      result_button_text: settings.result_button_text.trim(),
    };
    const result = await db.rpc("save_form_settings", { p_form_id: formId, p_settings: payload, p_access_password: "" });
    setSavingSettings(false);
    if (result.error) onMessage(result.error.message);
    else { setPasswordExists(false); onMessage(ru ? "Защита паролем отключена" : "Password protection disabled"); }
  }

  async function saveIntegrations(event: FormEvent) {
    event.preventDefault();
    setSavingIntegrations(true);
    const result = await db.rpc("save_form_integrations", { p_form_id: formId, p_integrations: integrations });
    setSavingIntegrations(false);
    if (result.error) {
      onMessage(`${ru ? "Ошибка интеграций" : "Integration error"}: ${result.error.message}`);
      return;
    }
    if (integrations.telegram_bot_token.trim()) {
      setIntegrations((current) => ({ ...current, telegram_bot_token: "", telegram_configured: true }));
    }
    onMessage(ru ? "Интеграции сохранены" : "Integrations saved");
  }

  async function testTelegramConnection() {
    setTestingTelegram(true);
    setTelegramTestMessage(ru ? "Сохраняю настройки и отправляю тестовое сообщение…" : "Saving settings and sending a test message…");
    setTelegramTestResult("pending");

    const saved = await db.rpc("save_form_integrations", { p_form_id: formId, p_integrations: integrations });
    if (saved.error) {
      setTelegramTestResult("error");
      setTelegramTestMessage(`${ru ? "Не удалось сохранить Telegram-настройки" : "Could not save Telegram settings"}: ${saved.error.message}`);
      setTestingTelegram(false);
      return;
    }
    if (integrations.telegram_bot_token.trim()) {
      setIntegrations((current) => ({ ...current, telegram_bot_token: "", telegram_configured: true }));
    }

    const queued = await db.rpc("test_telegram_integration", { p_form_id: formId, p_language: locale });
    if (queued.error || !queued.data) {
      setTelegramTestResult("error");
      setTelegramTestMessage(`${ru ? "Не удалось запустить проверку" : "Could not start the test"}: ${queued.error?.message ?? "Unknown error"}`);
      setTestingTelegram(false);
      return;
    }

    const deliveryId = queued.data as string;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => window.setTimeout(resolve, 700));
      const checked = await db.rpc("get_telegram_test_status", { p_delivery_id: deliveryId });
      if (checked.error) {
        setTelegramTestResult("error");
        setTelegramTestMessage(`${ru ? "Не удалось проверить доставку" : "Could not check delivery"}: ${checked.error.message}`);
        setTestingTelegram(false);
        return;
      }
      const status = checked.data as { status?: string; message?: string } | null;
      if (status?.status === "success") {
        setTelegramTestResult("success");
        setTelegramTestMessage(ru ? "Тестовое сообщение доставлено в Telegram." : "Test message delivered to Telegram.");
        setTestingTelegram(false);
        return;
      }
      if (status?.status === "error") {
        setTelegramTestResult("error");
        setTelegramTestMessage(`${ru ? "Telegram отклонил сообщение" : "Telegram rejected the message"}: ${status.message ?? "Unknown error"}`);
        setTestingTelegram(false);
        return;
      }
    }

    setTelegramTestResult("pending");
    setTelegramTestMessage(ru ? "Запрос поставлен в очередь, но Telegram пока не ответил. Проверьте статус pg_net в Supabase." : "The request is queued, but Telegram has not responded yet. Check pg_net status in Supabase.");
    setTestingTelegram(false);
  }

  async function saveWorkspace(event: FormEvent) {
    event.preventDefault();
    setSavingWorkspace(true);
    const slug = workspace.custom_slug.trim().toLowerCase() || null;
    const result = await db.from("form_workspace").update({
      public_visible: workspace.public_visible,
      custom_slug: slug,
    }).eq("form_id", formId);
    setSavingWorkspace(false);
    if (result.error) onMessage(`${ru ? "Не удалось сохранить публичную ссылку" : "Could not save public link"}: ${result.error.message}`);
    else onMessage(ru ? "Публичные настройки сохранены" : "Public settings saved");
  }

  async function inviteMember(event: FormEvent) {
    event.preventDefault();
    const result = await db.rpc("save_form_member", { p_form_id: formId, p_email: memberEmail, p_role: memberRole });
    if (result.error) { onMessage(result.error.message); return; }
    const reloaded = await db.from("form_members").select("id,email,role").eq("form_id", formId).order("created_at");
    setMembers((reloaded.data ?? []) as Member[]);
    setMemberEmail("");
    onMessage(ru ? "Участник добавлен. Доступ появится после входа с этой почтой." : "Member added. Access is available after signing in with this email.");
  }

  async function removeMember(email: string) {
    const result = await db.rpc("delete_form_member", { p_form_id: formId, p_email: email });
    if (result.error) onMessage(result.error.message);
    else setMembers((current) => current.filter((member) => member.email !== email));
  }

  async function createApiKey(event: FormEvent) {
    event.preventDefault();
    const result = await db.rpc("create_form_api_key", { p_form_id: formId, p_label: apiKeyLabel });
    if (result.error) { onMessage(result.error.message); return; }
    setNewApiKey(result.data?.token ?? "");
    const refreshed = await db.rpc("list_form_api_keys", { p_form_id: formId });
    setApiKeys(Array.isArray(refreshed.data) ? refreshed.data : []);
    onMessage(ru ? "API-ключ создан. Скопируйте его сейчас — повторно показать секрет нельзя." : "API key created. Copy it now; the secret cannot be shown again.");
  }

  async function revokeApiKey(keyId: string) {
    const result = await db.rpc("delete_form_api_key", { p_form_id: formId, p_key_id: keyId });
    if (result.error) onMessage(result.error.message);
    else setApiKeys((current) => current.filter((key) => key.id !== keyId));
  }

  if (loading) return <section className="settings-panel"><div className="empty"><span className="spinner" /></div></section>;

  return (
    <section className="settings-panel">
      <header className="settings-heading">
        <div><p className="eyebrow">EMBERFORM</p><h1>{ru ? "Настройки формы" : "Form settings"}</h1></div>
        <div className="settings-metrics">
          <div><strong>{views}</strong><span>{ru ? "просмотров" : "views"}</span></div>
          <div><strong>{responseCount}</strong><span>{ru ? "ответов" : "responses"}</span></div>
        </div>
      </header>

      <form className="settings-block" onSubmit={saveSettings}>
        <h2>{ru ? "Публикация и доступ" : "Publishing & access"}</h2>
        <div className="settings-grid">
          <label className="fld"><span>{ru ? "Максимум ответов" : "Response limit"}</span><input type="number" min="1" max="1000000" value={settings.max_responses} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, max_responses: event.target.value })} placeholder={ru ? "Без ограничений" : "Unlimited"} /></label>
          <label className="fld"><span>{ru ? "Закрыть форму в дату" : "Close form at"}</span><input type="datetime-local" value={settings.closes_at} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, closes_at: event.target.value })} /></label>
          <label className="fld"><span>{ru ? "Перенаправление после отправки" : "Redirect after submission"}</span><input type="url" value={settings.redirect_url} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, redirect_url: event.target.value })} placeholder="https://example.com/thanks" /></label>
          <label className="fld"><span>{ru ? "Таймер теста, секунд" : "Quiz timer, seconds"}</span><input type="number" min="10" max="86400" value={settings.duration_seconds} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, duration_seconds: event.target.value })} placeholder={ru ? "Отключён" : "Disabled"} /></label>
        </div>
        <label className="settings-toggle"><input type="checkbox" checked={settings.one_response_per_user} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, one_response_per_user: event.target.checked })} /><span>{ru ? "Один ответ с одного IP-адреса" : "One response per IP address"}</span></label>
        <label className="settings-toggle"><input type="checkbox" checked={settings.shuffle_questions} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, shuffle_questions: event.target.checked })} /><span>{ru ? "Перемешивать вопросы (если нет ветвления и разделов)" : "Shuffle questions (when there are no branches or sections)"}</span></label>
        <label className="settings-toggle"><input type="checkbox" checked={settings.shuffle_options} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, shuffle_options: event.target.checked })} /><span>{ru ? "Перемешивать варианты ответа" : "Shuffle answer options"}</span></label>
        <label className="settings-toggle"><input type="checkbox" checked={settings.show_leaderboard} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, show_leaderboard: event.target.checked })} /><span>{ru ? "Показывать таблицу лидеров квиза" : "Show quiz leaderboard"}</span></label>
        <h3>{ru ? "Страница результата" : "Result page"}</h3>
        <label className="fld"><span>{ru ? "Заголовок" : "Title"}</span><input maxLength={180} value={settings.result_title} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, result_title: event.target.value })} placeholder={ru ? "По умолчанию: текст благодарности формы" : "Default: form thank-you text"} /></label>
        <label className="fld"><span>{ru ? "Дополнительное сообщение" : "Message"}</span><textarea rows={3} maxLength={2000} value={settings.result_message} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, result_message: event.target.value })} /></label>
        <label className="fld"><span>{ru ? "Текст кнопки перехода" : "Redirect button label"}</span><input maxLength={80} value={settings.result_button_text} disabled={!isOwner} onChange={(event) => setSettings({ ...settings, result_button_text: event.target.value })} placeholder={ru ? "Продолжить" : "Continue"} /></label>
        <div className="settings-grid">
          <label className="fld"><span>{ru ? "Новый пароль формы" : "New form password"}</span><input type="password" autoComplete="new-password" value={password} disabled={!isOwner} onChange={(event) => setPassword(event.target.value)} placeholder={passwordExists ? (ru ? "Пароль уже установлен" : "Password is already set") : (ru ? "Необязательно" : "Optional")} /></label>
          <div className="settings-action-cell">
            {passwordExists && isOwner && <button type="button" className="btn ghost bad sm" onClick={removePassword}>{ru ? "Отключить пароль" : "Remove password"}</button>}
          </div>
        </div>
        {isOwner && <button className="btn primary" disabled={savingSettings}>{savingSettings ? "…" : (ru ? "Сохранить настройки" : "Save settings")}</button>}
      </form>

      <form className="settings-block" onSubmit={saveWorkspace}>
        <h2>{ru ? "Публичная страница и ссылки" : "Public page & links"}</h2>
        <label className="fld"><span>{ru ? "Адрес формы" : "Form slug"}</span><div className="slug-input"><span>/p/</span><input value={workspace.custom_slug} disabled={!isOwner} onChange={(event) => setWorkspace({ ...workspace, custom_slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} placeholder="my-form" maxLength={49} /></div></label>
        <label className="settings-toggle"><input type="checkbox" checked={workspace.public_visible} disabled={!isOwner} onChange={(event) => setWorkspace({ ...workspace, public_visible: event.target.checked })} /><span>{ru ? "Показывать форму в моей публичной странице" : "Show this form on my public profile"}</span></label>
        {workspace.custom_slug && <p className="settings-help">{ru ? "Публичная ссылка:" : "Public link:"} <a href={`/p/${workspace.custom_slug}`} target="_blank" rel="noreferrer">{`/p/${workspace.custom_slug}`}</a></p>}
        <p className="settings-help">{ru ? "Профиль автора:" : "Author profile:"} <a href={`/u/${ownerId}`} target="_blank" rel="noreferrer">{`/u/${ownerId}`}</a></p>
        {isOwner && <button className="btn primary" disabled={savingWorkspace}>{savingWorkspace ? "…" : (ru ? "Сохранить публичные настройки" : "Save public settings")}</button>}
      </form>

      <section className="settings-block">
        <h2>{ru ? "Участники и роли" : "Collaborators & roles"}</h2>
        {members.length ? <div className="member-list">{members.map((member) => <div className="member-row" key={member.id}><span>{member.email}</span><span className="member-role">{member.role === "editor" ? (ru ? "Редактор" : "Editor") : (ru ? "Только просмотр" : "Viewer")}</span>{isOwner && <button className="btn ghost bad sm" onClick={() => removeMember(member.email)}>{ru ? "Удалить" : "Remove"}</button>}</div>)}</div> : <p className="settings-help">{ru ? "Пока никого нет." : "No collaborators yet."}</p>}
        {isOwner && <form className="member-invite" onSubmit={inviteMember}><input type="email" required value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="colleague@example.com" /><select value={memberRole} onChange={(event) => setMemberRole(event.target.value as "editor" | "viewer")}><option value="editor">{ru ? "Редактор" : "Editor"}</option><option value="viewer">{ru ? "Только просмотр" : "Viewer"}</option></select><button className="btn" type="submit">{ru ? "Пригласить" : "Invite"}</button></form>}
      </section>

      <form className="settings-block" onSubmit={saveIntegrations}>
        <h2>{ru ? "Уведомления и интеграции" : "Notifications & integrations"}</h2>
        <div className="settings-integration">
          <label className="settings-toggle"><input type="checkbox" checked={integrations.email_notifications} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, email_notifications: event.target.checked })} /><span>Email</span></label>
          <input type="email" value={integrations.notification_email} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, notification_email: event.target.value })} placeholder="you@example.com" />
          <input type="text" value={integrations.email_from} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, email_from: event.target.value })} placeholder="Emberform <forms@example.com>" />
          <input type="password" autoComplete="new-password" value={integrations.resend_api_key} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, resend_api_key: event.target.value })} placeholder={integrations.resend_configured ? (ru ? "Ключ Resend уже сохранён" : "Resend key already saved") : "re_..."} />
          <p className="settings-help">{ru ? "Почта отправляется через Resend и Supabase pg_net. API-ключ хранится только в базе и не возвращается в браузер." : "Email is delivered through Resend and Supabase pg_net. The API key is stored server-side and never returned to the browser."}</p>
        </div>
        <div className="settings-integration">
          <label className="settings-toggle"><input type="checkbox" checked={integrations.telegram_notifications} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, telegram_notifications: event.target.checked })} /><span>{ru ? "Уведомления Telegram" : "Telegram notifications"}</span></label>
          <input type="password" autoComplete="new-password" value={integrations.telegram_bot_token} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, telegram_bot_token: event.target.value })} placeholder={integrations.telegram_configured ? (ru ? "Токен бота уже сохранён" : "Bot token already saved") : "123456:ABC..."} />
          <input type="text" value={integrations.telegram_chat_id} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, telegram_chat_id: event.target.value })} placeholder="Telegram chat ID" />
          <p className="settings-help">{ru ? "После нового ответа бот отправит сообщение в этот чат. Сохраните настройки, затем проверьте соединение тестовым сообщением." : "The bot sends a message to this chat after each new response. Save the settings, then verify the connection with a test message."}</p>
          {isOwner && <div className="telegram-test-row">
            <button type="button" className="btn sm" onClick={testTelegramConnection} disabled={testingTelegram || (!integrations.telegram_configured && !integrations.telegram_bot_token.trim()) || !integrations.telegram_chat_id.trim()}>
              {testingTelegram ? (ru ? "Проверяю…" : "Testing…") : (ru ? "Отправить тест" : "Send test")}
            </button>
            {telegramTestMessage && <p className={`settings-help telegram-test-status ${telegramTestResult}`} role="status" aria-live="polite">{telegramTestMessage}</p>}
          </div>}
        </div>
        <div className="settings-integration">
          <label className="settings-toggle"><input type="checkbox" checked={integrations.discord_notifications} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, discord_notifications: event.target.checked })} /><span>Discord webhook</span></label>
          <input type="url" value={integrations.discord_webhook} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, discord_webhook: event.target.value })} placeholder="https://discord.com/api/webhooks/..." />
        </div>
        <div className="settings-integration">
          <label className="settings-toggle"><input type="checkbox" checked={integrations.google_sheets_enabled} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, google_sheets_enabled: event.target.checked })} /><span>Google Sheets</span></label>
          <input type="url" value={integrations.google_sheets_webhook} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, google_sheets_webhook: event.target.value })} placeholder="https://script.google.com/macros/s/.../exec" />
        </div>
        <div className="settings-integration">
          <label className="settings-toggle"><input type="checkbox" checked={integrations.webhook_enabled} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, webhook_enabled: event.target.checked })} /><span>Generic webhook / API</span></label>
          <input type="url" value={integrations.webhook_url} disabled={!isOwner} onChange={(event) => setIntegrations({ ...integrations, webhook_url: event.target.value })} placeholder="https://example.com/webhook" />
          <p className="settings-help">{ru ? "При доступном pg_net Supabase отправляет JSON-событие response.created после нового ответа. Не используйте URL, который не контролируете." : "When pg_net is available, Supabase sends a response.created JSON event after a new response. Only use endpoints you control."}</p>
        </div>
        {isOwner && <button className="btn primary" disabled={savingIntegrations}>{savingIntegrations ? "…" : (ru ? "Сохранить интеграции" : "Save integrations")}</button>}
      </form>

      <section className="settings-block">
        <h2>API</h2>
        <p className="settings-help">{ru ? "Создайте ключ для чтения ответов через REST API. Ключ показывается только один раз." : "Create a bearer key to read responses through the REST API. A key is shown only once."}</p>
        {newApiKey && <div className="api-key-secret"><code>{newApiKey}</code><button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(newApiKey)}>{ru ? "Копировать" : "Copy"}</button></div>}
        {apiKeys.map((key) => <div className="member-row" key={key.id}><span>{key.label} <small>{key.token_prefix}…</small></span><span className="settings-help">{key.last_used_at ? (ru ? "Использован " : "Used ") + new Date(key.last_used_at).toLocaleDateString() : (ru ? "Не использовался" : "Never used")}</span>{isOwner && <button className="btn ghost bad sm" onClick={() => revokeApiKey(key.id)}>{ru ? "Отозвать" : "Revoke"}</button>}</div>)}
        {isOwner && <form className="api-key-create" onSubmit={createApiKey}><input value={apiKeyLabel} onChange={(event) => setApiKeyLabel(event.target.value)} maxLength={80} required placeholder={ru ? "Название ключа" : "Key label"} /><button className="btn" type="submit">{ru ? "Создать API-ключ" : "Create API key"}</button></form>}
        <pre className="api-example"><code>{`curl -H "Authorization: Bearer ef_live_…" \
  "${typeof window !== "undefined" ? window.location.origin : "https://your-domain.com"}/api/v1/forms/${formId}/responses"`}</code></pre>
      </section>

      <section className="settings-block">
        <h2>{ru ? "История изменений" : "Version history"}</h2>
        {versions.length ? <div className="version-list">{versions.map((version) => <div className="version-row" key={version.id}><div><strong>{new Date(version.created_at).toLocaleString(ru ? "ru-RU" : "en-US")}</strong><span>{version.snapshot?.title || (ru ? "Без названия" : "Untitled")}</span></div><button className="btn ghost sm" disabled={!isOwner} onClick={() => { if (window.confirm(ru ? "Восстановить эту версию? Текущая версия останется в истории." : "Restore this version? The current version will remain in history.")) onRestoreSnapshot(version.snapshot); }}>{ru ? "Восстановить" : "Restore"}</button></div>)}</div> : <p className="settings-help">{ru ? "История появится после первого изменения формы." : "History appears after the first form edit."}</p>}
      </section>

    </section>
  );
}
