import { Injectable } from '@nestjs/common';
import type { LessonStepPayload, StepHandler, StudentStepView } from './step-handler.interface';

@Injectable()
export class StepHandlerRegistry {
  private readonly handlers = new Map<string, StepHandler>();

  register(handler: StepHandler): void {
    this.handlers.set(handler.stepType, handler);
  }

  get(stepType: string): StepHandler {
    const handler = this.handlers.get(stepType);
    if (!handler) {
      throw new Error(`No step handler registered for stepType "${stepType}"`);
    }
    return handler;
  }

  listRegisteredTypes(): string[] {
    return Array.from(this.handlers.keys());
  }

  toStudentView(step: LessonStepPayload): StudentStepView {
    return this.get(step.stepType).toStudentView(step);
  }
}
