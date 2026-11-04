import { describe, expect, it } from "vitest";
import { Step } from "./step";
import { click, field, leave, mount, type } from "./testUtils";

const makeStep = (inner: string): { root: HTMLElement; step: Step } => {
  const root = mount(`<div id="root"><section class="wizard-step" data-name="Info">${inner}</section></div>`);
  return { root, step: new Step(root.querySelector("section")!, 0) };
};

const errorText = (root: HTMLElement): string[] =>
  Array.from(root.querySelectorAll(".wizard-error")).map((e) => e.textContent ?? "");

describe("Step state", () => {
  it("keeps the step's values in an atom that follows the fields", () => {
    const { root, step } = makeStep(`<input name="first" value="Ada">`);
    expect(step.values.get()).toEqual({ first: "Ada" });
    type(field(root, "first"), "Grace");
    expect(step.values.get()).toEqual({ first: "Grace" });
  });

  it("takes its name from data-name and falls back to its position", () => {
    const root = mount(`<div id="root"><section data-name="Info"></section><section></section></div>`);
    const [first, second] = Array.from(root.querySelectorAll("section"));
    expect(new Step(first!, 0).name).toBe("Info");
    expect(new Step(second!, 1).name).toBe("Step 2");
  });
});

describe("validity", () => {
  it("is invalid while a required field is empty and valid once it is filled", () => {
    const { root, step } = makeStep(`<input name="first" required>`);
    expect(step.valid.get()).toBe(false);
    type(field(root, "first"), "Ada");
    expect(step.valid.get()).toBe(true);
  });

  it("uses the browser's own rules, such as pattern and number ranges", () => {
    const { root, step } = makeStep(`
      <input name="code" pattern="[A-Z]{3}">
      <input type="number" name="age" min="18" max="120">`);
    type(field(root, "code"), "abc");
    expect(step.valid.get()).toBe(false);
    type(field(root, "code"), "ABC");
    expect(step.valid.get()).toBe(true);

    type(field(root, "age"), "5");
    expect(step.valid.get()).toBe(false);
    type(field(root, "age"), "30");
    expect(step.valid.get()).toBe(true);
  });

  it("treats a required checkbox as invalid until it is checked", () => {
    const { root, step } = makeStep(`<input type="checkbox" name="terms" required>`);
    expect(step.valid.get()).toBe(false);
    click(field(root, "terms"));
    expect(step.valid.get()).toBe(true);
  });

  it("treats a required radio group as invalid until one option is chosen", () => {
    const { root, step } = makeStep(`
      <input type="radio" name="kind" value="a" required>
      <input type="radio" name="kind" value="b">`);
    expect(step.valid.get()).toBe(false);
    click(root.querySelector('[value="b"]')!);
    expect(step.valid.get()).toBe(true);
  });

  it("is valid when the step has no fields at all", () => {
    const { step } = makeStep(``);
    expect(step.valid.get()).toBe(true);
  });
});

