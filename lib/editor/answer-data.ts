import type { Q } from "../form/types";
import type { ResponseRow } from "./types";

export function formatAnswer(value: any): string {
  return value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value)
        .map(([key, content]) => `${key}: ${[content].flat().join(", ")}`)
        .join("; ")
    : [value ?? ""].flat().join(", ");
}

export function buildResponseTable(rows: ResponseRow[], questions: Q[]): string[][] {
  return [
    ["Время", "Баллы", ...questions.map((question) => question.title)],
    ...rows.map((row) => [
      new Date(row.created_at).toLocaleString("ru-RU"),
      String(row.score ?? ""),
      ...questions.map((question) => formatAnswer(row.answers?.[question.id])),
    ]),
  ];
}

export function countAnswers(
  rows: ResponseRow[],
  question: Q,
  gridRow?: string,
): [string, number][] {
  const counter: Record<string, number> = {};

  rows.forEach((row) => {
    const answer = gridRow
      ? row.answers?.[question.id]?.[gridRow] ?? []
      : row.answers?.[question.id] ?? [];

    [answer]
      .flat(2)
      .filter((value) => value !== "" && value != null)
      .forEach((value: any) => {
        counter[String(value)] = (counter[String(value)] || 0) + 1;
      });
  });

  return Object.entries(counter);
}

export function toCsvContent(table: string[][]): string {
  const cell = (value: string) =>
    `"${(/^[=+\-@]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;

  return (
    "\ufeff" +
    table
      .map((line) => line.map((value) => cell(String(value ?? ""))).join(";"))
      .join("\n")
  );
}
