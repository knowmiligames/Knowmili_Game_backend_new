import { Injectable } from '@nestjs/common';
import type {
  AnswerEvaluator,
  EvaluationContext,
  EvaluationResult,
  SmartFeedback,
  SmartFeedbackExample,
} from './answer-evaluator.interface';

function buildFeedback(
  context: EvaluationContext,
  correctAnswer: unknown,
  isCorrect: boolean,
  submittedAnswer: unknown,
): SmartFeedback {
  const exp = context.explanation ?? {};
  return {
    submittedAnswer,
    correctAnswer,
    correctSentence: typeof exp.correctSentence === 'string' ? exp.correctSentence : undefined,
    readingAndPronunciation:
      typeof exp.readingAndPronunciation === 'string' ? exp.readingAndPronunciation : undefined,
    nativeTranslation:
      typeof exp.nativeTranslation === 'string' ? exp.nativeTranslation : undefined,
    grammarExplanation:
      typeof exp.grammarExplanation === 'string' ? exp.grammarExplanation : undefined,
    whyIncorrectExplanation: !isCorrect
      ? typeof exp.whyIncorrectExplanation === 'string'
        ? exp.whyIncorrectExplanation
        : 'Review the grammar pattern and reading above.'
      : undefined,
    relatedTheoryLessonId: context.relatedTheoryLessonId,
    additionalExamples: Array.isArray(exp.additionalExamples)
      ? (exp.additionalExamples as SmartFeedbackExample[])
      : undefined,
  };
}

@Injectable()
export class MultipleChoiceEvaluator implements AnswerEvaluator {
  readonly questionType = 'MULTIPLE_CHOICE';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { correctOptionKey?: string; points?: number };
    const sub = (context.submission ?? {}) as { selectedOptionKey?: string };
    const maxScore = key.points ?? 10;
    const isCorrect =
      typeof sub.selectedOptionKey === 'string' && sub.selectedOptionKey === key.correctOptionKey;

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, key.correctOptionKey, isCorrect, sub.selectedOptionKey),
    };
  }
}

@Injectable()
export class ImageSelectionEvaluator implements AnswerEvaluator {
  readonly questionType = 'IMAGE_SELECTION';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { correctOptionKey?: string; points?: number };
    const sub = (context.submission ?? {}) as { selectedOptionKey?: string };
    const maxScore = key.points ?? 10;
    const isCorrect =
      typeof sub.selectedOptionKey === 'string' && sub.selectedOptionKey === key.correctOptionKey;

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, key.correctOptionKey, isCorrect, sub.selectedOptionKey),
    };
  }
}

@Injectable()
export class MatchingPairsEvaluator implements AnswerEvaluator {
  readonly questionType = 'MATCHING_PAIRS';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as {
      pairs?: Record<string, string>;
      points?: number;
    };
    const sub = (context.submission ?? {}) as { pairs?: Record<string, string> };
    const expected = key.pairs ?? {};
    const actual = sub.pairs ?? {};
    const maxScore = key.points ?? 10;

    const expectedKeys = Object.keys(expected);
    const isCorrect =
      expectedKeys.length > 0 &&
      expectedKeys.length === Object.keys(actual).length &&
      expectedKeys.every((k) => actual[k] === expected[k]);

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, expected, isCorrect, actual),
    };
  }
}

@Injectable()
export class SentenceBuildingEvaluator implements AnswerEvaluator {
  readonly questionType = 'SENTENCE_BUILDING';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { tokens?: string[]; points?: number };
    const sub = (context.submission ?? {}) as { tokens?: string[] };
    const expected = key.tokens ?? [];
    const actual = Array.isArray(sub.tokens) ? sub.tokens : [];
    const maxScore = key.points ?? 10;

    const isCorrect =
      expected.length > 0 &&
      expected.length === actual.length &&
      expected.every((token, idx) => actual[idx] === token);

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, expected, isCorrect, actual),
    };
  }
}

@Injectable()
export class FillInBlanksEvaluator implements AnswerEvaluator {
  readonly questionType = 'FILL_IN_BLANKS';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { blanks?: string[]; points?: number };
    const sub = (context.submission ?? {}) as { blanks?: string[] };
    const expected = key.blanks ?? [];
    const actual = Array.isArray(sub.blanks) ? sub.blanks : [];
    const maxScore = key.points ?? 10;

    const isCorrect =
      expected.length > 0 &&
      expected.length === actual.length &&
      expected.every((val, idx) => (actual[idx] ?? '').trim() === val.trim());

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, expected, isCorrect, actual),
    };
  }
}

@Injectable()
export class ListeningEvaluator implements AnswerEvaluator {
  readonly questionType = 'LISTENING';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { correctOptionKey?: string; points?: number };
    const sub = (context.submission ?? {}) as { selectedOptionKey?: string };
    const maxScore = key.points ?? 10;
    const isCorrect =
      typeof sub.selectedOptionKey === 'string' && sub.selectedOptionKey === key.correctOptionKey;

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, key.correctOptionKey, isCorrect, sub.selectedOptionKey),
    };
  }
}

@Injectable()
export class TrueOrFalseEvaluator implements AnswerEvaluator {
  readonly questionType = 'TRUE_OR_FALSE';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { expected?: boolean; points?: number };
    const sub = (context.submission ?? {}) as { answer?: boolean };
    const maxScore = key.points ?? 10;
    const isCorrect = typeof sub.answer === 'boolean' && sub.answer === key.expected;

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, key.expected, isCorrect, sub.answer),
    };
  }
}

@Injectable()
export class TranslationTypingEvaluator implements AnswerEvaluator {
  readonly questionType = 'TRANSLATION_TYPING';

  evaluate(context: EvaluationContext): EvaluationResult {
    const key = (context.answerKey ?? {}) as { primaryAnswer?: string; points?: number };
    const accepted = Array.isArray(context.acceptedAnswers)
      ? (context.acceptedAnswers as string[])
      : [];
    const sub = (context.submission ?? {}) as { text?: string };
    const maxScore = key.points ?? 10;

    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
    const candidates = [key.primaryAnswer ?? '', ...accepted].filter(Boolean).map(normalize);
    const actualNorm = typeof sub.text === 'string' ? normalize(sub.text) : '';
    const isCorrect = actualNorm.length > 0 && candidates.includes(actualNorm);

    return {
      isCorrect,
      awardedScore: isCorrect ? maxScore : 0,
      maxScore,
      feedback: buildFeedback(context, key.primaryAnswer, isCorrect, sub.text),
    };
  }
}
