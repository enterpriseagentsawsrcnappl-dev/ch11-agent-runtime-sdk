import { describe, expect, it } from 'vitest';
import { QUESTIONS } from '../content/quizzes';
import { scoreQuiz } from './quiz';

describe('scoreQuiz', () => {
  it('counts only the correct picks and rounds the percentage', () => {
    const answers = Object.fromEntries(QUESTIONS.map((q, i) => [q.id, i === 0 ? (q.correct + 1) % 4 : q.correct]));
    const score = scoreQuiz(QUESTIONS, answers);
    expect(score.correct).toBe(QUESTIONS.length - 1);
    expect(score.total).toBe(QUESTIONS.length);
    expect(score.percent).toBe(Math.round(((QUESTIONS.length - 1) / QUESTIONS.length) * 100));
  });

  it('scores unanswered questions as zero and an empty set as 0 percent', () => {
    expect(scoreQuiz(QUESTIONS, {})).toEqual({ correct: 0, total: QUESTIONS.length, percent: 0 });
    expect(scoreQuiz([], {})).toEqual({ correct: 0, total: 0, percent: 0 });
  });
});
