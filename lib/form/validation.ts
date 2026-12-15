import type { Q } from "./types";

export type AnswerIssue = "required" | "many" | "file" | "grid" | "invalid";

export function isEmptyAnswer(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value).length === 0;
  return false;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;

  // Date.UTC treats years 0–99 as 1900–1999; set the full year explicitly.
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Validates one answer using the same field constraints as the database RPC. */
export function validateAnswer(question: Q, value: unknown): AnswerIssue | null {
  if (question.type === "section") return "invalid";
  const empty = isEmptyAnswer(value);
  if (empty) {
    if (!question.required) return null;
    if (question.type === "many") return "many";
    if (question.type === "file") return "file";
    if (question.type === "grid" || question.type === "gridm") return "grid";
    return "required";
  }

  switch (question.type) {
    case "one":
    case "select":
      return typeof value === "string" && question.options.includes(value)
        ? null
        : "invalid";
    case "many": {
      if (!Array.isArray(value)) return "invalid";
      if (value.length === 0) return question.required ? "many" : null;
      const entries = value.filter((item): item is string => typeof item === "string");
      return (
        entries.length === value.length &&
        new Set(entries).size === entries.length &&
        entries.every((item) => question.options.includes(item))
      )
        ? null
        : "invalid";
    }
    case "short":
      return typeof value === "string" && value.length <= 1000 ? null : "invalid";
    case "long":
      return typeof value === "string" && value.length <= 5000 ? null : "invalid";
    case "phone":
      return typeof value === "string" && value.length >= 7 && value.length <= 32 && /^[+0-9() .-]+$/.test(value) ? null : "invalid";
    case "url":
      return typeof value === "string" && value.length <= 2048 && /^https?:\/\/[^\s]+$/.test(value) ? null : "invalid";
    case "number":
      return typeof value === "number" && Number.isFinite(value) &&
        /^-?[0-9]{1,12}(\.[0-9]{1,6})?$/.test(String(value)) ? null : "invalid";
    case "nps":
      return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10 ? null : "invalid";
    case "consent":
      return typeof value === "boolean" && (!question.required || value === true) ? null : "invalid";
    case "signature":
      return typeof value === "string" && value.length <= 200 ? null : "invalid";
    case "daterange": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return "invalid";
      const range = value as { start?: unknown; end?: unknown };
      return typeof range.start === "string" && typeof range.end === "string" &&
        isValidDate(range.start) && isValidDate(range.end) && range.end >= range.start ? null : "invalid";
    }
    case "email":
      return typeof value === "string" &&
        value.length <= 254 &&
        /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
        ? null
        : "invalid";
    case "date":
      return typeof value === "string" && isValidDate(value) ? null : "invalid";
    case "time":
      return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
        ? null
        : "invalid";
    case "scale":
      return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10
        ? null
        : "invalid";
    case "stars":
      return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5
        ? null
        : "invalid";
    case "file":
      return typeof value === "string" && value.length <= 300 ? null : "file";
    case "grid":
    case "gridm": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return "invalid";
      const grid = value as Record<string, unknown>;
      if (Object.keys(grid).some((row) => !question.options.includes(row))) return "invalid";
      for (const row of question.options) {
        const hasRow = Object.prototype.hasOwnProperty.call(grid, row);
        if (!hasRow) {
          if (question.required) return "grid";
          continue;
        }

        const selected = grid[row];
        if (question.type === "grid") {
          if (selected === "") {
            if (question.required) return "grid";
            continue;
          }
          if (typeof selected !== "string" || !(question.cols ?? []).includes(selected)) return "invalid";
        } else {
          if (!Array.isArray(selected)) return "invalid";
          if (selected.length === 0) {
            if (question.required) return "grid";
            continue;
          }
          const entries = selected.filter((item): item is string => typeof item === "string");
          if (
            entries.length !== selected.length ||
            new Set(entries).size !== entries.length ||
            entries.some((item) => !(question.cols ?? []).includes(item))
          ) return "invalid";
        }
      }
      return null;
    }
    default:
      return "invalid";
  }
}
