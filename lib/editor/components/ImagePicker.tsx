"use client";

import { useId, useState } from "react";
import Icon from "../../ui/Icon";
import { upload } from "../../db";
import { useI18n } from "../../preferences";

type ImagePickerProps = {
  value: string;
  onChange: (url: string) => void;
  formId: string;
  onMessage: (message: string) => void;
};

export default function ImagePicker({
  value,
  onChange,
  formId,
  onMessage,
}: ImagePickerProps) {
  const { t } = useI18n();
  const inputId = useId();
  const [uploading, setUploading] = useState(false);

  async function choose(file?: File) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      onMessage(t("imageOnly"));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      onMessage(t("imageTooLarge"));
      return;
    }

    setUploading(true);
    const url = await upload("media", formId, file);
    setUploading(false);

    if (url) {
      onChange(url);
      onMessage(t("imageUploaded"));
    } else {
      onMessage(t("imageUploadFailed"));
    }
  }

  return (
    <div className="upload-control">
      <input
        id={inputId}
        type="file"
        accept="image/*"
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = "";
        }}
        disabled={uploading}
      />
      <label htmlFor={inputId} className="upload-trigger">
        {uploading ? (
          <>
            <span className="spinner" />
            {t("upload")}
          </>
        ) : (
          <>
            <Icon name="image" size={16} />
            {t("image")}
          </>
        )}
      </label>
      <span className="upload-hint">{t("imageLimit")}</span>
      {value && (
        <div className="upload-preview">
          {/^(https?:\/\/)/i.test(value) &&
            !/(youtu\.be\/|youtube\.com\/)/i.test(value) && (
              <img src={value} alt="" />
            )}
          <span className="upload-name">
            {/(youtu\.be\/|youtube\.com\/)/i.test(value)
              ? t("video")
              : value.split("/").pop()}
          </span>
          <button
            type="button"
            className="upload-remove"
            onClick={() => onChange("")}
          >
            {t("remove")}
          </button>
        </div>
      )}
    </div>
  );
}
