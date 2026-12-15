"use client";

import { useMemo, useState } from "react";
import Icon from "../ui/Icon";
import { Brand } from "../ui/Brand";
import AppControls from "../ui/AppControls";
import { useI18n } from "../preferences";
import type { FolderRecord, FormRecord, WorkspaceMeta } from "./types";

type Scope = "active" | "archived" | "trash" | "all" | "favorites";

type DashboardScreenProps = {
  userId: string;
  userEmail: string;
  forms: FormRecord[];
  folders: FolderRecord[];
  responseCounts: Record<string, number>;
  loadingForms: boolean;
  busy: boolean;
  error: string;
  message: string;
  deleteTarget: FormRecord | null;
  deleting: boolean;
  onSignOut: () => void;
  onCreateBlank: () => void;
  onCreateGame: () => void;
  onCreateTemplate: (template: string) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folder: FolderRecord) => Promise<boolean>;
  onUpdateWorkspace: (formId: string, patch: Partial<WorkspaceMeta>) => void;
  onMoveToTrash: (form: FormRecord) => void;
  onRestore: (form: FormRecord) => void;
  onPermanentDelete: (form: FormRecord) => void;
  onDuplicate: (form: FormRecord) => void;
  onDeleteConfirm: () => void;
  onDismissDelete: () => void;
};

