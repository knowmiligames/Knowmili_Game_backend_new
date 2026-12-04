import { Injectable } from '@nestjs/common';
import type {
  AnswerEvaluator,
  EvaluationContext,
  EvaluationResult,
} from './answer-evaluator.interface';

@Injectable()
export class AnswerEvaluatorRegistry {
  private readonly evaluators = new Map<string, AnswerEvaluator>();

  register(evaluator: AnswerEvaluator): void {
    this.evaluators.set(evaluator.questionType, evaluator);
  }

  get(questionType: string): AnswerEvaluator {
    const evaluator = this.evaluators.get(questionType);
    if (!evaluator) {
      throw new Error(`No answer evaluator registered for questionType "${questionType}"`);
    }
    return evaluator;
  }

  has(questionType: string): boolean {
    return this.evaluators.has(questionType);
  }

  listRegisteredTypes(): string[] {
    return Array.from(this.evaluators.keys());
  }

  evaluate(context: EvaluationContext): EvaluationResult {
    return this.get(context.questionType).evaluate(context);
  }
}
