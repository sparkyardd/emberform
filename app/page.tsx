"use client";
import { useEffect, useState, type FormEvent } from "react";

import { db, blank, game, isConfigured, removeFormAssets, q } from "../lib/db";
import type { Data } from "../lib/form/types";
import AuthScreen from "../lib/auth/AuthScreen";
import { authError } from "../lib/auth/auth-error";
import DashboardScreen from "../lib/dashboard/DashboardScreen";
import type { FolderRecord, FormRecord, WorkspaceMeta } from "../lib/dashboard/types";
import { AuthBrandAside } from "../lib/ui/Brand";
import { navigateWithLoading } from "../lib/ui/navigation";
import { useI18n } from "../lib/preferences";
import { bootstrapAuthState } from "../lib/auth/auth-bootstrap";

export default function Home() {
  const { locale, t } = useI18n();
  const [user, setUser] = useState<any>();
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [responseCounts, setResponseCounts] = useState<Record<string, number>>({});
  const [loadingForms, setLoadingForms] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<FormRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isConfigured) {
      setUser(null);
      return;
    }

    return bootstrapAuthState(db, {
      onUser: setUser,
      onPasswordRecovery: () => setRecovery(true),
    });
  }, []);

  useEffect(() => {
    if (!user || !isConfigured) {
      setForms([]);
      setFolders([]);
      setResponseCounts({});
      return;
    }
    let active = true;
    setLoadingForms(true);
    Promise.all([
      db.from("form_private").select("forms(*)"),
      db.from("form_members").select("form_id,role").ilike("email", user.email ?? ""),
      db.from("form_workspace").select("*"),
      db.from("form_folders").select("id,name,created_at").order("created_at"),
      db.from("responses").select("form_id"),
    ]).then(async ([formsResult, membersResult, workspaceResult, foldersResult, responsesResult]) => {
      if (!active) return;
      const editableForms = (formsResult.data ?? []).map((item: any) => item.forms).filter(Boolean) as FormRecord[];
      const editableIds = new Set(editableForms.map((form) => form.id));
      const sharedIds = (membersResult.data ?? []).map((item: any) => item.form_id).filter((formId: string) => !editableIds.has(formId));
      const sharedResult = sharedIds.length
        ? await db.from("forms").select("*").in("id", sharedIds)
        : { data: [], error: null };
      if (!active) return;
      const metaById = new Map<string, WorkspaceMeta>();
      for (const item of workspaceResult.data ?? []) metaById.set(item.form_id, item as WorkspaceMeta);
      const records = [...editableForms, ...((sharedResult.data ?? []) as FormRecord[])]
        .map((form) => ({ ...form, workspace: metaById.get(form.id) }))
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
      const counts: Record<string, number> = {};
      for (const response of responsesResult.data ?? []) counts[response.form_id] = (counts[response.form_id] ?? 0) + 1;
      setForms(records);
      setFolders((foldersResult.data ?? []) as FolderRecord[]);
      setResponseCounts(counts);
      if ((formsResult.error && !records.length) || membersResult.error || workspaceResult.error || foldersResult.error || sharedResult.error) {
        setError(locale === "ru" ? "Часть данных недоступна. Проверьте обновлённый supabase.sql и права доступа." : "Some data is unavailable. Check the updated supabase.sql migration and access policies.");
      }
      setLoadingForms(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!msg || !user) return;
    const timer = window.setTimeout(() => setMsg(""), 4000);
    return () => window.clearTimeout(timer);
  }, [msg, user]);

  async function create(data: Data) {
    setBusy(true);
    setError("");
    const result = await db.from("forms").insert({ data }).select("id").single();
    setBusy(false);
    if (result.error) {
      setError(`${locale === "ru" ? "Не удалось создать форму" : "Could not create form"}: ${result.error.message}`);
      return;
    }
    navigateWithLoading("/e/" + result.data.id);
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      if (authMode === "signup") {
        const result = await db.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          setMsg(locale === "ru" ? "Аккаунт создан" : "Account created");
        } else {
          setMsg(locale === "ru" ? "Подтвердите почту по ссылке из письма и войдите" : "Confirm your email using the link we sent, then sign in");
        }
      } else {
        const result = await db.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        setMsg("");
      }
    } catch (caught) {
      setError(authError(caught, locale));
    } finally {
      setBusy(false);
    }
  }

  async function sendReset() {
    if (!email.trim()) {
      setError(locale === "ru" ? "Укажите почту" : "Enter your email address");
      return;
    }
    setBusy(true);
    setError("");
    const result = await db.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    setBusy(false);
    if (result.error) setError(authError(result.error, locale));
    else setMsg(locale === "ru" ? "Письмо для сброса пароля отправлено" : "Password reset email sent");
  }

  async function saveNewPassword(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await db.auth.updateUser({ password: newPassword });
    setBusy(false);
    if (result.error) setError(authError(result.error, locale));
    else {
      setRecovery(false);
      setNewPassword("");
      setMsg(locale === "ru" ? "Пароль обновлён" : "Password updated");
    }
  }

  async function signOut() {
    setBusy(true);
    const result = await db.auth.signOut();
    setBusy(false);
    if (result.error) setError(result.error.message);
    else {
      setForms([]);
      setFolders([]);
      setResponseCounts({});
      setMsg("");
    }
  }

  async function deleteForm() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    const assetsRemoved = await removeFormAssets(deleteTarget.id);
    const result = await db.from("forms").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (result.error) {
      setError(`${locale === "ru" ? "Не удалось удалить форму" : "Could not delete form"}: ${result.error.message}`);
      return;
    }
    setForms((current) => current.filter((form) => form.id !== deleteTarget.id));
    setDeleteTarget(null);
    setMsg(assetsRemoved ? (locale === "ru" ? "Форма удалена" : "Form deleted") : (locale === "ru" ? "Форма удалена, часть файлов могла остаться в хранилище" : "Form deleted; some stored files may remain"));
  }

  async function createTemplate(template: string) {
    const data = blank(locale);
    if (template === "feedback") {
      data.title = locale === "ru" ? "Обратная связь" : "Feedback";
      data.questions = [q(locale === "ru" ? "Насколько вероятно, что вы порекомендуете нас?" : "How likely are you to recommend us?", "nps", [], true, locale), q(locale === "ru" ? "Что мы можем улучшить?" : "What can we improve?", "long", [], false, locale)];
    } else if (template === "event") {
      data.title = locale === "ru" ? "Регистрация на событие" : "Event registration";
      data.questions = [q(locale === "ru" ? "Ваше имя" : "Your name", "short", [], true, locale), q(locale === "ru" ? "Электронная почта" : "Email address", "email", [], true, locale), q(locale === "ru" ? "Телефон" : "Phone", "phone", [], false, locale), q(locale === "ru" ? "Дата участия" : "Attendance date", "date", [], true, locale)];
    } else if (template === "survey") {
      data.title = locale === "ru" ? "Опрос" : "Survey";
      data.questions = [q(locale === "ru" ? "Как вы узнали о нас?" : "How did you hear about us?", "one", locale === "ru" ? ["Поиск", "Социальные сети", "Друзья", "Другое"] : ["Search", "Social media", "Friends", "Other"], true, locale), q(locale === "ru" ? "Ваш комментарий" : "Your comments", "long", [], false, locale)];
    } else if (template === "quiz") {
      data.title = locale === "ru" ? "Небольшой квиз" : "Quick quiz";
      data.showScore = true;
      data.questions = [q(locale === "ru" ? "Какой ответ правильный?" : "Which answer is correct?", "one", locale === "ru" ? ["Первый", "Второй", "Третий"] : ["First", "Second", "Third"], true, locale), q(locale === "ru" ? "Дополнительный вопрос" : "Bonus question", "many", locale === "ru" ? ["Вариант A", "Вариант B", "Вариант C"] : ["Option A", "Option B", "Option C"], false, locale)];
    }
    await create(data);
  }

  async function createFolder(name: string) {
    const result = await db.from("form_folders").insert({ name }).select("id,name,created_at").single();
    if (result.error) { setError(`${locale === "ru" ? "Не удалось создать папку" : "Could not create folder"}: ${result.error.message}`); return; }
    setFolders((current) => [...current, result.data as FolderRecord]);
    setMsg(locale === "ru" ? "Папка создана" : "Folder created");
  }

  async function deleteFolder(folder: FolderRecord): Promise<boolean> {
    const result = await db.from("form_folders").delete().eq("id", folder.id);
    if (result.error) {
      setError(`${locale === "ru" ? "Не удалось удалить папку" : "Could not delete folder"}: ${result.error.message}`);
      return false;
    }

    setFolders((current) => current.filter((item) => item.id !== folder.id));
    setForms((current) => current.map((form) => {
      const workspace = form.workspace;
      return workspace?.folder_id === folder.id
        ? { ...form, workspace: { ...workspace, folder_id: null } }
        : form;
    }));
    setMsg(locale === "ru"
      ? `Папка «${folder.name}» удалена. Формы перемещены в «Без папки».`
      : `Folder “${folder.name}” deleted. Its forms were moved to “Unfiled”.`);
    return true;
  }

  async function updateWorkspace(formId: string, patch: Partial<WorkspaceMeta>) {
    const result = await db.from("form_workspace").update(patch).eq("form_id", formId);
    if (result.error) { setError(`${locale === "ru" ? "Не удалось обновить форму" : "Could not update form"}: ${result.error.message}`); return; }
    setForms((current) => current.map((form) => form.id === formId ? { ...form, workspace: { form_id: formId, folder_id: null, is_favorite: false, is_archived: false, deleted_at: null, public_visible: false, custom_slug: null, tags: [], ...form.workspace, ...patch } } : form));
  }

  async function moveToTrash(form: FormRecord) {
    await updateWorkspace(form.id, { deleted_at: new Date().toISOString(), is_archived: false });
    setMsg(locale === "ru" ? "Форма перемещена в корзину" : "Form moved to trash");
  }

  async function restoreForm(form: FormRecord) {
    await updateWorkspace(form.id, { deleted_at: null, is_archived: false });
    setMsg(locale === "ru" ? "Форма восстановлена" : "Form restored");
  }

  async function duplicateForm(form: FormRecord) {
    setBusy(true);
    const result = await db.from("forms").insert({ data: form.data, published: false }).select("id").single();
    setBusy(false);
    if (result.error) { setError(`${locale === "ru" ? "Не удалось дублировать форму" : "Could not duplicate form"}: ${result.error.message}`); return; }
    if (form.workspace?.folder_id) await db.from("form_workspace").update({ folder_id: form.workspace.folder_id }).eq("form_id", result.data.id);
    navigateWithLoading(`/e/${result.data.id}`);
  }

  if (!isConfigured) {
    return <main className="auth">
      <AuthBrandAside />
      <section className="auth-panel"><div className="auth-box">
        <h1 className="auth-title">Supabase</h1>
        <div className="setup-code"><code>NEXT_PUBLIC_SUPABASE_URL=</code><code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=</code></div>
        <p className="cap">.env.local</p>
      </div></section>
    </main>;
  }

  if (user === undefined) {
    return (
      <main className="center-state auth-bootstrap" role="status" aria-label={t("loading")}>
        <span className="spinner" />
      </main>
    );
  }

  if (!user || recovery) {
    return (
      <main className="auth">
        <AuthBrandAside />
        <AuthScreen
          recovery={recovery}
          authMode={authMode}
          email={email}
          password={password}
          showPassword={showPassword}
          newPassword={newPassword}
          busy={busy}
          error={error}
          message={msg}
          onAuthModeChange={(mode) => {
            setAuthMode(mode);
            setError("");
            setMsg("");
          }}
          onEmailChange={setEmail}
          onPasswordChange={setPassword}
          onTogglePassword={() => setShowPassword((value) => !value)}
          onNewPasswordChange={setNewPassword}
          onSubmitAuth={submitAuth}
          onSendReset={sendReset}
          onSaveNewPassword={saveNewPassword}
        />
      </main>
    );
  }

  return (
    <DashboardScreen
      userId={user.id}
      userEmail={user.email}
      forms={forms}
      folders={folders}
      responseCounts={responseCounts}
      loadingForms={loadingForms}
      busy={busy}
      error={error}
      message={msg}
      deleteTarget={deleteTarget}
      deleting={deleting}
      onSignOut={signOut}
      onCreateBlank={() => create(blank(locale))}
      onCreateGame={() => create(game(locale))}
      onCreateTemplate={createTemplate}
      onCreateFolder={createFolder}
      onDeleteFolder={deleteFolder}
      onUpdateWorkspace={updateWorkspace}
      onMoveToTrash={moveToTrash}
      onRestore={restoreForm}
      onPermanentDelete={setDeleteTarget}
      onDuplicate={duplicateForm}
      onDeleteConfirm={deleteForm}
      onDismissDelete={() => setDeleteTarget(null)}
    />
  );
}
