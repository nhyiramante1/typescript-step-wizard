import { describe, expect, it } from "vitest";
import { Wizard } from "./wizard";
import type { StepNavigateDetail, WizardCompleteDetail } from "./types";
import { button, chooseFiles, click, field, leave, mount, type } from "./testUtils";

// pattern stands in for minlength: browsers only apply minlength to text the user typed,
// and jsdom follows that rule, so setting .value in a test would never trip it.
const LINEAR = `
  <div id="root" data-title="Sign up" data-description="Tell us about you">
    <section class="wizard-step" data-name="Personal">
      <input name="firstName" required pattern=".{2,}">
    </section>
    <section class="wizard-step" data-name="Upload">
      <input type="file" name="resume">
      <input type="checkbox" name="news">
    </section>
    <section class="wizard-step" data-name="Confirmation" data-summary></section>
  </div>`;

const makeWizard = (html: string = LINEAR): { root: HTMLElement; wizard: Wizard } => {
  const root = mount(html);
  return { root, wizard: new Wizard(root) };
};

const section = (root: HTMLElement, name: string): HTMLElement =>
  root.querySelector<HTMLElement>(`section[data-name="${name}"]`)!;

const shownStep = (root: HTMLElement): string[] =>
  Array.from(root.querySelectorAll<HTMLElement>("section.wizard-step"))
    .filter((s) => !s.hidden)
    .map((s) => s.dataset.name!);

const fillFirstStep = (root: HTMLElement): void => type(field(root, "firstName"), "Ada");

describe("showing steps", () => {
  it("shows only the first step at the start", () => {
    const { root } = makeWizard();
    expect(shownStep(root)).toEqual(["Personal"]);
  });

  it("builds the header from data-title and data-description", () => {
    const { root } = makeWizard();
    expect(root.querySelector(".wizard-title")?.textContent).toBe("Sign up");
    expect(root.querySelector(".wizard-description")?.textContent).toBe("Tell us about you");
  });

  it("refuses a div with no steps", () => {
    const root = mount(`<div id="root"></div>`);
    expect(() => new Wizard(root)).toThrow();
  });
});

describe("Next and Previous", () => {
  it("moves forward one step at a time and back again", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    expect(shownStep(root)).toEqual(["Upload"]);
    button(root, "Next").click();
    expect(shownStep(root)).toEqual(["Confirmation"]);
    button(root, "Previous").click();
    expect(shownStep(root)).toEqual(["Upload"]);
  });

  it("disables Previous on the first step", () => {
    const { root } = makeWizard();
    expect(button(root, "Previous").disabled).toBe(true);
    fillFirstStep(root);
    button(root, "Next").click();
    expect(button(root, "Previous").disabled).toBe(false);
  });

  it("labels the button on the last step Submit", () => {
    const { root } = makeWizard();
    expect(button(root, "Next")).toBeTruthy();
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Next").click();
    expect(button(root, "Submit")).toBeTruthy();
    expect(Array.from(root.querySelectorAll("button")).some((b) => b.textContent === "Next")).toBe(false);
  });

  it("uses custom button labels when given", () => {
    const root = mount(LINEAR);
    new Wizard(root, { nextLabel: "Continue", previousLabel: "Back" });
    expect(button(root, "Continue")).toBeTruthy();
    expect(button(root, "Back")).toBeTruthy();
  });
});

describe("the Next gate", () => {
  it("disables Next until every field in the current step is valid", () => {
    const { root } = makeWizard();
    expect(button(root, "Next").disabled).toBe(true);
    type(field(root, "firstName"), "A");
    expect(button(root, "Next").disabled).toBe(true);
    type(field(root, "firstName"), "Ada");
    expect(button(root, "Next").disabled).toBe(false);
  });

  it("does not advance if next() is called while the step is invalid", () => {
    const { root, wizard } = makeWizard();
    wizard.next();
    expect(shownStep(root)).toEqual(["Personal"]);
  });

  it("gates each step on its own fields, not the whole wizard", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    expect(button(root, "Next").disabled).toBe(false);
  });
});

describe("values survive navigation", () => {
  it("keeps typed text after going forward and back", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Previous").click();
    expect(field(root, "firstName").value).toBe("Ada");
  });

  it("keeps a chosen file and a checked box", () => {
    const { root, wizard } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();

    const file = new File(["x"], "cv.txt");
    chooseFiles(field(root, "resume"), [file]);
    click(field(root, "news"));

    button(root, "Next").click();
    button(root, "Previous").click();

    expect(field(root, "resume").files).toEqual([file]);
    expect(field(root, "news").checked).toBe(true);
    expect(wizard.getStep("Upload").values.get()).toEqual({ resume: [file], news: true });
  });

  it("does not rebuild the steps: the same elements stay in the page", () => {
    const { root } = makeWizard();
    const before = section(root, "Personal");
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Previous").click();
    expect(section(root, "Personal")).toBe(before);
  });
});

