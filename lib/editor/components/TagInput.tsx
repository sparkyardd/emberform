"use client";

import { useState } from "react";
import Icon from "../../ui/Icon";
import { useI18n } from "../../preferences";

type TagInputProps = {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
};

export default function TagInput({
  values,
  onChange,
  placeholder,
}: TagInputProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const list = values.filter(Boolean);

  const add = () => {
    const value = draft.trim();
    setDraft("");

    if (value && !list.includes(value)) {
      onChange([...list, value]);
    }
  };

  return (
    <div
      className="tags"
      onClick={(event) =>
        (event.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()
      }
    >
      {list.map((value, index) => (
        <span className="tag" key={value + index}>
          {value}
          <button
            type="button"
            aria-label={`${t("remove")} ${value}`}
            onClick={() =>
              onChange(list.filter((_, current) => current !== index))
            }
          >
            <Icon name="close" size={12} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={list.length ? "" : placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          } else if (event.key === "Backspace" && !draft && list.length) {
            onChange(list.slice(0, -1));
          }
        }}
      />
    </div>
  );
}
