/** Props every first-run guide step receives from OnboardingPage. */
export interface StepProps {
  /** Save is done (or skipped); go to the next step or finish. */
  onNext(): void
  /** Go to the previous step; absent on the first step. */
  onBack?(): void
  /** Leave this step without saving. */
  onSkip?(): void
}
