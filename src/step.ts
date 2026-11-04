import { atom, computed } from "nanostores";
import { collectValues, listFields } from "./collectValues";
import type { Field } from "./collectValues";
import type { FieldValidator, FieldValue, StepValues, ValidatorFn } from "./types";

// Used when a field is invalid but the browser gave no message (jsdom never does).
const FALLBACK_MESSAGE = "This field is not valid.";

let errorCounter = 0;

// One <section class="wizard-step">. It owns the step's values and validity as atoms and
// draws the inline error messages. It knows nothing about navigation, which is the
// Wizard's job.
export class Step {
  readonly element: HTMLElement;
  readonly name: string;
  readonly nextName: string | null;
  readonly isSummary: boolean;

  // Every named field's current value.
  readonly values = atom<StepValues>({});
  // Names of the fields the user has already left. Errors only show for these.
  readonly touched = atom<ReadonlySet<string>>(new Set());
  // A message for every field that is invalid right now, whether or not it was touched.
  readonly fieldErrors = atom<Record<string, string>>({});

  // Both of these are worked out from the atoms above, never stored a second time.
  readonly valid = computed(this.fieldErrors, (errors) => Object.keys(errors).length === 0);
  readonly visibleErrors = computed([this.fieldErrors, this.touched], (errors, touched) =>
    Object.fromEntries(Object.entries(errors).filter(([name]) => touched.has(name))),
  );

  private readonly validators = new Map<string, FieldValidator>();
  private readonly errorElements = new Map<string, HTMLElement>();

  constructor(element: HTMLElement, index: number) {
    this.element = element;
    this.name = element.dataset.name ?? `Step ${index + 1}`;
    this.nextName = element.dataset.next ?? null;
    this.isSummary = element.hasAttribute("data-summary");

    // input and change both bubble, so one listener per step covers every field in it.
    element.addEventListener("input", () => this.refresh());
    element.addEventListener("change", () => this.refresh());
    // focusout (unlike blur) bubbles, and it fires when the user leaves a field.
    element.addEventListener("focusout", (event) => this.markTouched(event.target));

    this.visibleErrors.subscribe((errors) => this.showErrors(errors));
    this.refresh();
  }

  // For rules HTML cannot express. fn runs after the browser's own checks pass.
  setFieldValidator(name: string, fn: ValidatorFn, message: string): void {
    this.validators.set(name, { fn, message });
    this.refresh();
  }

  // The summary hides these, so a password is never printed on the confirmation screen.
  isSecret(name: string): boolean {
    return listFields(this.element).some((field) => field.name === name && field.type === "password");
  }

  // Reads the page again and updates the atoms. This is the only place that writes them.
  private refresh(): void {
    const fields = listFields(this.element);
    const values = collectValues(this.element);

    // Start clean so a message left by a custom rule never hides the browser's own result.
    for (const field of fields) field.setCustomValidity("");

    for (const [name, { fn, message }] of this.validators) {
      const field = fields.find((f) => f.name === name);
      // validity.valid is true here, so the browser's checks (required, pattern, ...)
      // pass and only then do we ask the custom rule. Its message goes through
      // setCustomValidity, so the Constraint Validation API stays the one source of truth.
      if (field && field.validity.valid && !fn(values[name] as FieldValue, values)) {
        field.setCustomValidity(message);
      }
    }

    const errors: Record<string, string> = {};
    for (const field of fields) {
      // A radio group is one field with several inputs, so only its first error counts.
      if (!field.validity.valid && !(field.name in errors)) {
        errors[field.name] = this.messageFor(field);
      }
    }

    this.values.set(values);
    this.fieldErrors.set(errors);
  }

  // customError is true only when setCustomValidity was called with text.
  private messageFor(field: Field): string {
    if (field.validity.customError) return this.validators.get(field.name)?.message ?? FALLBACK_MESSAGE;
    return field.dataset.errorMessage ?? (field.validationMessage || FALLBACK_MESSAGE);
  }

  private markTouched(target: EventTarget | null): void {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
    if (!target.name || this.touched.get().has(target.name)) return;
    this.touched.set(new Set([...this.touched.get(), target.name]));
  }

  // Makes the page match the errors it is given: adds, updates and removes messages.
  private showErrors(errors: Record<string, string>): void {
    for (const [name, element] of this.errorElements) {
      if (name in errors) continue;
      element.remove();
      this.errorElements.delete(name);
      this.markFields(name, null);
    }

    for (const [name, message] of Object.entries(errors)) {
      let element = this.errorElements.get(name);
      if (!element) {
        element = this.createErrorElement(name);
        this.errorElements.set(name, element);
      }
      element.textContent = message;
      this.markFields(name, element);
    }
  }

  private createErrorElement(name: string): HTMLElement {
    const fields = listFields(this.element).filter((f) => f.name === name);
    const first = fields[0]!;

    const element = document.createElement("div");
    element.className = "wizard-error";
    element.id = `wizard-error-${++errorCounter}`;
    element.setAttribute("role", "alert");

    // The message goes below the field's label. For a radio group it goes below the
    // whole fieldset, so it does not land between two of the options.
    const anchor = first.type === "radio" ? first.closest("fieldset") : first.closest("label");
    (anchor ?? first).after(element);
    return element;
  }

  // Adds or removes the red border (a class) and the aria attributes tying a field to its message.
  private markFields(name: string, error: HTMLElement | null): void {
    for (const field of listFields(this.element)) {
      if (field.name !== name) continue;
      field.classList.toggle("wizard-invalid", error !== null);
      if (error) {
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", error.id);
      } else {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
      }
    }
  }
}
