"use client";

import { useState } from "react";
import Icon from "../../ui/Icon";
import ImagePicker from "./ImagePicker";
import { useI18n } from "../../preferences";

type MediaFieldProps = {
  value: string;
  onChange: (url: string) => void;
  formId: string;
  onMessage: (message: string) => void;
};

export default function MediaField({
  value,
  onChange,
  formId,
  onMessage,
}: MediaFieldProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(Boolean(value));

  if (!open && !value) {
    return (
      <button
        type="button"
        className="add-on"
        onClick={() => setOpen(true)}
      >
        <Icon name="plus" size={14} />
        {t("media")}
      </button>
    );
  }

  return (
    <div className="fld">
      <span>{t("media")}</span>
      <input
        aria-label={t("media")}
        placeholder={t("mediaUrl")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <ImagePicker
        value={value}
        onChange={onChange}
        formId={formId}
        onMessage={onMessage}
      />
    </div>
  );
}
