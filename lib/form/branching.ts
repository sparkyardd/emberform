import type { Q } from "./types";

export type FormPage = {
  id: string;
  title: string;
  questions: Q[];
};

/**
 * Builds the exact page sequence used by the public form renderer.
 * Section pages retain their section id so branching can target them.
 */
export function buildFormPages(questions: Q[], step: boolean): FormPage[] {
  const built: FormPage[] = [{ id: "", title: "", questions: [] }];

  for (const question of questions) {
    if (question.type === "section") {
      built.push({ id: question.id, title: question.title, questions: [] });
      continue;
    }

    const current = built[built.length - 1];
    if (step && current.questions.length > 0) {
      built.push({ id: "", title: "", questions: [question] });
    } else {
      current.questions.push(question);
    }
  }

  const pages = built.filter((page) => page.questions.length > 0);
  return pages.length > 0 ? pages : [built[0]];
}

/**
 * Returns the next page using the first selected branch on the current page,
 * matching the order in which questions are displayed.
 */
export function getNextFormPageIndex(
  pages: FormPage[],
  currentIndex: number,
  answers: Record<string, unknown>,
): number {
  const current = pages[currentIndex];
  if (!current) return pages.length;

  let jump: string | undefined;
  for (const question of current.questions) {
    if (question.type !== "one" && question.type !== "select") continue;
    const answer = answers[question.id];
    if (typeof answer !== "string") continue;
    const target = question.jump?.[answer];
    if (target) {
      jump = target;
      break;
    }
  }

  if (jump === "end") return pages.length;

  if (jump) {
    const destination = pages.findIndex(
      (page, index) => index > currentIndex && page.id === jump,
    );
    if (destination > currentIndex) return destination;
  }

  return Math.min(currentIndex + 1, pages.length);
}

/** Returns true when a section creates a visible page with at least one field. */
export function sectionHasQuestionsAfter(questions: Q[], sectionIndex: number): boolean {
  for (let index = sectionIndex + 1; index < questions.length; index += 1) {
    if (questions[index].type === "section") return false;
    return true;
  }
  return false;
}
