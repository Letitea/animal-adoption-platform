import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { countUnanswered, formatOptionLabel, formatSpeciesLabel } from './quiz.logic.ts';
import type { QuizQuestion } from './quiz.logic.ts';

describe('quiz.logic', () => {
  const sampleQuestions: QuizQuestion[] = Array.from({ length: 10 }, (_, idx) => ({
    questionId: idx + 1,
    species: 'general',
    questionType: 'choice',
    prompt: `Q${idx + 1}`,
    options: [
      { key: 'A', text: '選項A' },
      { key: 'B', text: '選項B' },
      { key: 'C', text: '選項C' },
      { key: 'D', text: '選項D' },
    ],
  }));

  it('X2: counts 1 unanswered when 9 of 10 questions are answered', () => {
    const answers: Record<number, string> = {};
    for (let i = 1; i <= 9; i += 1) {
      answers[i] = 'A';
    }
    assert.equal(countUnanswered(sampleQuestions, answers), 1);
  });

  it('counts 0 unanswered when all 10 questions are answered', () => {
    const answers: Record<number, string> = {};
    for (let i = 1; i <= 10; i += 1) {
      answers[i] = 'A';
    }
    assert.equal(countUnanswered(sampleQuestions, answers), 0);
  });

  it('formats option labels and species labels', () => {
    assert.equal(formatOptionLabel([{ key: 'true', text: '是' }], 'true'), '是');
    assert.equal(formatOptionLabel([{ key: 'B', text: '巧克力' }], 'B'), 'B. 巧克力');
    assert.equal(formatSpeciesLabel('cat'), '貓咪');
    assert.equal(formatSpeciesLabel('dog'), '狗狗');
    assert.equal(formatSpeciesLabel('general'), '通用');
  });
});
