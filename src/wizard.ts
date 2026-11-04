import { atom, computed } from "nanostores";
import { renderIndicator } from "./indicator";
import { Step } from "./step";
import type {
  AllValues,
  Direction,
  IndicatorItem,
  StepNavigateDetail,
  WizardCompleteDetail,
  WizardOptions,
} from "./types";

const DEFAULT_OPTIONS: Required<WizardOptions> = {
  nextLabel: "Next",
  previousLabel: "Previous",
  submitLabel: "Submit",
};

// Turns the <section class="wizard-step"> elements inside a div into a wizard.
export class Wizard {
  readonly element: HTMLElement;
  readonly steps: Step[];

  // Navigation state: the names of the steps visited so far, in order. The last one is
  // the step on screen. Going back removes steps from the end; going forward adds one.
  readonly trail = atom<string[]>([]);

  // Everything below is computed, so none of it can drift out of step with the atoms.
  readonly currentName;
  readonly allValues;
  readonly validity;
  readonly projectedPath;
  readonly indicatorItems;
  readonly isLastStep;
  readonly canAdvance;
  readonly visitedValues;

  private readonly options: Required<WizardOptions>;
  private readonly previousButton = document.createElement("button");
  private readonly nextButton = document.createElement("button");

  constructor(element: HTMLElement, options: WizardOptions = {}) {
    this.element = element;
    this.options = { ...DEFAULT_OPTIONS, ...options };

    const sections = Array.from(element.querySelectorAll<HTMLElement>(":scope > section.wizard-step"));
    if (sections.length === 0) throw new Error("A wizard needs at least one <section class=\"wizard-step\">");
    this.steps = sections.map((section, index) => new Step(section, index));
    this.trail.set([this.steps[0]!.name]);

    this.currentName = computed(this.trail, (trail) => trail[trail.length - 1]!);

    // computed takes a list of stores, so one computed can watch every step at once.
    this.allValues = computed(
      this.steps.map((step) => step.values),
      (...all): AllValues => Object.fromEntries(this.steps.map((step, i) => [step.name, all[i]!])),
    );
    this.validity = computed(
      this.steps.map((step) => step.valid),
      (...all): Record<string, boolean> => Object.fromEntries(this.steps.map((step, i) => [step.name, all[i]!])),
    );

    // The steps from the current one onward, following whichever route the answers
    // lead to. Only the last step has nothing after it.
    this.projectedPath = computed([this.trail], (trail) => {
      const path = [trail[trail.length - 1]!];
      for (let step = this.stepAfter(path[0]!); step; step = this.stepAfter(step.name)) path.push(step.name);
      return path;
    });

    // Steps already passed are "completed". The current step and the ones the answers
    // lead to are shown too, and nothing else.
    this.indicatorItems = computed([this.trail, this.projectedPath], (trail, ahead): IndicatorItem[] => [
      ...trail.slice(0, -1).map((name): IndicatorItem => ({ name, status: "completed" })),
      ...ahead.map((name, i): IndicatorItem => ({ name, status: i === 0 ? "current" : "upcoming" })),
    ]);

    this.isLastStep = computed(this.projectedPath, (path) => path.length === 1);

    // Next is enabled only while every field of the step on screen is valid.
    this.canAdvance = computed([this.currentName, this.validity], (current, validity) => validity[current] === true);

    // The values of the steps the user actually went through, in the order they went.
    this.visitedValues = computed([this.trail, this.allValues], (trail, all): AllValues =>
      Object.fromEntries(trail.filter((name) => !this.stepNamed(name)!.isSummary).map((name) => [name, all[name]!])),
    );

    this.buildChrome();
    this.bindView();
  }

  next(): void {
    if (!this.canAdvance.get()) return;
    const [, upcoming] = this.projectedPath.get();
    if (upcoming === undefined) {
      this.submit();
      return;
    }
    this.moveTo([...this.trail.get(), upcoming], "forward");
  }

  previous(): void {
    const trail = this.trail.get();
    if (trail.length < 2) return;
    this.goTo(trail[trail.length - 2]!);
  }

