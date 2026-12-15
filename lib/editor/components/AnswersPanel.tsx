"use client";

import Icon from "../../ui/Icon";
import type { Q } from "../../form/types";
import type { ResponseRow } from "../types";
import { countAnswers } from "../answer-data";
import { useI18n } from "../../preferences";

type AnswersPanelProps = {
  rows: ResponseRow[];
  questions: Q[];
  table: string[][];
  views: number;
  notifyState: NotificationPermission | "unsupported";
  onDownloadCsv: () => void;
  onEnableNotifications: () => void;
  onOpenFile: (path: string) => void;
};

export default function AnswersPanel({
  rows,
  questions,
  table,
  views,
  notifyState,
  onDownloadCsv,
  onEnableNotifications,
  onOpenFile,
}: AnswersPanelProps) {
  const { t, locale } = useI18n();
  const scored = rows.filter((row) => row.score !== null && Number.isFinite(row.score));
  const averageScore = scored.length ? scored.reduce((sum, row) => sum + Number(row.score), 0) / scored.length : null;
  const timed = rows.filter((row) => Number.isFinite(row.completion_seconds) && Number(row.completion_seconds) >= 0);
  const averageDuration = timed.length ? Math.round(timed.reduce((sum, row) => sum + Number(row.completion_seconds), 0) / timed.length) : null;
  const durationLabel = averageDuration === null ? "—" : averageDuration >= 3600
    ? `${Math.floor(averageDuration / 3600)} ч ${Math.floor((averageDuration % 3600) / 60)} мин`
    : averageDuration >= 60 ? `${Math.floor(averageDuration / 60)} мин ${averageDuration % 60} сек` : `${averageDuration} сек`;
  const conversion = views > 0 ? Math.min(100, (rows.length / views) * 100) : null;
  const recent = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = date.toLocaleDateString("en-CA");
    return { key, label: date.toLocaleDateString(locale === "ru" ? "ru-RU" : "en-US", { day: "numeric", month: "short" }), count: rows.filter((row) => new Date(row.created_at).toLocaleDateString("en-CA") === key).length };
  });
  const maxDaily = Math.max(1, ...recent.map((item) => item.count));
  return (
    <section className="answers">
      <div className="ans-head">
        <h1>
          {t("answers")}<span className="count">{rows.length}</span>
        </h1>
        <div className="row">
          <button
            className="btn sm"
            onClick={onDownloadCsv}
            disabled={!rows.length}
          >
            CSV
          </button>
          <button
            className="btn sm"
            onClick={onEnableNotifications}
            disabled={notifyState === "unsupported"}
          >
            {notifyState === "granted"
              ? t("notificationsOn")
              : notifyState === "denied"
                ? t("allowInBrowser")
                : t("notifications")}
          </button>
        </div>
      </div>

      <div className="analytics-overview">
        <div className="analytics-kpi"><span>{locale === "ru" ? "Просмотры" : "Views"}</span><strong>{views.toLocaleString()}</strong></div>
        <div className="analytics-kpi"><span>{locale === "ru" ? "Ответы" : "Responses"}</span><strong>{rows.length.toLocaleString()}</strong></div>
        <div className="analytics-kpi"><span>{locale === "ru" ? "Конверсия" : "Conversion"}</span><strong>{conversion === null ? "—" : `${conversion.toFixed(1)}%`}</strong></div>
        <div className="analytics-kpi"><span>{locale === "ru" ? "Средний балл" : "Average score"}</span><strong>{averageScore === null ? "—" : averageScore.toFixed(1)}</strong></div>
        <div className="analytics-kpi"><span>{locale === "ru" ? "Среднее время" : "Avg. completion"}</span><strong>{durationLabel}</strong></div>
      </div>
      {rows.length > 0 && <div className="analytics-chart"><div className="settings-block-head"><h2>{locale === "ru" ? "Ответы за 7 дней" : "Responses over 7 days"}</h2></div><div className="analytics-bars">{recent.map((item) => <div className="analytics-day" key={item.key}><div className="analytics-bar-track"><span style={{ height: `${(item.count / maxDaily) * 100}%` }} title={String(item.count)} /></div><strong>{item.count}</strong><small>{item.label}</small></div>)}</div></div>}

      {rows.length === 0 ? (
        <div className="empty">
          <h3>{t("noAnswers")}</h3>
        </div>
      ) : (
        <>
          <div className="stats">
            {questions
              .filter((question) =>
                [
                  "one",
                  "many",
                  "select",
                  "scale",
                  "stars",
                  "grid",
                  "gridm",
                ].includes(question.type),
              )
              .flatMap((question) =>
                (question.type.startsWith("grid")
                  ? question.options
                  : [""]
                ).map((gridRow) => (
                  <div className="stat" key={question.id + gridRow}>
                    <b>
                      {question.title}
                      {gridRow ? ` · ${gridRow}` : ""}
                    </b>
                    {countAnswers(rows, question, gridRow).map(
                      ([value, number]) => (
                        <div key={value} className="stat-line">
                          <span>{value}</span>
                          <strong>{number}</strong>
                          <div className="bar-track">
                            <div
                              className="bar"
                              style={{
                                width: `${(number / rows.length) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                )),
              )}
          </div>

          <div className="file-list">
            {rows.flatMap((row, index) =>
              questions
                .filter(
                  (question) =>
                    question.type === "file" && row.answers?.[question.id],
                )
                .map((question) => (
                  <button
                    className="btn sm"
                    key={row.id + question.id}
                    onClick={() => onOpenFile(row.answers[question.id])}
                  >
                    <Icon name="download" size={16} />
                    {t("fileLabel")} {index + 1}
                  </button>
                )),
            )}
          </div>

          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  {table[0].map((cell, index) => (
                    <th key={index}>{cell}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.slice(1).map((line, index) => (
                  <tr key={rows[index]?.id ?? index}>
                    {line.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