export default function DashboardScreen(props: DashboardScreenProps) {
  const {
    userId, userEmail, forms, folders, responseCounts, loadingForms, busy,
    error, message, deleteTarget, deleting, onSignOut, onCreateBlank,
    onCreateGame, onCreateTemplate, onCreateFolder, onDeleteFolder, onUpdateWorkspace,
    onMoveToTrash, onRestore, onPermanentDelete, onDuplicate,
    onDeleteConfirm, onDismissDelete,
  } = props;
  const { t, locale } = useI18n();
  const ru = locale === "ru";
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("active");
  const [folder, setFolder] = useState("all");
  const [sort, setSort] = useState("newest");
  const [templateOpen, setTemplateOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<FolderRecord | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    const list = forms.filter((form) => {
      const meta = form.workspace;
      if (scope === "active" && (meta?.is_archived || meta?.deleted_at)) return false;
      if (scope === "archived" && (!meta?.is_archived || meta?.deleted_at)) return false;
      if (scope === "trash" && !meta?.deleted_at) return false;
      if (scope === "favorites" && (!meta?.is_favorite || meta?.deleted_at)) return false;
      if (scope === "all" && meta?.deleted_at) return false;
      if (folder !== "all" && (meta?.folder_id ?? "none") !== folder) return false;
      if (normalized && !`${form.data?.title ?? ""} ${form.data?.about ?? ""} ${(meta?.tags ?? []).join(" ")}`.toLocaleLowerCase().includes(normalized)) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sort === "title") return (a.data?.title ?? "").localeCompare(b.data?.title ?? "", ru ? "ru" : "en");
      if (sort === "responses") return (responseCounts[b.id] ?? 0) - (responseCounts[a.id] ?? 0);
      return (b.created_at ?? "").localeCompare(a.created_at ?? "");
    });
  }, [forms, query, scope, folder, sort, responseCounts, ru]);

  const templates = [
    { id: "feedback", title: ru ? "Обратная связь" : "Feedback", detail: ru ? "NPS, оценка и комментарий" : "NPS, rating and comment" },
    { id: "event", title: ru ? "Регистрация на событие" : "Event registration", detail: ru ? "Контакты и дата участия" : "Contacts and event date" },
    { id: "survey", title: ru ? "Опрос" : "Survey", detail: ru ? "Вопросы и варианты ответов" : "Questions and choices" },
    { id: "quiz", title: ru ? "Квиз" : "Quiz", detail: ru ? "Тест с подсчётом баллов" : "Scored quiz" },
  ];

  return (
    <main className="shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-right">
          <a className="btn ghost sm" href={`/u/${userId}`} target="_blank" rel="noreferrer">{ru ? "Публичный профиль" : "Public profile"}</a>
          <AppControls />
          <span className="user-email">{userEmail}</span>
          <button className="btn ghost sm" onClick={onSignOut} disabled={busy}>{t("signOut")}</button>
        </div>
      </header>

      <section className="dash-head">
        <h1>{t("forms")}<span className="count">{forms.filter((form) => !form.workspace?.deleted_at).length}</span></h1>
        <p>{ru ? "Создавайте формы, собирайте ответы и управляйте публикациями." : "Create forms, collect responses and manage your publications."}</p>
      </section>

      <section className="create-row create-row-wide">
        <button className="tile" onClick={onCreateBlank} disabled={busy}>{t("blankForm")}<span className="ic"><Icon name="plus" size={22} /></span></button>
        <button className="tile" onClick={onCreateGame} disabled={busy}>{t("gameTemplate")}<span className="ic"><Icon name="plus" size={22} /></span></button>
        <button className="tile" onClick={() => setTemplateOpen((value) => !value)} disabled={busy}>{ru ? "Галерея шаблонов" : "Template gallery"}<span className="ic"><Icon name="grid" size={22} /></span></button>
      </section>

      {templateOpen && <section className="template-gallery">{templates.map((item) => <button key={item.id} className="template-tile" onClick={() => { onCreateTemplate(item.id); setTemplateOpen(false); }}><strong>{item.title}</strong><span>{item.detail}</span></button>)}</section>}

      {error && <p className="notice error" role="alert" style={{ marginBottom: 24 }}>{error}</p>}

      <section className="workspace-toolbar">
        <div className="workspace-filters">
          {([
            ["active", ru ? "Активные" : "Active"],
            ["favorites", ru ? "Избранное" : "Favorites"],
            ["archived", ru ? "Архив" : "Archive"],
            ["trash", ru ? "Корзина" : "Trash"],
            ["all", ru ? "Все формы" : "All forms"],
          ] as [Scope, string][]).map(([value, label]) => <button key={value} className={`filter-chip${scope === value ? " on" : ""}`} onClick={() => setScope(value)}>{label}</button>)}
        </div>
        <div className="workspace-search-row">
          <label className="workspace-search"><Icon name="text" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ru ? "Поиск по названию и тегам" : "Search titles and tags"} /></label>
          <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label={ru ? "Сортировка" : "Sort"}>
            <option value="newest">{ru ? "Сначала новые" : "Newest"}</option><option value="title">{ru ? "По названию" : "By title"}</option><option value="responses">{ru ? "По ответам" : "By responses"}</option>
          </select>
          <button className="btn ghost sm" onClick={() => { const name = window.prompt(ru ? "Название папки" : "Folder name"); if (name?.trim()) onCreateFolder(name.trim()); }}><Icon name="plus" size={16} />{ru ? "Папка" : "Folder"}</button>
        </div>
      </section>

      <nav className="folder-strip" aria-label={ru ? "Папки" : "Folders"}>
        <button className={folder === "all" ? "on" : ""} onClick={() => setFolder("all")}>{ru ? "Все папки" : "All folders"}</button>
        {folders.map((item) => <span className={`folder-chip${folder === item.id ? " on" : ""}`} key={item.id}>
          <button className="folder-main" onClick={() => setFolder(item.id)}>{item.name}</button>
          <button
            className="folder-remove"
            type="button"
            title={ru ? `Удалить папку «${item.name}»` : `Delete folder “${item.name}”`}
            aria-label={ru ? `Удалить папку «${item.name}»` : `Delete folder “${item.name}”`}
            onClick={() => setFolderToDelete(item)}
          ><Icon name="close" size={13} /></button>
        </span>)}
        <button className={folder === "none" ? "on" : ""} onClick={() => setFolder("none")}>{ru ? "Без папки" : "Unfiled"}</button>
      </nav>

      <section>
        {loadingForms ? <div className="empty"><span className="spinner" /></div> : filtered.length ? (
          <div className="grid-forms">
            {filtered.map((form) => {
              const meta = form.workspace;
              const trashed = Boolean(meta?.deleted_at);
              return <article className={`fcard${trashed ? " trashed" : ""}`} key={form.id}>
                <a className="fc-link" href={trashed ? undefined : `/e/${form.id}`} onClick={(event) => { if (trashed) event.preventDefault(); }}>
                  <span className="fc-top"><span>{form.published ? t("open") : t("draft")}</span>{meta?.is_archived && <i>{ru ? "Архив" : "Archived"}</i>}{trashed && <i>{ru ? "Корзина" : "Trash"}</i>}</span>
                  <h3>{form.data?.title || t("untitled")}</h3>
                  {form.data?.about && <p>{form.data.about}</p>}
                </a>
                <div className="fc-foot">
                  <span>{ru ? "Ответы" : "Responses"}: {responseCounts[form.id] ?? 0}</span>
                  <span>{form.created_at ? new Date(form.created_at).toLocaleDateString(ru ? "ru-RU" : "en-US") : ""}</span>
                  {!trashed ? <div className="card-actions">
                    <button className={`mini-action${meta?.is_favorite ? " on" : ""}`} title={ru ? "Избранное" : "Favorite"} onClick={() => onUpdateWorkspace(form.id, { is_favorite: !meta?.is_favorite })}><Icon name="star" size={15} /></button>
                    <select className="card-folder-select" aria-label={ru ? "Папка формы" : "Form folder"} value={meta?.folder_id ?? "none"} onChange={(event) => onUpdateWorkspace(form.id, { folder_id: event.target.value === "none" ? null : event.target.value })}><option value="none">{ru ? "Без папки" : "No folder"}</option>{folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                    <button className="mini-action" title={ru ? "Дублировать" : "Duplicate"} onClick={() => onDuplicate(form)}><Icon name="copy" size={15} /></button>
                    <button className="mini-action" title={meta?.is_archived ? (ru ? "Из архива" : "Unarchive") : (ru ? "В архив" : "Archive")} onClick={() => onUpdateWorkspace(form.id, { is_archived: !meta?.is_archived })}><Icon name="download" size={15} /></button>
                    <button className="mini-action bad" title={ru ? "В корзину" : "Move to trash"} onClick={() => onMoveToTrash(form)}><Icon name="trash" size={15} /></button>
                  </div> : <div className="card-actions"><button className="btn ghost sm" onClick={() => onRestore(form)}>{ru ? "Восстановить" : "Restore"}</button><button className="btn ghost bad sm" onClick={() => onPermanentDelete(form)}>{ru ? "Удалить навсегда" : "Delete forever"}</button></div>}
                </div>
              </article>;
            })}
          </div>
        ) : <div className="empty"><h3>{scope === "trash" ? (ru ? "Корзина пуста" : "Trash is empty") : (ru ? "Формы не найдены" : "No forms found")}</h3><p>{ru ? "Измените фильтр или создайте новую форму." : "Change the filter or create a new form."}</p></div>}
      </section>

      {message && <div className="toast" role="status">{message}</div>}

      {deleteTarget && <div className="modal-back" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) onDismissDelete(); }}>
        <section className="modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title">
          <h2 id="delete-title">{t("deleteForm")}</h2><p>«{deleteTarget.data?.title || t("untitled")}» {t("deleteWarning")}</p>
          <div className="modal-actions"><button className="btn ghost" onClick={onDismissDelete} disabled={deleting}>{t("cancel")}</button><button className="btn danger" onClick={onDeleteConfirm} disabled={deleting}>{deleting ? t("deleting") : t("delete")}</button></div>
        </section>
      </div>}

      {folderToDelete && <div className="modal-back" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingFolder) setFolderToDelete(null); }}>
        <section className="modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-folder-title">
          <h2 id="delete-folder-title">{ru ? "Удалить папку?" : "Delete folder?"}</h2>
          <p>{ru
            ? `Папка «${folderToDelete.name}» будет удалена. Формы останутся и переместятся в «Без папки».`
            : `The folder “${folderToDelete.name}” will be deleted. Its forms will remain and move to “Unfiled”.`}</p>
          <div className="modal-actions">
            <button className="btn ghost" onClick={() => setFolderToDelete(null)} disabled={deletingFolder}>{t("cancel")}</button>
            <button className="btn danger" onClick={async () => {
              if (!folderToDelete || deletingFolder) return;
              setDeletingFolder(true);
              const deleted = await onDeleteFolder(folderToDelete);
              setDeletingFolder(false);
              if (deleted) {
                if (folder === folderToDelete.id) setFolder("all");
                setFolderToDelete(null);
              }
            }} disabled={deletingFolder}>{deletingFolder ? (ru ? "Удаление…" : "Deleting…") : (ru ? "Удалить папку" : "Delete folder")}</button>
          </div>
        </section>
      </div>}
    </main>
  );
}
