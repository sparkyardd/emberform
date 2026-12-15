"use client";

import Icon from "../../ui/Icon";
import { q } from "../../form/defaults";
import type { Data, Q } from "../../form/types";
import type { PrivateData } from "../types";
import QuestionCard from "./QuestionCard";
import ImagePicker from "./ImagePicker";
import { useI18n } from "../../preferences";

type QuestionsEditorProps = {
  data: Data;
  privateData: PrivateData | null;
  formId: string;
  onChangeData: (patch: Partial<Data>) => void;
  onEditQuestion: (index: number, patch: Partial<Q>) => void;
  onMoveQuestion: (index: number, direction: number) => void;
  onDuplicateQuestion: (index: number) => void;
  onRemoveQuestion: (index: number) => void;
  onUpdateAnswerKey: (
    questionId: string,
    patch: { a?: string; p?: number },
  ) => void;
  onMessage: (message: string) => void;
};

export default function QuestionsEditor({
  data,
  privateData,
  formId,
  onChangeData,
  onEditQuestion,
  onMoveQuestion,
  onDuplicateQuestion,
  onRemoveQuestion,
  onUpdateAnswerKey,
  onMessage,
}: QuestionsEditorProps) {
  const { t, locale } = useI18n();
  const questions = data.questions;

  return (
    <>
      <div className="panel meta">
        <input
          className="t-title"
          aria-label={t("formTitle")}
          value={data.title}
          onChange={(event) => onChangeData({ title: event.target.value })}
          placeholder={t("title")}
        />
        <label className="fld">
          <span>{t("description")}</span>
          <textarea
            value={data.about}
            onChange={(event) => onChangeData({ about: event.target.value })}
            rows={2}
          />
        </label>
        <label className="fld">
          <span>{t("afterSubmit")}</span>
          <input
            aria-label={t("afterSubmit")}
            value={data.thanks}
            onChange={(event) => onChangeData({ thanks: event.target.value })}
          />
        </label>
      </div>

      {questions.map((question, index) => (
        <QuestionCard
          key={question.id}
          question={question}
          index={index}
          questions={questions}
          privateData={privateData}
          formId={formId}
          onEdit={(patch) => onEditQuestion(index, patch)}
          onMove={(direction) => onMoveQuestion(index, direction)}
          onDuplicate={() => onDuplicateQuestion(index)}
          onRemove={() => onRemoveQuestion(index)}
          onMessage={onMessage}
          onUpdateAnswerKey={onUpdateAnswerKey}
        />
      ))}

      <div className="add-row">
        <button
          className="btn primary"
          onClick={() =>
            onChangeData({
              questions: [...questions, q(undefined, "short", undefined, false, locale)],
            })
          }
        >
          <Icon name="plus" />
          {t("question")}
        </button>
        <button
          className="btn"
          onClick={() =>
            onChangeData({
              questions: [...questions, q(t("newSection"), "section", [], false, locale)],
            })
          }
        >
          <Icon name="plus" />
          {t("section")}
        </button>
      </div>

      <div className="panel">
        <span className="cap">{t("extra")}</span>
        <label className="tgl">
          <input
            type="checkbox"
            checked={!!data.showScore}
            onChange={(event) =>
              onChangeData({ showScore: event.target.checked })
            }
          />
          {t("showScore")}
        </label>
        <div className="fld">
          <span>{t("cover")}</span>
          <input
            aria-label={t("cover")}
            placeholder={t("imageUrl")}
            value={data.cover ?? ""}
            onChange={(event) => onChangeData({ cover: event.target.value })}
          />
          <ImagePicker
            value={data.cover ?? ""}
            onChange={(url) => onChangeData({ cover: url })}
            formId={formId}
            onMessage={onMessage}
          />
        </div>
      </div>
    </>
  );
}

