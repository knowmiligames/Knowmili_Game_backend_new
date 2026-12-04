import { AnswerEvaluatorRegistry } from './answer-evaluator.registry';
import {
  FillInBlanksEvaluator,
  ImageSelectionEvaluator,
  ListeningEvaluator,
  MatchingPairsEvaluator,
  MultipleChoiceEvaluator,
  SentenceBuildingEvaluator,
  TranslationTypingEvaluator,
  TrueOrFalseEvaluator,
} from './mvp-evaluators';

describe('AnswerEvaluatorRegistry (8 MVP Evaluators & Smart Feedback)', () => {
  let registry: AnswerEvaluatorRegistry;

  beforeEach(() => {
    registry = new AnswerEvaluatorRegistry();
    registry.register(new MultipleChoiceEvaluator());
    registry.register(new ImageSelectionEvaluator());
    registry.register(new MatchingPairsEvaluator());
    registry.register(new SentenceBuildingEvaluator());
    registry.register(new FillInBlanksEvaluator());
    registry.register(new ListeningEvaluator());
    registry.register(new TrueOrFalseEvaluator());
    registry.register(new TranslationTypingEvaluator());
  });

  it('registers all 8 MVP question types', () => {
    expect(registry.listRegisteredTypes()).toHaveLength(8);
  });

  it('evaluates MULTIPLE_CHOICE and returns smart feedback on wrong answer', () => {
    const wrong = registry.evaluate({
      questionId: 'q-mc',
      questionType: 'MULTIPLE_CHOICE',
      answerKey: { correctOptionKey: 'B', points: 10 },
      explanation: {
        correctSentence: 'わたしは学生です。',
        readingAndPronunciation: 'Watashi wa gakusei desu.',
        nativeTranslation: 'I am a student.',
        grammarExplanation: 'Use は (wa) to mark the topic.',
        whyIncorrectExplanation: 'を marks a direct object, not a topic.',
      },
      relatedTheoryLessonId: 'theory-wa-particle',
      submission: { selectedOptionKey: 'A' },
    });

    expect(wrong.isCorrect).toBe(false);
    expect(wrong.awardedScore).toBe(0);
    expect(wrong.feedback.correctAnswer).toBe('B');
    expect(wrong.feedback.submittedAnswer).toBe('A');
    expect(wrong.feedback.relatedTheoryLessonId).toBe('theory-wa-particle');
    expect(wrong.feedback.whyIncorrectExplanation).toContain('direct object');
  });

  it('evaluates IMAGE_SELECTION, LISTENING, and TRUE_OR_FALSE', () => {
    expect(
      registry.evaluate({
        questionId: 'q-img',
        questionType: 'IMAGE_SELECTION',
        answerKey: { correctOptionKey: 'IMG_2' },
        submission: { selectedOptionKey: 'IMG_2' },
      }).isCorrect,
    ).toBe(true);

    expect(
      registry.evaluate({
        questionId: 'q-lis',
        questionType: 'LISTENING',
        answerKey: { correctOptionKey: 'OPT_1' },
        submission: { selectedOptionKey: 'OPT_1' },
      }).isCorrect,
    ).toBe(true);

    expect(
      registry.evaluate({
        questionId: 'q-tf',
        questionType: 'TRUE_OR_FALSE',
        answerKey: { expected: false },
        submission: { answer: false },
      }).isCorrect,
    ).toBe(true);
  });

  it('evaluates MATCHING_PAIRS, SENTENCE_BUILDING, FILL_IN_BLANKS, and TRANSLATION_TYPING', () => {
    expect(
      registry.evaluate({
        questionId: 'q-match',
        questionType: 'MATCHING_PAIRS',
        answerKey: { pairs: { あ: 'a', い: 'i' } },
        submission: { pairs: { い: 'i', あ: 'a' } },
      }).isCorrect,
    ).toBe(true);

    expect(
      registry.evaluate({
        questionId: 'q-sent',
        questionType: 'SENTENCE_BUILDING',
        answerKey: { tokens: ['わたし', 'は', '学生', 'です'] },
        submission: { tokens: ['わたし', 'は', '学生', 'です'] },
      }).isCorrect,
    ).toBe(true);

    expect(
      registry.evaluate({
        questionId: 'q-fill',
        questionType: 'FILL_IN_BLANKS',
        answerKey: { blanks: ['は', 'です'] },
        submission: { blanks: [' は ', 'です'] },
      }).isCorrect,
    ).toBe(true);

    expect(
      registry.evaluate({
        questionId: 'q-trans',
        questionType: 'TRANSLATION_TYPING',
        answerKey: { primaryAnswer: 'Good morning' },
        acceptedAnswers: ['Morning'],
        submission: { text: '  morning ' },
      }).isCorrect,
    ).toBe(true);
  });
});