describe("inline error messages", () => {
  it("shows nothing on a form the user has not touched", () => {
    const { root } = makeStep(`<label>First <input name="first" required></label>`);
    expect(errorText(root)).toEqual([]);
    expect(field(root, "first").classList.contains("wizard-invalid")).toBe(false);
  });

  it("shows a message and a red border after the user leaves an invalid field", () => {
    const { root } = makeStep(`<label>First <input name="first" required></label>`);
    leave(field(root, "first"));
    expect(errorText(root)).toHaveLength(1);
    expect(field(root, "first").classList.contains("wizard-invalid")).toBe(true);
    expect(field(root, "first").getAttribute("aria-invalid")).toBe("true");
  });

  it("puts the message below the field's label", () => {
    const { root } = makeStep(`<label>First <input name="first" required></label>`);
    leave(field(root, "first"));
    const label = root.querySelector("label")!;
    expect(label.nextElementSibling?.classList.contains("wizard-error")).toBe(true);
  });

  it("removes the message and the border when the value becomes valid", () => {
    const { root } = makeStep(`<label>First <input name="first" required></label>`);
    leave(field(root, "first"));
    type(field(root, "first"), "Ada");
    expect(errorText(root)).toEqual([]);
    expect(field(root, "first").classList.contains("wizard-invalid")).toBe(false);
    expect(field(root, "first").hasAttribute("aria-invalid")).toBe(false);
  });

  it("brings the message back if the value turns invalid again", () => {
    const { root } = makeStep(`<label>First <input name="first" required></label>`);
    leave(field(root, "first"));
    type(field(root, "first"), "Ada");
    type(field(root, "first"), "");
    expect(errorText(root)).toHaveLength(1);
  });

  it("does not show a message for a field that is valid when left", () => {
    const { root } = makeStep(`<label>First <input name="first" required value="Ada"></label>`);
    leave(field(root, "first"));
    expect(errorText(root)).toEqual([]);
  });

  it("only shows messages for fields the user has left", () => {
    const { root } = makeStep(`
      <label>First <input name="first" required></label>
      <label>Last <input name="last" required></label>`);
    leave(field(root, "first"));
    expect(errorText(root)).toHaveLength(1);
  });

  it("shows one message below the whole fieldset for a radio group", () => {
    const { root } = makeStep(`
      <fieldset>
        <label><input type="radio" name="kind" value="a" required> A</label>
        <label><input type="radio" name="kind" value="b"> B</label>
      </fieldset>`);
    leave(root.querySelector('[value="a"]')!);
    expect(errorText(root)).toHaveLength(1);
    expect(root.querySelector("fieldset")!.nextElementSibling?.classList.contains("wizard-error")).toBe(true);
  });
});

describe("custom messages", () => {
  it("shows data-error-message instead of the browser's wording", () => {
    const { root } = makeStep(`
      <label>Code <input name="code" pattern="[A-Z]{3}" data-error-message="Use three capital letters."></label>`);
    type(field(root, "code"), "abc");
    leave(field(root, "code"));
    expect(errorText(root)).toEqual(["Use three capital letters."]);
  });
});

describe("custom validators", () => {
  const passwords = `
    <label>Password <input name="password"></label>
    <label>Confirm <input name="confirm"></label>`;

  it("marks the step invalid when the rule fails and valid when it passes", () => {
    const { root, step } = makeStep(passwords);
    step.setFieldValidator("confirm", (value, values) => value === values.password, "Passwords must match.");
    type(field(root, "password"), "secret");
    type(field(root, "confirm"), "other");
    expect(step.valid.get()).toBe(false);
    type(field(root, "confirm"), "secret");
    expect(step.valid.get()).toBe(true);
  });

  it("shows the message given to setFieldValidator", () => {
    const { root, step } = makeStep(passwords);
    step.setFieldValidator("confirm", (value, values) => value === values.password, "Passwords must match.");
    type(field(root, "password"), "secret");
    type(field(root, "confirm"), "other");
    leave(field(root, "confirm"));
    expect(errorText(root)).toEqual(["Passwords must match."]);
  });

  it("checks again when the other field changes", () => {
    const { root, step } = makeStep(passwords);
    step.setFieldValidator("confirm", (value, values) => value === values.password, "Passwords must match.");
    type(field(root, "password"), "secret");
    type(field(root, "confirm"), "secret");
    expect(step.valid.get()).toBe(true);
    type(field(root, "password"), "changed");
    expect(step.valid.get()).toBe(false);
  });

  it("lets the browser's rules win, so a required rule is not hidden by the custom one", () => {
    const { root, step } = makeStep(`<label>Confirm <input name="confirm" required data-error-message="Re-enter it."></label>`);
    step.setFieldValidator("confirm", () => false, "Passwords must match.");
    leave(field(root, "confirm"));
    expect(errorText(root)).toEqual(["Re-enter it."]);
  });
});
