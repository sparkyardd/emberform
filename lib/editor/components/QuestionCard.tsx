"use client";

import Icon from "../../ui/Icon";
import Select from "../../ui/Select";
import type { Q } from "../../form/types";
import { getTypeOptions } from "../constants";
import { useI18n } from "../../preferences";
import { getJumpTargets } from "../form-data";
import type { PrivateData } from "../types";
import MediaField from "./MediaField";
import QuizSettings from "./QuizSettings";
import TagInput from "./TagInput";

type QuestionCardProps = {
  question: Q;
  index: number;
  questions: Q[];
  privateData: PrivateData | null;
  formId: string;
  onEdit: (patch: Partial<Q>) => void;
  onMove: (direction: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onMessage: (message: string) => void;
  onUpdateAnswerKey: (
    questionId: string,
    patch: { a?: string; p?: number },
  ) => void;
};

export default function QuestionCard({
  question,
  index,
  questions,
  privateData,
  formId,
  onEdit,
  onMove,
  onDuplicate,
  onRemove,
  onMessage,
  onUpdateAnswerKey,
}: QuestionCardProps) {
  const { t, locale } = useI18n();
  const typeOptions = getTypeOptions(locale);
  const changeType = (value: string) => {
    const nextType = value as Q["type"];

    onEdit({
      type: nextType,
      options: question.options.length ? question.options : [t("option1")],
      cols:
        nextType.startsWith("grid") && !question.cols?.length
          ? [locale === "ru" ? "Столбец 1" : "Column 1", locale === "ru" ? "Столбец 2" : "Column 2"]
          : question.cols,
      jump:
        nextType === "one" || nextType === "select"
          ? question.jump
          : undefined,
    });
  };

  const answerKey = privateData?.keys[question.id];

  return (
    <article
      className={`panel q ${question.type === "section" ? "section" : ""}`}
    >
      <div className="q-head">
        <span className="q-num">{String(index + 1).padStart(2, "0")}</span>
        <Select
          label={t("fieldType")}
          value={question.type}
          options={typeOptions}
          onChange={changeType}
        />
      </div>

      <input
        className="q-title"
        aria-label={t("questionText")}
        value={question.title}
        onChange={(event) => onEdit({ title: event.target.value })}
        placeholder={t("question")}
      />

      {["one", "many", "select"].includes(question.type) && (
        <div className="fld">
          <span>{t("options")}</span>
          <TagInput
            values={question.options}
            onChange={(options) => onEdit({ options })}
            placeholder={locale === "ru" ? "Вариант и Enter" : "Option and Enter"}
          />
        </div>
      )}

      {question.type.startsWith("grid") && (
        <div className="fld">
          <span>{t("rows")}</span>
          <TagInput
            values={question.options}
            onChange={(options) => onEdit({ options })}
            placeholder={locale === "ru" ? "Строка и Enter" : "Row and Enter"}
          />
        </div>
      )}

      {question.type.startsWith("grid") && (
        <div className="fld">
          <span>{t("columns")}</span>
          <TagInput
            values={question.cols ?? []}
            onChange={(cols) => onEdit({ cols })}
            placeholder={locale === "ru" ? "Столбец и Enter" : "Column and Enter"}
          />
        </div>
      )}

      {(question.type === "one" || question.type === "select") &&
        question.options
          .filter(Boolean)
          .map((option) => (
            <div className="jump" key={option}>
              <span>
                «{option}»
                <Icon name="right" size={14} />
              </span>
              <Select
                label={`${locale === "ru" ? "Переход для" : "Continue from"} “${option}”`}
                value={question.jump?.[option] ?? ""}
                options={[
                  { value: "", label: t("nextInOrder") },
                  ...getJumpTargets(questions, index)
                    .map((item) => ({
                      value: item.id,
                      label: `${t("section")} “${item.title}”`,
                    })),
                  { value: "end", label: t("finishForm") },
                ]}
                onChange={(value) => {
                  const jump = { ...question.jump };

                  if (value) jump[option] = value;
                  else delete jump[option];

                  onEdit({ jump });
                }}
              />
            </div>
          ))}

      {question.type !== "section" && (
        <MediaField
          value={question.media ?? ""}
          onChange={(url) => onEdit({ media: url })}
          formId={formId}
          onMessage={onMessage}
        />
      )}

      {privateData &&
        ["short", "one", "many", "select"].includes(question.type) && (
          <QuizSettings
            type={question.type}
            options={question.options}
            answer={answerKey?.a ?? ""}
            points={answerKey?.p ?? 1}
            onAnswer={(answer) =>
              onUpdateAnswerKey(question.id, { a: answer })
            }
            onPoints={(points) =>
              onUpdateAnswerKey(question.id, { p: points })
            }
          />
        )}

      <div className="q-foot">
        {question.type !== "section" ? (
          <label className="tgl">
            <input
              type="checkbox"
              checked={question.required}
              onChange={(event) =>
                onEdit({ required: event.target.checked })
              }
            />
            {t("required")}
          </label>
        ) : (
          <span />
        )}

        <div className="row">
          <button
            className="ico"
            aria-label={t("moveUp")}
            title={t("moveUp")}
            onClick={() => onMove(-1)}
            disabled={index === 0}
          >
            <Icon name="up" />
          </button>
          <button
            className="ico"
            aria-label={t("moveDown")}
            title={t("moveDown")}
            onClick={() => onMove(1)}
            disabled={index === questions.length - 1}
          >
            <Icon name="down" />
          </button>
          <button
            className="ico"
            aria-label={t("duplicate")}
            title={t("duplicate")}
            onClick={onDuplicate}
          >
            <Icon name="copy" />
          </button>
          <button
            className="ico bad"
            aria-label={t("delete")}
            title={t("delete")}
            onClick={onRemove}
          >
            <Icon name="trash" />
          </button>
        </div>
      </div>
    </article>
  );
}
