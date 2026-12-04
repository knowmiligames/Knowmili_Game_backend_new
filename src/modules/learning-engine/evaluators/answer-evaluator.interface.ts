export interface SmartFeedbackExample {
  targetText: string;
  reading?: string;
  nativeTranslation: string;
}

export interface SmartFeedback {
  submittedAnswer: unknown;
  correctAnswer: unknown;
  correctSentence?: string;
  readingAndPronunciation?: string;
  nativeTranslation?: string;
  grammarExplanation?: string;
  whyIncorrectExplanation?: string;
  relatedTheoryLessonId?: string;
  additionalExamples?: SmartFeedbackExample[];
}

export interface EvaluationContext {
  questionId: string;
  questionType: string;
  answerKey: unknown;
  acceptedAnswers?: unknown;
  explanation?: Record<string, unknown>;
  relatedTheoryLessonId?: string;
  submission: unknown;
}

export interface EvaluationResult {
  isCorrect: boolean;
  awardedScore: number;
  maxScore: number;
  feedback: SmartFeedback;
}

export interface AnswerEvaluator {
  readonly questionType: string;
  evaluate(context: EvaluationContext): EvaluationResult;
}
