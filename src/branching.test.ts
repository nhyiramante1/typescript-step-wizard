import { describe, expect, it } from "vitest";
import { Wizard } from "./wizard";
import type { WizardCompleteDetail } from "./types";
import { button, click, field, mount, type } from "./testUtils";

// The same shape as the demo: individuals and businesses take different middle steps,
// then both continue to Account Setup and the confirmation.
const BRANCHING = `
  <div id="root">
    <section class="wizard-step" data-name="Account Type">
      <input type="radio" name="accountType" value="individual" checked>
      <input type="radio" name="accountType" value="business">
    </section>
    <section class="wizard-step" data-name="Personal" data-next="Account Setup">
      <input name="firstName" required>
    </section>
    <section class="wizard-step" data-name="Business">
      <input name="companyName" required>
    </section>
    <section class="wizard-step" data-name="Account Setup">
      <input type="password" name="password" required>
      <input type="checkbox" name="terms">
    </section>
    <section class="wizard-step" data-name="Confirmation" data-summary></section>
  </div>`;

// Registers the rule the demo uses: the radio decides, in code.
const makeBranching = (): { root: HTMLElement; wizard: Wizard } => {
  const root = mount(BRANCHING);
  const wizard = new Wizard(root);
  wizard.onNextStep("Account Type", (values) => (values.accountType === "business" ? "Business" : "Personal"));
  return { root, wizard };
};

const shownStep = (root: HTMLElement): string =>
  root.querySelector<HTMLElement>("section.wizard-step:not([hidden])")!.dataset.name!;

const indicatorNames = (root: HTMLElement): string[] =>
  Array.from(root.querySelectorAll(".wizard-step-indicator-label")).map((l) => l.textContent ?? "");

const choose = (root: HTMLElement, value: string): void =>
  click(root.querySelector(`[name="accountType"][value="${value}"]`)!);

describe("rule 1: a function registered with onNextStep", () => {
  it("sends individuals to Personal and businesses to Business", () => {
    const { root } = makeBranching();
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Personal");

    const second = makeBranching();
    choose(second.root, "business");
    button(second.root, "Next").click();
    expect(shownStep(second.root)).toBe("Business");
  });

  it("is given the step's values and every step's values", () => {
    const root = mount(BRANCHING);
    const wizard = new Wizard(root);
    const seen: unknown[] = [];
    wizard.onNextStep("Account Type", (stepValues, allValues) => {
      seen.push(stepValues, Object.keys(allValues));
      return undefined;
    });
    expect(seen[0]).toEqual({ accountType: "individual" });
    expect(seen[1]).toEqual(["Account Type", "Personal", "Business", "Account Setup", "Confirmation"]);
  });

  it("wins over the step's data-next and over page order", () => {
    const root = mount(BRANCHING);
    const wizard = new Wizard(root);
    type(field(root, "firstName"), "Ada");
    wizard.onNextStep("Personal", () => "Confirmation");
    button(root, "Next").click();
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Confirmation");
  });

  it("falls through to the next rule when the function returns nothing", () => {
    const root = mount(BRANCHING);
    const wizard = new Wizard(root);
    wizard.onNextStep("Account Type", () => undefined);
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Personal");
  });

  it("falls through when the function names a step that does not exist", () => {
    const root = mount(BRANCHING);
    const wizard = new Wizard(root);
    wizard.onNextStep("Account Type", () => "Nowhere");
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Personal");
  });

  it("refuses to register for a step that does not exist", () => {
    const root = mount(BRANCHING);
    const wizard = new Wizard(root);
    expect(() => wizard.onNextStep("Nowhere", () => null)).toThrow();
  });
});

describe("rule 2: the data-next attribute", () => {
  it("skips the step that follows in the page", () => {
    const root = mount(BRANCHING);
    new Wizard(root);
    button(root, "Next").click();
    type(field(root, "firstName"), "Ada");
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Account Setup");
  });

  it("is ignored when it names a step that does not exist", () => {
    const root = mount(`
      <div id="root">
        <section class="wizard-step" data-name="A" data-next="Nowhere"></section>
        <section class="wizard-step" data-name="B"></section>
      </div>`);
    new Wizard(root);
    button(root, "Next").click();
    expect(shownStep(root)).toBe("B");
  });
});

describe("rule 3: page order", () => {
  it("is used when there is no function and no data-next", () => {
    const root = mount(BRANCHING);
    new Wizard(root);
    // Account Type has neither, so the step after it in the page is Personal.
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Personal");
  });

  it("follows the page through a step with no data-next", () => {
    const { root } = makeBranching();
    choose(root, "business");
    button(root, "Next").click();
    type(field(root, "companyName"), "Acme");
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Account Setup");
  });
});

describe("a rule that points backwards", () => {
  it("cannot make the wizard loop", () => {
    const root = mount(`
      <div id="root">
        <section class="wizard-step" data-name="A"></section>
        <section class="wizard-step" data-name="B" data-next="A"></section>
      </div>`);
    new Wizard(root);
    button(root, "Next").click();
    expect(indicatorNames(root)).toEqual(["A", "B"]);
    expect(button(root, "Submit")).toBeTruthy();
  });
});

