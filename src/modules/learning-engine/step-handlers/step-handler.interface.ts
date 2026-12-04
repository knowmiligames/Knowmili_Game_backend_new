export interface LessonStepPayload {
  stepId: string;
  stepType: string;
  sequenceOrder: number;
  metadata?: unknown;
  theoryBlock?: unknown;
  question?: unknown;
}

export interface StudentStepView {
  stepId: string;
  stepType: string;
  sequenceOrder: number;
  payload: Record<string, unknown>;
}

export interface StepHandler {
  readonly stepType: string;
  toStudentView(step: LessonStepPayload): StudentStepView;
}
