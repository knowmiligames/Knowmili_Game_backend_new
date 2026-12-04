import { Injectable } from '@nestjs/common';
import type { LessonStepPayload, StepHandler, StudentStepView } from './step-handler.interface';

@Injectable()
export class TheoryStepHandler implements StepHandler {
  readonly stepType = 'THEORY';

  toStudentView(step: LessonStepPayload): StudentStepView {
    return {
      stepId: step.stepId,
      stepType: step.stepType,
      sequenceOrder: step.sequenceOrder,
      payload: {
        theoryBlock: step.theoryBlock ?? null,
        metadata: step.metadata ?? null,
      },
    };
  }
}