  // Jumps back to a step already completed. Anything after it leaves the trail.
  goTo(name: string): void {
    const trail = this.trail.get();
    const index = trail.indexOf(name);
    if (index === -1 || index === trail.length - 1) return;
    this.moveTo(trail.slice(0, index + 1), "backward");
  }

  getStep(name: string): Step {
    const step = this.stepNamed(name);
    if (!step) throw new Error(`No step named "${name}"`);
    return step;
  }

  // Page order is the only rule so far.
  private stepAfter(name: string): Step | undefined {
    const index = this.steps.findIndex((step) => step.name === name);
    return this.steps[index + 1];
  }

  private stepNamed(name: string): Step | undefined {
    return this.steps.find((step) => step.name === name);
  }

  private submit(): void {
    const detail: WizardCompleteDetail = { values: this.visitedValues.get() };
    this.element.dispatchEvent(new CustomEvent("wizard-complete", { bubbles: true, detail }));
  }

  // The one place navigation state changes. "from" has to be read before the trail is
  // replaced, because afterwards the old step may no longer be in it.
  private moveTo(trail: string[], direction: Direction): void {
    const from = this.currentName.get();
    this.trail.set(trail);
    const detail: StepNavigateDetail = { from, to: this.currentName.get(), direction };
    this.element.dispatchEvent(new CustomEvent("wizard-step-navigate", { bubbles: true, detail }));
  }

  // Adds the things the page author did not write: header, indicator bar, buttons.
  private buildChrome(): void {
    this.element.classList.add("wizard");

    const header = document.createElement("div");
    header.className = "wizard-header";
    if (this.element.dataset.title) {
      const title = document.createElement("h1");
      title.className = "wizard-title";
      title.textContent = this.element.dataset.title;
      header.append(title);
    }
    if (this.element.dataset.description) {
      const description = document.createElement("p");
      description.className = "wizard-description";
      description.textContent = this.element.dataset.description;
      header.append(description);
    }

    const indicatorHost = document.createElement("div");
    indicatorHost.className = "wizard-indicator-host";
    indicatorHost.addEventListener("click", (event) => {
      const jump = (event.target as Element).closest<HTMLElement>("[data-step-name]");
      if (jump) this.goTo(jump.dataset.stepName!);
    });

    const nav = document.createElement("div");
    nav.className = "wizard-nav";
    this.previousButton.type = "button";
    this.previousButton.className = "wizard-button wizard-previous";
    this.previousButton.textContent = this.options.previousLabel;
    this.previousButton.addEventListener("click", () => this.previous());
    this.nextButton.type = "button";
    this.nextButton.className = "wizard-button wizard-next";
    this.nextButton.addEventListener("click", () => this.next());
    nav.append(this.previousButton, this.nextButton);

    for (const step of this.steps) {
      const title = document.createElement("h2");
      title.className = "wizard-step-title";
      title.textContent = step.name;
      step.element.prepend(title);
    }

    this.element.prepend(header, indicatorHost);
    this.element.append(nav);
  }

  // Each subscribe below is an effect: when its store changes, the page is updated to match.
  private bindView(): void {
    const indicatorHost = this.element.querySelector<HTMLElement>(".wizard-indicator-host")!;

    // The steps are shown and hidden, never rebuilt, so what the user typed (and any
    // chosen file) is still there when they come back.
    this.currentName.subscribe((current) => {
      for (const step of this.steps) step.element.hidden = step.name !== current;
      this.element.dataset.currentStep = current;
    });

    this.indicatorItems.subscribe((items) => renderIndicator(indicatorHost, items));

    this.trail.subscribe((trail) => {
      this.previousButton.disabled = trail.length < 2;
    });

    this.isLastStep.subscribe((last) => {
      this.nextButton.textContent = last ? this.options.submitLabel : this.options.nextLabel;
    });

    this.canAdvance.subscribe((can) => {
      this.nextButton.disabled = !can;
    });
  }
}