describe("the step indicator", () => {
  const labels = (root: HTMLElement): string[] =>
    Array.from(root.querySelectorAll(".wizard-step-indicator-label")).map((l) => l.textContent ?? "");
  const statusOf = (root: HTMLElement, name: string): string =>
    Array.from(root.querySelectorAll(".wizard-step-indicator-item")).find((i) => i.textContent?.includes(name))!.className;

  it("lists the steps and highlights the current one", () => {
    const { root } = makeWizard();
    expect(labels(root)).toEqual(["Personal", "Upload", "Confirmation"]);
    expect(statusOf(root, "Personal")).toContain("current");
    expect(statusOf(root, "Upload")).toContain("upcoming");
  });

  it("marks steps already passed as completed", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    expect(statusOf(root, "Personal")).toContain("completed");
    expect(statusOf(root, "Upload")).toContain("current");
  });

  it("jumps back when a completed step is clicked", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Next").click();
    root.querySelector<HTMLElement>('[data-step-name="Personal"]')!.click();
    expect(shownStep(root)).toEqual(["Personal"]);
    expect(statusOf(root, "Upload")).toContain("upcoming");
  });

  it("makes only completed steps clickable", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    const clickable = Array.from(root.querySelectorAll<HTMLElement>("[data-step-name]")).map((b) => b.dataset.stepName);
    expect(clickable).toEqual(["Personal"]);
  });
});

describe("events", () => {
  const listen = (root: HTMLElement): StepNavigateDetail[] => {
    const seen: StepNavigateDetail[] = [];
    root.addEventListener("wizard-step-navigate", (event) => seen.push(event.detail));
    return seen;
  };

  it("fires wizard-step-navigate with from, to and direction", () => {
    const { root } = makeWizard();
    const seen = listen(root);
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Previous").click();
    expect(seen).toEqual([
      { from: "Personal", to: "Upload", direction: "forward" },
      { from: "Upload", to: "Personal", direction: "backward" },
    ]);
  });

  it("reports a jump back from the indicator as backward", () => {
    const { root } = makeWizard();
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Next").click();
    const seen = listen(root);
    root.querySelector<HTMLElement>('[data-step-name="Personal"]')!.click();
    expect(seen).toEqual([{ from: "Confirmation", to: "Personal", direction: "backward" }]);
  });

  it("bubbles, so a listener on document hears it", () => {
    const { root } = makeWizard();
    let heard = 0;
    document.addEventListener("wizard-step-navigate", () => heard++, { once: true });
    fillFirstStep(root);
    button(root, "Next").click();
    expect(heard).toBe(1);
  });

  it("fires nothing for a blocked Next", () => {
    const { root } = makeWizard();
    const seen = listen(root);
    button(root, "Next").click();
    expect(seen).toEqual([]);
  });
});

describe("wizard-complete", () => {
  it("fires on Submit with every step's values keyed by step name", () => {
    const { root } = makeWizard();
    const completes: WizardCompleteDetail[] = [];
    root.addEventListener("wizard-complete", (event) => completes.push(event.detail));

    fillFirstStep(root);
    button(root, "Next").click();
    const file = new File(["x"], "cv.txt");
    chooseFiles(field(root, "resume"), [file]);
    click(field(root, "news"));
    button(root, "Next").click();
    expect(completes).toEqual([]);

    button(root, "Submit").click();
    expect(completes).toEqual([
      { values: { Personal: { firstName: "Ada" }, Upload: { resume: [file], news: true } } },
    ]);
  });

  it("does not include the summary step, which has no fields of its own", () => {
    const { root } = makeWizard();
    const completes: WizardCompleteDetail[] = [];
    root.addEventListener("wizard-complete", (event) => completes.push(event.detail));
    fillFirstStep(root);
    button(root, "Next").click();
    button(root, "Next").click();
    button(root, "Submit").click();
    expect(Object.keys(completes[0]!.values)).toEqual(["Personal", "Upload"]);
  });

  it("does not fire while the last step is invalid", () => {
    const root = mount(`
      <div id="root">
        <section class="wizard-step" data-name="Only"><input name="a" required></section>
      </div>`);
    new Wizard(root);
    let fired = false;
    root.addEventListener("wizard-complete", () => (fired = true));
    button(root, "Submit").click();
    expect(fired).toBe(false);
    leave(field(root, "a"));
    type(field(root, "a"), "x");
    button(root, "Submit").click();
    expect(fired).toBe(true);
  });
});