describe("the live indicator", () => {
  it("shows the route the current answer leads to and nothing else", () => {
    const { root } = makeBranching();
    expect(indicatorNames(root)).toEqual(["Account Type", "Personal", "Account Setup", "Confirmation"]);
  });

  it("changes as soon as the choice changes, without clicking Next", () => {
    const { root } = makeBranching();
    choose(root, "business");
    expect(indicatorNames(root)).toEqual(["Account Type", "Business", "Account Setup", "Confirmation"]);
    choose(root, "individual");
    expect(indicatorNames(root)).toEqual(["Account Type", "Personal", "Account Setup", "Confirmation"]);
  });

  it("updates when a function is registered after the wizard was built", () => {
    const root = mount(BRANCHING);
    const wizard = new Wizard(root);
    click(root.querySelector('[value="business"]')!);
    expect(indicatorNames(root)).toContain("Personal");
    wizard.onNextStep("Account Type", (v) => (v.accountType === "business" ? "Business" : undefined));
    expect(indicatorNames(root)).toContain("Business");
  });

  it("keeps the steps already visited and projects the rest", () => {
    const { root } = makeBranching();
    choose(root, "business");
    button(root, "Next").click();
    expect(indicatorNames(root)).toEqual(["Account Type", "Business", "Account Setup", "Confirmation"]);
    const completed = Array.from(root.querySelectorAll(".wizard-step-indicator-item.completed"));
    expect(completed.map((c) => c.textContent)).toEqual(["1Account Type"]);
  });

  it("goes back to projecting from the clicked step after a jump", () => {
    const { root } = makeBranching();
    button(root, "Next").click();
    type(field(root, "firstName"), "Ada");
    button(root, "Next").click();
    root.querySelector<HTMLElement>('[data-step-name="Account Type"]')!.click();
    choose(root, "business");
    expect(indicatorNames(root)).toEqual(["Account Type", "Business", "Account Setup", "Confirmation"]);
  });
});

describe("the confirmation summary", () => {
  const finishIndividual = (root: HTMLElement): void => {
    button(root, "Next").click();
    type(field(root, "firstName"), "Ada");
    button(root, "Next").click();
    type(field(root, "password"), "Secret123");
    click(field(root, "terms"));
    button(root, "Next").click();
  };

  const groupTitles = (root: HTMLElement): string[] =>
    Array.from(root.querySelectorAll(".wizard-summary-title")).map((t) => t.textContent ?? "");

  it("lists the visited steps grouped by step, and leaves out the branch not taken", () => {
    const { root } = makeBranching();
    finishIndividual(root);
    expect(shownStep(root)).toBe("Confirmation");
    expect(groupTitles(root)).toEqual(["Account Type", "Personal", "Account Setup"]);
    expect(root.textContent).not.toContain("companyName");
    expect(root.textContent).not.toContain("Company name");
  });

  it("shows each answer under a readable label", () => {
    const { root } = makeBranching();
    finishIndividual(root);
    const rows = Array.from(root.querySelectorAll(".wizard-entries dt, .wizard-entries dd")).map((e) => e.textContent);
    expect(rows).toContain("First name");
    expect(rows).toContain("Ada");
    expect(rows).toContain("Terms");
    expect(rows).toContain("Yes");
  });

  it("never prints a password", () => {
    const { root } = makeBranching();
    finishIndividual(root);
    expect(root.querySelector(".wizard-entries")!.textContent).not.toContain("Secret123");
  });

  it("swaps the branch when the user goes back and chooses the other one", () => {
    const { root } = makeBranching();
    finishIndividual(root);
    root.querySelector<HTMLElement>('[data-step-name="Account Type"]')!.click();
    choose(root, "business");
    button(root, "Next").click();
    type(field(root, "companyName"), "Acme");
    button(root, "Next").click();
    button(root, "Next").click();
    expect(shownStep(root)).toBe("Confirmation");
    expect(groupTitles(root)).toEqual(["Account Type", "Business", "Account Setup"]);
    expect(root.querySelector(".wizard-entries")!.textContent).toContain("Acme");
    expect(root.querySelector(".wizard-entries")!.textContent).not.toContain("Ada");
  });

  it("is built from the atoms, so the data is on screen and in the store", () => {
    const { root, wizard } = makeBranching();
    finishIndividual(root);
    expect(wizard.visitedValues.get()["Personal"]).toEqual({ firstName: "Ada" });
    expect(root.querySelector(".wizard-entries")!.textContent).toContain("Ada");
  });
});

describe("wizard-complete on a branching wizard", () => {
  it("holds only the steps that were visited", () => {
    const { root } = makeBranching();
    const completes: WizardCompleteDetail[] = [];
    root.addEventListener("wizard-complete", (event) => completes.push(event.detail));

    button(root, "Next").click();
    type(field(root, "firstName"), "Ada");
    button(root, "Next").click();
    type(field(root, "password"), "Secret123");
    button(root, "Next").click();
    button(root, "Submit").click();

    expect(completes).toHaveLength(1);
    expect(Object.keys(completes[0]!.values)).toEqual(["Account Type", "Personal", "Account Setup"]);
    expect(completes[0]!.values["Account Setup"]).toEqual({ password: "Secret123", terms: false });
  });
});
