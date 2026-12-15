import { THEMES } from "../form/defaults";
import { sectionHasQuestionsAfter } from "../form/branching";
import type { Data, Q } from "../form/types";

export function normalizeData(value: any): Data {
  const source = value ?? {};
  const questions = Array.isArray(source.questions) ? source.questions : [];

  return {
    title: typeof source.title === "string" ? source.title : "Новая форма",
    about: typeof source.about === "string" ? source.about : "",
    thanks: typeof source.thanks === "string" ? source.thanks : "Ответ отправлен. Спасибо!",
    questions: sanitizeJumps(questions),
    theme: { ...THEMES["Sparkyard Black"], ...(source.theme ?? {}) },
    cover: typeof source.cover === "string" ? source.cover : "",
    showScore: Boolean(source.showScore),
  };
}

export function getJumpTargets(questions: Q[], questionIndex: number) {
  return questions
    .map((question, index) => ({ question, index }))
    .filter(
      ({ question, index }) =>
        index > questionIndex &&
        question.type === "section" &&
        sectionHasQuestionsAfter(questions, index),
    )
    .map(({ question }) => question);
}

export function sanitizeJumps(questions: Q[]): Q[] {
  return questions.map((question, index) => {
    if (question.type !== "one" && question.type !== "select") {
      return { ...question, jump: undefined };
    }

    const laterSections = new Set(
      getJumpTargets(questions, index).map((section) => section.id),
    );

    const valid = Object.fromEntries(
      Object.entries(question.jump ?? {}).filter(
        ([option, target]) =>
          question.options.includes(option) &&
          (target === "end" || laterSections.has(target)),
      ),
    );

    return { ...question, jump: Object.keys(valid).length ? valid : undefined };
  });
}
