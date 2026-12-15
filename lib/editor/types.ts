export type PrivateData = {
  form_id?: string;
  keys: Record<string, { p?: number; a?: string }>;
  editors: string[];
  revision?: number;
};

export type ResponseRow = {
  id: string;
  created_at: string;
  score: number | null;
  answers: Record<string, any>;
  completion_seconds?: number | null;
};

export type SaveState = "loading" | "saving" | "saved" | "error";
export type EditorTab = "Вопросы" | "Дизайн" | "Ответы" | "Настройки";

