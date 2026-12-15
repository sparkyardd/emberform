"use client";

import { useState } from "react";
import Icon from "../../ui/Icon";
import TagInput from "./TagInput";
import { useI18n } from "../../preferences";

type QuizSettingsProps = {
  type: string;
  options: string[];
  answer: string;
  points: number;
  onAnswer: (value: string) => void;
  onPoints: (value: number) => void;
};

export default function QuizSettings({
  type,
  options,
  answer,
  points,
  onAnswer,
  onPoints,
}: QuizSettingsProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(Boolean(answer));

  if (!open && !answer) {
    return (
      <button
        type="button"
        className="add-on"
        onClick={() => setOpen(true)}
      >
        <Icon name="plus" size={14} />
        {t("correctAnswer")}
      </button>
    );
  }

  const picked = answer
    .split(";")
    .map((value) => value.trim())
    .filter(Boolean);
  const choices = options.filter(Boolean);

  const toggle = (option: string) => {
    const next =
      type === "many"
        ? picked.includes(option)
          ? picked.filter((value) => value !== option)
          : [...picked, option]
        : picked[0] === option
          ? []
          : [option];

    onAnswer(next.join(";"));
  };

  return (
    <div className="quiz">
      <div className="fld">
        <span>{t("correctAnswer")}</span>
        {type === "short" ? (
          <TagInput
            values={picked}
            onChange={(values) => onAnswer(values.join(";"))}
            placeholder={t("answerAndEnter")}
          />
        ) : (
          <div className="tags pick">
            {choices.length ? (
              choices.map((option) => (
                <button
                  type="button"
                  key={option}
                  className={`tag ${picked.includes(option) ? "on" : ""}`}
                  onClick={() => toggle(option)}
                >
                  {option}
                </button>
              ))
            ) : (
              <span className="muted">{t("addOptionsFirst")}</span>
            )}
          </div>
        )}
      </div>
      <label className="fld pts">
        <span>{t("points")}</span>
        <input
          aria-label={t("points")}
          type="number"
          min={1}
          max={1000}
          step={1}
          value={points}
          onChange={(event) =>
            onPoints(Math.min(1000, Math.max(1, Math.floor(Number(event.target.value) || 1))))
          }
        />
      </label>
    </div>
  );
}
