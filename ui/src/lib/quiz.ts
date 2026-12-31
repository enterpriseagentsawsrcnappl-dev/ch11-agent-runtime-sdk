import type { QuizQuestion } from '../content/quizzes';

/** The answer key for a set of questions: question id to the chosen option index. */
export type Answers = Record<string, number>;

export interface QuizScore {
  correct: number;
  total: number;
  percent: number;
}

/** Counts the questions whose chosen option is the correct index. Unanswered questions score zero. */
export function scoreQuiz(questions: QuizQuestion[], answers: Answers): QuizScore {
  const correct = questions.filter((q) => answers[q.id] === q.correct).length;
  const total = questions.length;
  return { correct, total, percent: total === 0 ? 0 : Math.round((correct / total) * 100) };
}
