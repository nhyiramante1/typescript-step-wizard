// What one form field can hold. This is the union from the value collection rules:
// checkbox -> boolean, number input -> number, file input -> File[], everything else -> string.
export type FieldValue = string | number | boolean | File[];

// One step's values, keyed by the field's name attribute.
export type StepValues = Record<string, FieldValue>;

// Every step's values, keyed by the step's name (its data-name attribute).
export type AllValues = Record<string, StepValues>;

export type Direction = "forward" | "backward";

export interface StepNavigateDetail {
  from: string;
  to: string;
  direction: Direction;
}

export interface WizardCompleteDetail {
  values: AllValues;
}

// Decides whether a field is valid. values holds the whole step, so a rule such as
// "confirm password must match password" can look at a different field.
export type ValidatorFn = (value: FieldValue, values: StepValues) => boolean;

export interface FieldValidator {
  fn: ValidatorFn;
  message: string;
}

// Registered with wizard.onNextStep. Return the name of the step to go to, or
// nothing to let the data-next attribute and then page order decide.
export type NextStepFn = (stepValues: StepValues, allValues: AllValues) => string | null | undefined;

export type IndicatorStatus = "completed" | "current" | "upcoming";

export interface IndicatorItem {
  name: string;
  status: IndicatorStatus;
}

export interface SummaryEntry {
  label: string;
  text: string;
}

export interface SummaryGroup {
  title: string;
  entries: SummaryEntry[];
}

// Every field is optional: a wizard that passes nothing gets the defaults.
export interface WizardOptions {
  nextLabel?: string;
  previousLabel?: string;
  submitLabel?: string;
}

// Lets addEventListener("wizard-complete", (event) => ...) know the type of event.detail.
declare global {
  interface HTMLElementEventMap {
    "wizard-step-navigate": CustomEvent<StepNavigateDetail>;
    "wizard-complete": CustomEvent<WizardCompleteDetail>;
  }
}
