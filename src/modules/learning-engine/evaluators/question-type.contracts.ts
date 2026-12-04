export const MVP_QUESTION_TYPES = [
  'MULTIPLE_CHOICE',
  'IMAGE_SELECTION',
  'MATCHING_PAIRS',
  'SENTENCE_BUILDING',
  'FILL_IN_BLANKS',
  'LISTENING',
  'TRUE_OR_FALSE',
  'TRANSLATION_TYPING',
] as const;

export const EXTENSIBLE_QUESTION_TYPES = [
  'SPEAKING',
  'KANJI_HANDWRITING',
  'KANJI_READING',
  'KANJI_MEANING',
  'READING_COMPREHENSION',
  'FLASHCARDS',
  'CONVERSATION',
  'CUSTOM',
] as const;

export type MvpQuestionType = (typeof MVP_QUESTION_TYPES)[number];
export type ExtensibleQuestionType = (typeof EXTENSIBLE_QUESTION_TYPES)[number];
export type AnyQuestionType = MvpQuestionType | ExtensibleQuestionType;

export interface QuestionExtensionContract {
  questionType: ExtensibleQuestionType;
  submissionSchemaVersion: number;
  requiresMediaStream?: boolean;
  requiresStrokeCanvas?: boolean;
  description: string;
}

export const QUESTION_EXTENSION_CONTRACTS: QuestionExtensionContract[] = [
  {
    questionType: 'SPEAKING',
    submissionSchemaVersion: 1,
    requiresMediaStream: true,
    description: 'Evaluates spoken audio transcript or pronunciation score against target phrase.',
  },
  {
    questionType: 'KANJI_HANDWRITING',
    submissionSchemaVersion: 1,
    requiresStrokeCanvas: true,
    description: 'Evaluates stroke order and vector geometry against reference Kanji strokes.',
  },
  {
    questionType: 'KANJI_READING',
    submissionSchemaVersion: 1,
    description: 'Evaluates Onyomi/Kunyomi kana reading for a target Kanji.',
  },
  {
    questionType: 'KANJI_MEANING',
    submissionSchemaVersion: 1,
    description: 'Evaluates localized meaning selection or recall for a target Kanji.',
  },
  {
    questionType: 'READING_COMPREHENSION',
    submissionSchemaVersion: 1,
    description: 'Evaluates passage-linked multi-question comprehension responses.',
  },
  {
    questionType: 'FLASHCARDS',
    submissionSchemaVersion: 1,
    description: 'Records self-graded SRS recall rating (Again / Hard / Good / Easy).',
  },
  {
    questionType: 'CONVERSATION',
    submissionSchemaVersion: 1,
    description: 'Evaluates multi-turn dialogue branching choices.',
  },
  {
    questionType: 'CUSTOM',
    submissionSchemaVersion: 1,
    description: 'Plugin-style custom question contract keyed by metadata.',
  },
];
