export type QuizSpecies = 'cat' | 'dog';
export type QuestionSpecies = QuizSpecies | 'general';
export type QuestionType = 'boolean' | 'choice';

export interface QuizOption {
  key: string;
  text: string;
}

export interface QuizQuestion {
  questionId: number;
  species: QuestionSpecies;
  questionType: QuestionType;
  prompt: string;
  options: QuizOption[];
}

export interface WrongQuestionReview {
  questionId: number;
  species: QuestionSpecies;
  questionType: QuestionType;
  prompt: string;
  options: QuizOption[];
  selectedAnswer: string;
  correctAnswer: string;
  explanation: string | null;
}

export function countUnanswered(
  questions: readonly QuizQuestion[],
  answers: Record<number, string>
): number {
  let missing = 0;
  for (const q of questions) {
    const val = answers[q.questionId];
    if (!val || val.trim() === '') {
      missing += 1;
    }
  }
  return missing;
}

export function formatOptionLabel(options: readonly QuizOption[], key: string): string {
  const found = options.find((opt) => opt.key === key);
  if (!found) return key;
  return found.key === 'true' || found.key === 'false'
    ? found.text
    : `${found.key}. ${found.text}`;
}

export function formatSpeciesLabel(species: QuestionSpecies): string {
  switch (species) {
    case 'cat':
      return '貓咪';
    case 'dog':
      return '狗狗';
    case 'general':
      return '通用';
  }
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
