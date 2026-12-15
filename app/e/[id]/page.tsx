"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { db, removeFormAssets } from "../../../lib/db";
import type { Data, Q, Theme } from "../../../lib/form/types";
import FormView from "../../../lib/form/FormView";
import { buildResponseTable, toCsvContent } from "../../../lib/editor/answer-data";
import { normalizeData, sanitizeJumps } from "../../../lib/editor/form-data";
import { LatestSaveQueue } from "../../../lib/editor/save-queue";
import type { EditorTab, PrivateData, ResponseRow, SaveState } from "../../../lib/editor/types";
import AnswersPanel from "../../../lib/editor/components/AnswersPanel";
import DesignSettings from "../../../lib/editor/components/DesignSettings";
import EditorToolbar from "../../../lib/editor/components/EditorToolbar";
import QuestionsEditor from "../../../lib/editor/components/QuestionsEditor";
import SettingsPanel from "../../../lib/editor/components/SettingsPanel";
import { useI18n } from "../../../lib/preferences";
import { navigateWithLoading } from "../../../lib/ui/navigation";

export default function Editor() {
  const { t, locale } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Data>();
  const [pub, setPub] = useState(false);
  const [tab, setTab] = useState<EditorTab>("Вопросы");
  const [rows, setRows] = useState<ResponseRow[]>([]);
  const [views, setViews] = useState(0);
  const [msg, setMsg] = useState("");
  const [priv, setPriv] = useState<PrivateData | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [canEdit, setCanEdit] = useState(true);
  const [ownerId, setOwnerId] = useState("");
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [userId, setUserId] = useState("");
  const [remoteConflict, setRemoteConflict] = useState(false);
  const [notifyState, setNotifyState] = useState<NotificationPermission | "unsupported">("default");
  const me = useRef(Math.random().toString(36).slice(2));
  const saved = useRef("");
  const currentData = useRef<Data | undefined>(undefined);
  currentData.current = data;
  const revision = useRef(1);
  const savedPrivate = useRef("");
  const privateRevision = useRef(1);
  const formSaveQueue = useRef(new LatestSaveQueue());
  const privateSaveQueue = useRef(new LatestSaveQueue());

  useEffect(() => {
    let active = true;
    setSaveState("loading");
    setRemoteConflict(false);
    Promise.all([
      db.from("forms").select("*").eq("id", id).maybeSingle(),
      db.from("form_private").select("*").eq("form_id", id).maybeSingle(),
      db.auth.getUser(),
      db.rpc("can_edit", { p_form_id: id }),
    ]).then(([formResult, privateResult, userResult, permissionResult]) => {
      if (!active) return;
      if (formResult.error || !formResult.data) {
        setMsg(formResult.error?.message || (locale === "ru" ? "Форма не найдена или нет доступа" : "Form not found or access denied"));
        setSaveState("error");
        return;
      }
      const loaded = normalizeData(formResult.data.data);
      revision.current = Number(formResult.data.revision ?? 1);
      setData(loaded);
      saved.current = JSON.stringify(loaded);
      setPub(Boolean(formResult.data.published));
      setOwnerId(formResult.data.owner ?? "");
      setUserId(userResult.data.user?.id ?? "");
      const editable = Boolean(permissionResult.data);
      setCanEdit(editable);
      setCanDelete(
        Boolean(
          userResult.data.user &&
            userResult.data.user.id === formResult.data.owner,
        ),
      );
      const privateData: PrivateData = {
        form_id: id,
        keys: privateResult.data?.keys ?? {},
        editors: privateResult.data?.editors ?? [],
        revision: Number(privateResult.data?.revision ?? 1),
      };
      privateRevision.current = privateData.revision ?? 1;
      setPriv(editable ? privateData : null);
      savedPrivate.current = JSON.stringify({
        keys: privateData.keys,
        editors: privateData.editors,
      });
      setSaveState("saved");
      if (privateResult.error && editable) setMsg(`${locale === "ru" ? "Доступ не загрузился" : "Access settings could not be loaded"}: ${privateResult.error.message}`);
    });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    const channel = db
      .channel("editor-" + id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "forms",
          filter: "id=eq." + id,
        },
        (payload: any) => {
          setPub(Boolean(payload.new.published));

          const incomingRevision = Number(payload.new.revision ?? revision.current);
          if (Number.isFinite(incomingRevision)) {
            revision.current = Math.max(revision.current, incomingRevision);
          }
          if (payload.new.by === me.current || !payload.new.data) return;

          const incoming = normalizeData(payload.new.data);
          const incomingSnapshot = JSON.stringify(incoming);
          const localSnapshot = currentData.current
            ? JSON.stringify(currentData.current)
            : saved.current;

          if (localSnapshot !== saved.current && localSnapshot !== incomingSnapshot) {
            formSaveQueue.current.invalidate();
            setRemoteConflict(true);
            setSaveState("error");
            setMsg((locale === "ru" ? "Форму изменил другой редактор. Локальные изменения оставлены в этой вкладке; скопируйте их перед обновлением страницы." : "Another editor changed this form. Your local changes remain in this tab; copy them before refreshing." ));
            return;
          }

          formSaveQueue.current.invalidate();
          saved.current = incomingSnapshot;
          if (localSnapshot !== incomingSnapshot) setData(incoming);
          setSaveState("saved");
          if (localSnapshot !== incomingSnapshot) setMsg((locale === "ru" ? "Форму обновил другой редактор" : "The form was updated by another editor"));
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "responses",
          filter: "form_id=eq." + id,
        },
        (payload: any) => {
          setRows((current) =>
            current.some((row) => row.id === payload.new.id)
              ? current
              : [...current, payload.new],
          );
          setMsg((locale === "ru" ? "Новый ответ" : "New response"));

          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            new Notification("Emberform", {
              body: locale === "ru" ? "Новый ответ в форме" : "New response to your form",
            });
          }
        },
      )
      .subscribe();

    return () => {
      db.removeChannel(channel);
    };
  }, [id]);

  useEffect(() => {
    if (!data || remoteConflict) return;
    const snapshot = JSON.stringify(data);
    if (snapshot === saved.current && !formSaveQueue.current.isBusy) return;
    setSaveState("saving");

    const timer = window.setTimeout(async () => {
      const task = formSaveQueue.current.enqueue(async () => {
        const result = await db.rpc("save_form_data", {
          p_form_id: id,
          p_data: data,
          p_by: me.current,
          p_expected_revision: revision.current,
        });
        if (result.error) throw result.error;
        const nextRevision = Number(result.data);
        if (Number.isFinite(nextRevision)) {
          revision.current = Math.max(revision.current, nextRevision);
        }
        return result.data;
      });

      try {
        const outcome = await task.promise;
        if (outcome.status === "skipped" || outcome.status === "superseded") return;
        saved.current = snapshot;
        setSaveState("saved");
      } catch (caught) {
        if (!formSaveQueue.current.isCurrent(task.version)) return;
        const message = caught instanceof Error ? caught.message : (locale === "ru" ? "Неизвестная ошибка" : "Unknown error");
        setSaveState("error");
        setMsg(
          message.includes("FORM_CONFLICT")
            ? (locale === "ru" ? "Форму изменил другой редактор. Обновите страницу, чтобы продолжить." : "Another editor changed this form. Refresh the page to continue.")
            : `${locale === "ru" ? "Не удалось сохранить" : "Could not save"}: ${message}`,
        );
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [data, id, remoteConflict]);

  useEffect(() => {
    if (!priv) return;
    const snapshot = JSON.stringify({
      keys: priv.keys,
      editors: priv.editors,
    });
    if (snapshot === savedPrivate.current && !privateSaveQueue.current.isBusy) return;

    const timer = window.setTimeout(async () => {
      const task = privateSaveQueue.current.enqueue(async () => {
        const result = await db.rpc("save_form_private", {
          p_form_id: id,
          p_keys: priv.keys,
          p_editors: priv.editors,
          p_expected_revision: privateRevision.current,
        });
        if (result.error) throw result.error;
        privateRevision.current = Number(result.data);
        return result.data;
      });

      try {
        const outcome = await task.promise;
        if (outcome.status === "skipped" || outcome.status === "superseded") return;
        savedPrivate.current = snapshot;
      } catch (caught) {
        if (!privateSaveQueue.current.isCurrent(task.version)) return;
        const message = caught instanceof Error ? caught.message : (locale === "ru" ? "Неизвестная ошибка" : "Unknown error");
        setMsg(
          message.includes("PRIVATE_CONFLICT")
            ? (locale === "ru" ? "Настройки теста изменены в другой сессии. Перезагрузите страницу." : "Quiz settings changed in another session. Reload the page.")
            : `${locale === "ru" ? "Не удалось сохранить настройки" : "Could not save settings"}: ${message}`,
        );
      }
    }, 550);

    return () => window.clearTimeout(timer);
  }, [priv, id]);

  useEffect(() => {
    db.from("form_analytics").select("views").eq("form_id", id).maybeSingle()
      .then(({ data: analytics }) => setViews(Number(analytics?.views ?? 0)));
  }, [id]);

  useEffect(() => {
    if (tab !== "Ответы" && tab !== "Настройки") return;

    db.from("responses")
      .select("*")
      .eq("form_id", id)
      .order("created_at", { ascending: true })
      .then(({ data: result, error }) => {
        if (error) {
          setMsg(`${locale === "ru" ? "Не удалось загрузить ответы" : "Could not load responses"}: ${error.message}`);
        } else {
          setRows((current) => {
            const incoming = result ?? [];
            const ids = new Set(
              incoming.map((row: ResponseRow) => row.id),
            );

            return [
              ...incoming,
              ...current.filter((row) => !ids.has(row.id)),
            ];
          });
        }
      });
  }, [tab, id]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifyState(Notification.permission);
    } else {
      setNotifyState("unsupported");
    }
  }, []);

  useEffect(() => {
    if (!msg || !data) return;
    const timer = window.setTimeout(() => setMsg(""), 4500);
    return () => window.clearTimeout(timer);
  }, [msg, data]);

  if (!data) {
    return (
      <main className="center-state">
        {msg ? (
          <p className="notice error" role="status">
            {msg}
          </p>
        ) : (
          <span className="spinner" />
        )}
      </main>
    );
  }

  const set = (patch: Partial<Data>) =>
    setData((current) => (current ? { ...current, ...patch } : current));
  const qs = data.questions;
  const edit = (index: number, patch: Partial<Q>) =>
    set({
      questions: sanitizeJumps(
        qs.map((question, current) =>
          current === index ? { ...question, ...patch } : question,
        ),
      ),
    });
  const style = (patch: Partial<Theme>) => {
    const changed = (Object.keys(patch) as (keyof Theme)[]).some(
      (key) => data.theme[key] !== patch[key],
    );

    if (changed) {
      set({ theme: { ...data.theme, ...patch } });
    }
  };
  const move = (index: number, direction: number) => {
    const next = index + direction;
    if (next < 0 || next >= qs.length) return;
    const updated = [...qs];
    [updated[index], updated[next]] = [updated[next], updated[index]];
    set({ questions: sanitizeJumps(updated) });
  };
  const duplicate = (index: number) => {
    const source = qs[index];
    const copy = {
      ...source,
      id: crypto.randomUUID(),
      jump: source.jump ? { ...source.jump } : undefined,
    };
    set({
      questions: [...qs.slice(0, index + 1), copy, ...qs.slice(index + 1)],
    });
    const key = priv?.keys[source.id];
    if (priv && key) setPriv({ ...priv, keys: { ...priv.keys, [copy.id]: { ...key } } });
  };
  const remove = (index: number) => {
    const removed = qs[index];
    set({
      questions: sanitizeJumps(
        qs.filter((_, current) => current !== index),
      ),
    });
    if (priv?.keys[removed.id]) {
      const keys = { ...priv.keys };
      delete keys[removed.id];
      setPriv({ ...priv, keys });
    }
  };
  const asked = qs.filter((question) => question.type !== "section");
  const table = buildResponseTable(rows, asked);

  async function openFile(path: string) {
    const result = await db.storage.from("files").createSignedUrl(path, 60, { download: true });
    if (result.error || !result.data?.signedUrl) {
      setMsg(`${locale === "ru" ? "Не удалось открыть файл" : "Could not open file"}: ${result.error?.message ?? (locale === "ru" ? "ссылка недоступна" : "link unavailable")}`);
      return;
    }
    window.open(result.data.signedUrl, "_blank", "noopener,noreferrer");
  }

  function updateAnswerKey(questionId: string, patch: { a?: string; p?: number }) {
    if (!priv) return;
    setPriv({
      ...priv,
      keys: {
        ...priv.keys,
        [questionId]: {
          p: 1,
          a: "",
          ...priv.keys[questionId],
          ...patch,
        },
      },
    });
  }

  function downloadCsv() {
    const blob = new Blob([toCsvContent(table)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "emberform-answers.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function togglePublish() {
    setPublishing(true);
    setMsg("");
    const result = await db
      .from("forms")
      .update({ published: !pub })
      .eq("id", id)
      .select("published")
      .single();
    setPublishing(false);
    if (result.error) {
      setMsg(`${locale === "ru" ? "Не удалось изменить публикацию" : "Could not update publishing status"}: ${result.error.message}`);
      return;
    }
    setPub(Boolean(result.data.published));
    setMsg(result.data.published ? (locale === "ru" ? "Форма опубликована" : "Form published") : (locale === "ru" ? "Приём ответов закрыт" : "Submissions closed"));
  }

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/f/${id}`);
      setMsg((locale === "ru" ? "Ссылка скопирована" : "Link copied"));
    } catch {
      setMsg(
      `${locale === "ru" ? "Скопируйте вручную" : "Copy manually"}: ${window.location.origin}/f/${id}`,
    );
    }
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setNotifyState("unsupported");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotifyState(permission);
    setMsg(
      permission === "granted"
        ? (locale === "ru" ? "Уведомления включены" : "Notifications enabled")
        : permission === "denied"
          ? (locale === "ru" ? "Отклонено в настройках браузера" : "Blocked in browser settings")
          : (locale === "ru" ? "Уведомления не разрешены" : "Notifications are not allowed"),
    );
  }

  async function deleteCurrentForm() {
    formSaveQueue.current.invalidate();
    privateSaveQueue.current.invalidate();
    setDeleting(true);
    const assetsRemoved = await removeFormAssets(id);
    const result = await db.from("forms").delete().eq("id", id);
    setDeleting(false);
    if (result.error) {
      setMsg(`${locale === "ru" ? "Не удалось удалить форму" : "Could not delete form"}: ${result.error.message}`);
      setConfirmDelete(false);
      return;
    }
    if (!assetsRemoved) console.warn("Some form assets could not be removed.");
    navigateWithLoading("/");
  }

  if (!canEdit && data) {
    return (
      <main className="ed">
        <header className="ed-bar">
          <a className="brand" href="/">emberform</a>
          <span className="save">{locale === "ru" ? "Только просмотр" : "Read-only access"}</span>
          <div className="ed-actions"><a className="btn ghost sm" href="/">{locale === "ru" ? "К формам" : "Back to forms"}</a></div>
        </header>
        <section className="settings-panel"><h1>{data.title || (locale === "ru" ? "Форма" : "Form")}</h1><p className="settings-help">{locale === "ru" ? "У вас есть доступ только для просмотра. Редактирование и настройки недоступны." : "You have view-only access. Editing and settings are disabled."}</p></section>
        <div className="ed-body"><aside className="preview preview-desktop"><FormView data={data} onSend={async () => ({})} onFile={async (file) => URL.createObjectURL(file)} preview /></aside></div>
      </main>
    );
  }

  return (
    <main className="ed">
      <EditorToolbar
        formId={id}
        tab={tab}
        saveState={saveState}
        published={pub}
        publishing={publishing}
        canDelete={canDelete}
        onTabChange={setTab}
        onCopyPublicLink={copyPublicLink}
        onTogglePublish={togglePublish}
        onRequestDelete={() => setConfirmDelete(true)}
      />

      {tab === "Ответы" ? (
        <AnswersPanel
          rows={rows}
          questions={asked}
          table={table}
          views={views}
          notifyState={notifyState}
          onDownloadCsv={downloadCsv}
          onEnableNotifications={enableNotifications}
          onOpenFile={openFile}
        />
      ) : tab === "Настройки" ? (
        <SettingsPanel
          formId={id}
          ownerId={ownerId}
          userId={userId}
          responseCount={rows.length}
          onMessage={setMsg}
          onRestoreSnapshot={(snapshot) => {
            if (!snapshot || !Array.isArray(snapshot.questions) || !snapshot.theme) {
              setMsg(locale === "ru" ? "Эта версия повреждена" : "This version is invalid");
              return;
            }
            setData(normalizeData(snapshot));
            setRemoteConflict(false);
            setMsg(locale === "ru" ? "Версия восстановлена и будет сохранена" : "Version restored and will be saved");
          }}
        />
      ) : (
        <div className="ed-body">
          <section className="ed-col">
            {tab === "Вопросы" ? (
              <QuestionsEditor
                data={data}
                privateData={priv}
                formId={id}
                onChangeData={set}
                onEditQuestion={edit}
                onMoveQuestion={move}
                onDuplicateQuestion={duplicate}
                onRemoveQuestion={remove}
                onUpdateAnswerKey={updateAnswerKey}
                onMessage={setMsg}
              />
            ) : (
              <DesignSettings
                theme={data.theme}
                onChangeTheme={style}
              />
            )}
          </section>

          <aside className={`preview preview-${previewMode}`}>
            <div className="preview-device-switch" role="group" aria-label={locale === "ru" ? "Размер предпросмотра" : "Preview size"}>
              <button type="button" className={previewMode === "desktop" ? "on" : ""} onClick={() => setPreviewMode("desktop")}>{locale === "ru" ? "ПК" : "Desktop"}</button>
              <button type="button" className={previewMode === "mobile" ? "on" : ""} onClick={() => setPreviewMode("mobile")}>{locale === "ru" ? "Телефон" : "Mobile"}</button>
            </div>
            <FormView
              key={String(data.theme.step) + qs.length}
              data={data}
              onSend={async () => ({})}
              onFile={async (file) => URL.createObjectURL(file)}
              preview
            />
          </aside>
        </div>
      )}

      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}

      {confirmDelete && (
        <div
          className="modal-back"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setConfirmDelete(false);
            }
          }}
        >
          <section
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="editor-delete-title"
          >
            <h2 id="editor-delete-title">{t("deleteForm")}</h2>
            <p>{locale === "ru" ? "Форма и все ответы будут удалены безвозвратно." : "The form and all responses will be permanently deleted."}</p>
            <div className="modal-actions">
              <button
                className="btn ghost"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
              >
                {t("cancel")}
              </button>
              <button
                className="btn danger"
                onClick={deleteCurrentForm}
                disabled={deleting}
              >
                {deleting ? t("deleting") : t("delete")}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
