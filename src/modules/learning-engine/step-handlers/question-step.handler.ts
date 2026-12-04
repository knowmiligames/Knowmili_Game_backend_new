import { Injectable } from '@nestjs/common';
import type { LessonStepPayload, StepHandler, StudentStepView } from './step-handler.interface';

/**
 * Strips any server-only answer keys before returning a question step to the student client.
 */
@Injectable()
export class QuestionStepHandler implements StepHandler {
  readonly stepType = 'QUESTION';

  toStudentView(step: LessonStepPayload): StudentStepView {
    const rawQuestion = (step.question ?? {}) as Record<string, unknown>;
    const sanitizedQuestion = {
      id: rawQuestion.id,
      code: rawQuestion.code,
      questionType: rawQuestion.questionType,
      promptJson: rawQuestion.promptJson,
      difficulty: rawQuestion.difficulty,
      options: Array.isArray(rawQuestion.options)
        ? rawQuestion.options.map((opt) => {
            const option = opt as Record<string, unknown>;
            return {
              id: option.id,
              optionKey: option.optionKey,
              contentJson: option.contentJson,
              sortOrder: option.sortOrder,
            };
          })
        : [],
    };

    return {
      stepId: step.stepId,
      stepType: step.stepType,
      sequenceOrder: step.sequenceOrder,
      payload: {
        question: sanitizedQuestion,
        metadata: step.metadata ?? null,
      },
    };
  }
}
