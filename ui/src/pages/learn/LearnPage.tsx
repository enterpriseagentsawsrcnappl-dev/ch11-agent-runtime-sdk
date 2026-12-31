import { useState } from 'react';
import { QUESTIONS, type QuizQuestion } from '../../content/quizzes';
import { scoreQuiz, type Answers } from '../../lib/quiz';
import { Card, PageHeader } from '../../components/ui';
import { Icon } from '../../components/icons';

const LETTERS = ['A', 'B', 'C', 'D'];

/** Check My Understanding: one question at a time, with the answer and the code location shown after each pick. */
export function LearnPage() {
  const [answers, setAnswers] = useState<Answers>({});
  const answered = Object.keys(answers).length;
  const score = scoreQuiz(QUESTIONS, answers);
  const finished = answered === QUESTIONS.length;

  function pick(q: QuizQuestion, index: number) {
    if (answers[q.id] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [q.id]: index }));
  }

  return (
    <>
      <PageHeader
        eyebrow="Learn"
        title="Check My Understanding"
        subtitle={`${QUESTIONS.length} questions on this project's code and README. Pick one answer per question; the explanation names the file to read.`}
        actions={answered > 0 ? <button type="button" className="btn btn-sm" onClick={() => setAnswers({})}><Icon name="refresh" size={16} /> Start again</button> : undefined}
      />

      <Card title={`Progress: ${answered} of ${QUESTIONS.length} answered`}>
        <div className="quiz-progress" role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={answered}>
          <div className="bar-fill bar-accent" style={{ width: `${(answered / QUESTIONS.length) * 100}%`, height: '100%' }} />
        </div>
        {finished && (
          <p className="small"><strong>Score: {score.correct} of {score.total} ({score.percent}%).</strong> {score.percent === 100 ? 'All correct.' : 'Read the files named in the explanations, then try again.'}</p>
        )}
      </Card>

      {QUESTIONS.map((q, qi) => {
        const chosen = answers[q.id];
        const done = chosen !== undefined;
        return (
          <Card key={q.id} delay={Math.min(qi, 8) * 40} title={`${qi + 1}. ${q.question}`}>
            <div className="stack">
              {q.options.map((opt, oi) => {
                const cls = !done ? '' : oi === q.correct ? 'is-correct' : oi === chosen ? 'is-wrong' : '';
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`quiz-option ${cls}`}
                    onClick={() => pick(q, oi)}
                    disabled={done}
                    aria-label={`${LETTERS[oi]}. ${opt}`}
                  >
                    <span className="quiz-letter" aria-hidden="true">{LETTERS[oi]}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
            {done && (
              <div className={`quiz-feedback ${chosen === q.correct ? 'good' : 'bad'}`} role="status">
                <strong>{chosen === q.correct ? 'Correct.' : `Not quite. The answer is ${LETTERS[q.correct]}.`}</strong>
                <p className="small" style={{ margin: '6px 0 0' }}>{q.explanation}</p>
                <p className="small muted" style={{ margin: '6px 0 0' }}>Read: <code>{q.where}</code></p>
              </div>
            )}
          </Card>
        );
      })}
    </>
  );
}
