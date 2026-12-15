"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";

import Icon from "../ui/Icon";
import type { Data, Q } from "./types";
import { buildFormPages, getNextFormPageIndex } from "./branching";
import { validateAnswer } from "./validation";
import { useI18n } from "../preferences";

type FormViewProps = {
  data: Data;
  onSend: (answers: Record<string, any>, password?: string, completionSeconds?: number) => Promise<any>;
  onUnlock?: (password: string) => Promise<boolean>;
  passwordRequired?: boolean;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  durationSeconds?: number | null;
  redirectUrl?: string | null;
  resultTitle?: string | null;
  resultMessage?: string | null;
  resultButtonText?: string | null;
  onFile?: (file: File) => Promise<string | null>;
  preview?: boolean;
};

export default function FormView({
  data,
  onSend,
  onUnlock,
  passwordRequired = false,
  shuffleQuestions = false,
  shuffleOptions = false,
  durationSeconds = null,
  redirectUrl = null,
  resultTitle = null,
  resultMessage = null,
  resultButtonText = null,
  onFile,
  preview = false,
}: FormViewProps) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [pageIndex, setPageIndex] = useState(0);
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [error, setError] = useState("");
  const [history, setHistory] = useState<number[]>([]);
  const [result, setResult] = useState<any>({});
  const [trap, setTrap] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [unlocked, setUnlocked] = useState(!passwordRequired || preview);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(durationSeconds ?? null);
  const [timerExpired, setTimerExpired] = useState(false);
  const [clientReady, setClientReady] = useState(false);
  const startedAt = useRef(Date.now());

  const theme = data.theme;

  // Defer random ordering until after hydration so server and first client markup match.
  useEffect(() => setClientReady(true), []);

  const questions = useMemo(() => {
    let next = data.questions.map((question) => ({
      ...question,
      options: clientReady && shuffleOptions && ["one", "many", "select"].includes(question.type)
        ? [...question.options].sort(() => Math.random() - 0.5)
        : question.options,
      cols: question.cols ? [...question.cols] : undefined,
    }));
    // Keep section/branch targets stable: shuffle only simple independent quizzes.
    if (clientReady && shuffleQuestions && !next.some((question) => question.type === "section" || question.jump)) {
      next = [...next].sort(() => Math.random() - 0.5);
    }
    return next;
  }, [clientReady, data.questions, shuffleOptions, shuffleQuestions]);
  const pages = buildFormPages(questions, theme.step);
  const safeIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const page = pages[safeIndex] ?? pages[0];
  const shown = page.questions;

  useEffect(() => {
    if (!durationSeconds || preview || state === "done" || !unlocked) return;
    const started = Date.now();
    const update = () => {
      const remaining = Math.max(0, durationSeconds - Math.floor((Date.now() - started) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) setTimerExpired(true);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [durationSeconds, preview, state === "done", unlocked]);

  async function unlockForm(event: FormEvent) {
    event.preventDefault();
    if (!onUnlock) return;
    setUnlockBusy(true);
    setError("");
    try {
      const allowed = await onUnlock(formPassword);
      if (allowed) { startedAt.current = Date.now(); setUnlocked(true); }
      else setError("Неверный пароль формы");
    } catch {
      setError("Не удалось проверить пароль");
    } finally {
      setUnlockBusy(false);
    }
  }

  function nextPage() {
    return getNextFormPageIndex(pages, safeIndex, answers);
  }

  const top = () => {
    if (!preview && typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const reset = () => {
    setAnswers({});
    startedAt.current = Date.now();
    setPageIndex(0);
    setHistory([]);
    setState("");
    setResult({});
    setError("");
  };

  const light = isLight(theme.bg);

  const setAnswer = (questionId: string, value: any) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const field = (question: Q) => {
    const value = answers[question.id] ?? "";
    const required = question.required;

    if (question.type === "file") {
      return (
        <FileInput
          value={value}
          busy={state === "busy"}
          onUpload={async (file) => {
            if (file.size > 10 * 1024 * 1024) {
              setError(t("fileTooLarge"));
              return;
            }

            if (!onFile) {
              setError(
                preview
                  ? t("filesPreview")
                  : t("uploadUnavailable"),
              );
              return;
            }

            setState("busy");
            setError("");

            try {
              const path = await onFile(file);

              if (path) setAnswer(question.id, path);
              else setError(t("fileNotUploaded"));
            } catch {
              setError(t("uploadFailed"));
            } finally {
              setState("");
            }
          }}
          onRemove={() => setAnswer(question.id, "")}
        />
      );
    }

    if (question.type === "grid" || question.type === "gridm") {
      const multiple = question.type === "gridm";
      const gridAnswers = answers[question.id] || {};

      return (
        <div className="scroll">
          <table>
            <tbody>
              <tr>
                <th />
                {(question.cols ?? []).map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
              {question.options.map((row) => (
                <tr key={row}>
                  <th>{row}</th>
                  {(question.cols ?? []).map((column) => {
                    const selected: string[] = multiple
                      ? gridAnswers[row] || []
                      : [];
                    const checked = multiple
                      ? selected.includes(column)
                      : gridAnswers[row] === column;

                    return (
                      <td key={column}>
                        <input
                          aria-label={`${row}: ${column}`}
                          type={multiple ? "checkbox" : "radio"}
                          name={`${question.id}-${row}`}
                          required={!multiple && required}
                          checked={checked}
                          onChange={() =>
                            setAnswer(question.id, {
                              ...gridAnswers,
                              [row]: multiple
                                ? checked
                                  ? selected.filter((item) => item !== column)
                                  : [...selected, column]
                                : column,
                            })
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (question.type === "long") {
      return (
        <textarea
          rows={4}
          maxLength={5000}
          required={required}
          value={value}
          onChange={(event) => setAnswer(question.id, event.target.value)}
          placeholder=""
        />
      );
    }

    if (question.type === "select") {
      return (
        <select
          required={required}
          value={value}
          onChange={(event) => setAnswer(question.id, event.target.value)}
        >
          <option value="">—</option>
          {question.options.map((option, index) => (
            <option key={index} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }

    if (question.type === "one" || question.type === "many") {
      const multiple = question.type === "many";
      const selected: string[] = answers[question.id] || [];

      return question.options.map((option, index) => (
        <label className="opt" key={`${option}-${index}`}>
          <input
            type={multiple ? "checkbox" : "radio"}
            name={question.id}
            required={!multiple && required}
            checked={
              multiple ? selected.includes(option) : value === option
            }
            onChange={() =>
              setAnswer(
                question.id,
                multiple
                  ? selected.includes(option)
                    ? selected.filter((item) => item !== option)
                    : [...selected, option]
                  : option,
              )
            }
          />
          <span>{option}</span>
        </label>
      ));
    }

    if (question.type === "scale" || question.type === "stars") {
      return (
        <div className="rate">
          {Array.from(
            { length: question.type === "scale" ? 10 : 5 },
            (_, index) => index + 1,
          ).map((number) => (
            <label
              key={number}
              className={
                (
                  question.type === "stars"
                    ? number <= value
                    : number === value
                )
                  ? "on"
                  : ""
              }
            >
              <input
                type="radio"
                name={question.id}
                required={required}
                checked={number === value}
                onChange={() => setAnswer(question.id, number)}
              />
              {question.type === "stars" ? (
                <Icon name="star" size={20} />
              ) : (
                number
              )}
            </label>
          ))}
        </div>
      );
    }

    if (question.type === "nps") {
      return (
        <div className="rate nps-rate">
          {Array.from({ length: 11 }, (_, index) => index).map((number) => (
            <label key={number} className={value === number ? "on" : ""}>
              <input type="radio" name={question.id} required={required} checked={value === number} onChange={() => setAnswer(question.id, number)} />
              {number}
            </label>
          ))}
        </div>
      );
    }

    if (question.type === "consent") {
      return (
        <label className="opt consent-option">
          <input type="checkbox" required={required} checked={value === true} onChange={(event) => setAnswer(question.id, event.target.checked)} />
          <span>{"Я согласен(на)"}</span>
        </label>
      );
    }

    if (question.type === "daterange") {
      const range = typeof value === "object" && value ? value : { start: "", end: "" };
      return (
        <div className="date-range">
          <label><span>С</span><input type="date" required={required} value={range.start ?? ""} onChange={(event) => setAnswer(question.id, { ...range, start: event.target.value })} /></label>
          <label><span>По</span><input type="date" required={required} value={range.end ?? ""} min={range.start || undefined} onChange={(event) => setAnswer(question.id, { ...range, end: event.target.value })} /></label>
        </div>
      );
    }

    const inputType = question.type === "short" || question.type === "signature" ? "text"
      : question.type === "phone" ? "tel"
      : question.type === "url" ? "url"
      : question.type === "number" ? "number"
      : question.type;

    return (
      <input
        type={inputType}
        required={required}
        maxLength={question.type === "short" ? 1000 : question.type === "signature" ? 200 : undefined}
        step={question.type === "number" ? "any" : undefined}
        value={value}
        onChange={(event) => setAnswer(question.id, question.type === "number" ? (event.target.value === "" ? "" : Number(event.target.value)) : event.target.value)}
        placeholder={question.type === "email" ? "name@example.com" : question.type === "phone" ? "+7 900 000-00-00" : question.type === "url" ? "https://example.com" : question.type === "signature" ? "Введите имя и фамилию" : ""}
      />
    );
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");

    const invalidQuestion = shown.find((question) =>
      validateAnswer(question, answers[question.id]) !== null,
    );

    if (invalidQuestion) {
      const issue = validateAnswer(invalidQuestion, answers[invalidQuestion.id]);
      const message =
        issue === "many"
          ? `${t("selectOption")}: ${invalidQuestion.title}`
          : issue === "file"
            ? `${t("uploadFile")}: ${invalidQuestion.title}`
            : issue === "grid"
              ? `${t("fillRows")}: ${invalidQuestion.title}`
              : issue === "required"
                ? `${t("fillRequired")}: ${invalidQuestion.title}`
                : `${t("checkAnswer")}: ${invalidQuestion.title}`;
      setError(message);
      return;
    }

    if (trap) return;

    const destination = nextPage();

    if (destination < pages.length) {
      setHistory((current) => [...current, safeIndex]);
      setPageIndex(destination);
      top();
      return;
    }

    if (timerExpired) {
      setError("Время на заполнение истекло");
      return;
    }

    setState("busy");

    try {
      const completionSeconds = Math.min(86400, Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)));
      const response = await onSend(answers, formPassword, completionSeconds);

      if (response?.error) {
        setState("");
        setError(response.error);
      } else {
        setResult(response);
        setState("done");
        top();
      }
    } catch {
      setState("");
      setError(t("sendFailed"));
    }
  }

  const style = {
    "--bg": theme.bg,
    "--card": theme.card,
    "--ink": theme.ink,
    "--accent": theme.accent,
    "--on": theme.card,
    "--r": theme.radius + "px",
    fontFamily: `"${theme.font}", ${
      theme.font === "Lora"
        ? "Georgia, serif"
        : theme.font === "JetBrains Mono"
          ? "ui-monospace, monospace"
          : "system-ui, sans-serif"
    }`,
  } as CSSProperties;

  if (!unlocked) {
    return (
      <div className={`${light ? "stage light" : "stage"}`} style={style}>
        <form className="sheet password-gate" onSubmit={unlockForm}>
          <span className="mark" role="img" aria-label="Sparkyard" />
          <h1>{data.title}</h1>
          <p>Эта форма защищена паролем.</p>
          <input type="password" autoComplete="current-password" value={formPassword} onChange={(event) => setFormPassword(event.target.value)} placeholder="Пароль формы" required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="form-submit" disabled={unlockBusy}>{unlockBusy ? "Проверяем…" : "Продолжить"}</button>
        </form>
      </div>
    );
  }

  return (
    <div
      className={`${light ? "stage light" : "stage"}${state === "done" ? " done-stage" : ""}`}
      style={style}
    >
      <form className="sheet" onSubmit={submit}>
        {state === "done" ? (
          <section className="done" aria-live="polite">
            <h1>{resultTitle?.trim() || data.thanks}</h1>
            {resultMessage?.trim() && <p className="result-message">{resultMessage}</p>}
            {result?.max && (
              <h2>
                {result.score} / {result.max}
              </h2>
            )}
            {Array.isArray(result?.leaderboard) && result.leaderboard.length > 0 && (
              <section className="public-leaderboard">
                <h2>Таблица лидеров</h2>
                {result.leaderboard.map((entry: any, index: number) => (
                  <div className="leaderboard-row" key={`${entry.created_at}-${index}`}>
                    <strong>#{index + 1}</strong><span>{entry.score}</span>
                    <small>{new Date(entry.created_at).toLocaleDateString()}</small>
                  </div>
                ))}
              </section>
            )}
            {redirectUrl && /^https?:\/\//.test(redirectUrl) && (
              <a className="form-home" href={redirectUrl} rel="noopener noreferrer">{resultButtonText?.trim() || "Продолжить"} <Icon name="external" size={16} /></a>
            )}
            {preview ? (
              <button
                type="button"
                className="form-back"
                onClick={reset}
              >
                <Icon name="reset" size={16} />
                {t("startOver")}
              </button>
            ) : (
              <a href="/" className="form-home">
                <Icon name="left" size={18} />
                {t("home")}
              </a>
            )}
          </section>
        ) : (
          <>
            <span className="mark" role="img" aria-label="Sparkyard" />
            {pages.length > 1 && (
              <div className="form-progress">
                <span>
                  {String(safeIndex + 1).padStart(2, "0")} /{" "}
                  {String(pages.length).padStart(2, "0")}
                </span>
                <progress value={safeIndex + 1} max={pages.length} />
              </div>
            )}
            {durationSeconds && !preview && (
              <p className={`form-timer${timerExpired ? " expired" : ""}`} role="timer">
                {timerExpired ? "Время вышло" : `Осталось: ${Math.floor((secondsLeft ?? durationSeconds) / 60).toString().padStart(2, "0")}:${((secondsLeft ?? durationSeconds) % 60).toString().padStart(2, "0")}`}
              </p>
            )}
            {data.cover && (
              <img className="media cover-media" src={data.cover} alt="" />
            )}
            <header className="public-form-heading">
              <h1>{data.title}</h1>
              {data.about && <p>{data.about}</p>}
              {page.title && <h2>{page.title}</h2>}
            </header>
            <input
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              value={trap}
              onChange={(event) => setTrap(event.target.value)}
              className="honeypot"
            />
            {shown.map((question) => (
              <fieldset className="card" key={question.id}>
                <legend>
                  {question.title}
                  {question.required && (
                    <span className="required-mark"> *</span>
                  )}
                </legend>
                {question.media && <Media url={question.media} />}
                {field(question)}
              </fieldset>
            ))}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-nav-row">
              {history.length > 0 && (
                <button
                  type="button"
                  className="form-back"
                  aria-label={t("back")}
                  onClick={() => {
                    setPageIndex(history[history.length - 1]);
                    setHistory((current) => current.slice(0, -1));
                    setError("");
                    top();
                  }}
                >
                  <Icon name="left" />
                </button>
              )}
              <button className="form-submit" disabled={state === "busy" || timerExpired}>
                {state === "busy" ? (
                  t("submitting")
                ) : nextPage() < pages.length ? (
                  <>
                    {t("next")}
                    <Icon name="right" />
                  </>
                ) : (
                  t("submit")
                )}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

function FileInput({
  value,
  busy,
  onUpload,
  onRemove,
}: {
  value: string;
  busy: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const [name, setName] = useState("");

  return (
    <div className="file-upload-box">
      <input
        id={id}
        type="file"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            setName(file.name);
            onUpload(file);
          }

          event.target.value = "";
        }}
      />
      <label htmlFor={id} className="upload-trigger">
        {busy ? (
          t("upload")
        ) : value ? (
          t("replaceFile")
        ) : (
          <>
            <Icon name="upload" size={16} />
            {t("file")}
          </>
        )}
      </label>
      {value ? (
        <>
          <span className="file-upload-name">
            {name || t("fileUploaded")}
          </span>
          <button
            type="button"
            className="upload-remove"
            onClick={() => {
              setName("");
              onRemove();
            }}
          >
            {t("remove")}
          </button>
        </>
      ) : (
        <span className="upload-hint">{t("fileLimit")}</span>
      )}
    </div>
  );
}

function Media({ url }: { url: string }) {
  const { t } = useI18n();
  const videoId = url.match(/(?:youtu\.be\/|[?&]v=)([\w-]{11})/);

  return videoId ? (
    <iframe
      className="media"
      title={t("video")}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      src={`https://www.youtube-nocookie.com/embed/${videoId[1]}`}
    />
  ) : (
    <img className="media" src={url} alt="" loading="lazy" />
  );
}

function isLight(color: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return false;

  const red = parseInt(color.slice(1, 3), 16);
  const green = parseInt(color.slice(3, 5), 16);
  const blue = parseInt(color.slice(5, 7), 16);

  return (red * 299 + green * 587 + blue * 114) / 1000 > 150;
}
