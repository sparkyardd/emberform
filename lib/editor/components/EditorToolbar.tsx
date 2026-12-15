"use client";

import Icon from "../../ui/Icon";
import type { EditorTab, SaveState } from "../types";
import { useI18n } from "../../preferences";
import AppControls from "../../ui/AppControls";

type EditorToolbarProps = {
  formId: string;
  tab: EditorTab;
  saveState: SaveState;
  published: boolean;
  publishing: boolean;
  canDelete: boolean;
  onTabChange: (tab: EditorTab) => void;
  onCopyPublicLink: () => void;
  onTogglePublish: () => void;
  onRequestDelete: () => void;
};

export default function EditorToolbar({
  formId,
  tab,
  saveState,
  published,
  publishing,
  canDelete,
  onTabChange,
  onCopyPublicLink,
  onTogglePublish,
  onRequestDelete,
}: EditorToolbarProps) {
  const { t } = useI18n();
  const statusText =
    saveState === "saving"
      ? t("saving")
      : saveState === "saved"
        ? t("saved")
        : saveState === "error"
          ? t("saveError")
          : t("loading");

  return (
    <header className="ed-bar">
      <div className="ed-lead">
        <a className="brand" href="/" aria-label="Emberform">
          emberform
        </a>
      </div>
      <nav className="seg" aria-label={t("sections")}>
        {(["Вопросы", "Дизайн", "Ответы", "Настройки"] as const).map((name) => (
          <button
            key={name}
            className={tab === name ? "on" : ""}
            onClick={() => onTabChange(name)}
            aria-current={tab === name ? "page" : undefined}
          >
            {name === "Вопросы" ? t("questions") : name === "Дизайн" ? t("design") : name === "Ответы" ? t("answers") : t("settings")}
          </button>
        ))}
      </nav>
      <div className="ed-actions">
        <AppControls compact />
        <span className={`save ${saveState}`} role="status">
          <em>{statusText}</em>
        </span>
        {published && (
          <>
            <a
              className="btn ghost sm"
              href={`/f/${formId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="external" size={16} />
              {t("openForm")}
            </a>
            <button className="btn ghost sm" onClick={onCopyPublicLink}>
              <Icon name="copy" size={16} />
              {t("link")}
            </button>
          </>
        )}
        <button
          className={`btn sm ${published ? "live" : "primary"}`}
          onClick={onTogglePublish}
          disabled={publishing || saveState === "saving"}
        >
          {publishing ? "…" : published ? t("closeIntake") : t("publish")}
        </button>
        {canDelete && (
          <button
            className="btn ghost bad sm"
            onClick={onRequestDelete}
          >
            {t("delete")}
          </button>
        )}
      </div>
    </header>
  );
}
