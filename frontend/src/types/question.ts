export type QuestionType = 'single' | 'multiple';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  stem: string;
  type: QuestionType;
  options: QuestionOption[];
  answer: string[];
  knowledgePoint?: string | null;
  category?: string | null;
  enabled?: boolean;
  createdAt?: number;
  updatedAt?: number;
}
