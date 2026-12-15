export type QuestionType =
  | "short"
  | "long"
  | "one"
  | "many"
  | "select"
  | "scale"
  | "stars"
  | "email"
  | "date"
  | "time"
  | "file"
  | "grid"
  | "gridm"
  | "phone"
  | "url"
  | "number"
  | "nps"
  | "consent"
  | "signature"
  | "daterange"
  | "section";

export type Q = {
  id: string;
  title: string;
  type: QuestionType;
  required: boolean;
  options: string[];
  cols?: string[];
  media?: string;
  jump?: Record<string, string>;
};

export type Theme = {
  bg: string;
  card: string;
  ink: string;
  accent: string;
  font: string;
  radius: number;
  step: boolean;
};

export type Data = {
  title: string;
  about: string;
  thanks: string;
  questions: Q[];
  theme: Theme;
  cover?: string;
  showScore?: boolean;
};
