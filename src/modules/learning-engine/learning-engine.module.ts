import { Module, OnModuleInit } from '@nestjs/common';
import { AnswerEvaluatorRegistry } from './evaluators/answer-evaluator.registry';
import {
  FillInBlanksEvaluator,
  ImageSelectionEvaluator,
  ListeningEvaluator,
  MatchingPairsEvaluator,
  MultipleChoiceEvaluator,
  SentenceBuildingEvaluator,
  TranslationTypingEvaluator,
  TrueOrFalseEvaluator,
} from './evaluators/mvp-evaluators';
import { StepHandlerRegistry } from './step-handlers/step-handler.registry';
import { TheoryStepHandler } from './step-handlers/theory-step.handler';
import { QuestionStepHandler } from './step-handlers/question-step.handler';

@Module({
  providers: [
    AnswerEvaluatorRegistry,
    MultipleChoiceEvaluator,
    ImageSelectionEvaluator,
    MatchingPairsEvaluator,
    SentenceBuildingEvaluator,
    FillInBlanksEvaluator,
    ListeningEvaluator,
    TrueOrFalseEvaluator,
    TranslationTypingEvaluator,
    StepHandlerRegistry,
    TheoryStepHandler,
    QuestionStepHandler,
  ],
  exports: [AnswerEvaluatorRegistry, StepHandlerRegistry],
})
export class LearningEngineModule implements OnModuleInit {
  constructor(
    private readonly evaluatorRegistry: AnswerEvaluatorRegistry,
    private readonly multipleChoiceEvaluator: MultipleChoiceEvaluator,
    private readonly imageSelectionEvaluator: ImageSelectionEvaluator,
    private readonly matchingPairsEvaluator: MatchingPairsEvaluator,
    private readonly sentenceBuildingEvaluator: SentenceBuildingEvaluator,
    private readonly fillInBlanksEvaluator: FillInBlanksEvaluator,
    private readonly listeningEvaluator: ListeningEvaluator,
    private readonly trueOrFalseEvaluator: TrueOrFalseEvaluator,
    private readonly translationTypingEvaluator: TranslationTypingEvaluator,
    private readonly stepHandlerRegistry: StepHandlerRegistry,
    private readonly theoryStepHandler: TheoryStepHandler,
    private readonly questionStepHandler: QuestionStepHandler,
  ) {}

  onModuleInit(): void {
    this.evaluatorRegistry.register(this.multipleChoiceEvaluator);
    this.evaluatorRegistry.register(this.imageSelectionEvaluator);
    this.evaluatorRegistry.register(this.matchingPairsEvaluator);
    this.evaluatorRegistry.register(this.sentenceBuildingEvaluator);
    this.evaluatorRegistry.register(this.fillInBlanksEvaluator);
    this.evaluatorRegistry.register(this.listeningEvaluator);
    this.evaluatorRegistry.register(this.trueOrFalseEvaluator);
    this.evaluatorRegistry.register(this.translationTypingEvaluator);
    this.stepHandlerRegistry.register(this.theoryStepHandler);
    this.stepHandlerRegistry.register(this.questionStepHandler);
  }
}
