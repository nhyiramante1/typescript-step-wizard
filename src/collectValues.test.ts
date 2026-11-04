import { describe, expect, it } from "vitest";
import { collectValues } from "./collectValues";
import { chooseFiles, click, field, mount, type } from "./testUtils";

describe("collectValues", () => {
  it("gives a text input's string", () => {
    const root = mount(`<div id="root"><input name="first" value="Ada"></div>`);
    expect(collectValues(root)).toEqual({ first: "Ada" });
  });

  it("gives a boolean for a checkbox, true only while it is checked", () => {
    const root = mount(`<div id="root"><input type="checkbox" name="news"></div>`);
    expect(collectValues(root)).toEqual({ news: false });
    click(field(root, "news"));
    expect(collectValues(root)).toEqual({ news: true });
  });

  it("gives a number for a number input", () => {
    const root = mount(`<div id="root"><input type="number" name="age" value="42"></div>`);
    expect(collectValues(root).age).toBe(42);
  });

  it("gives NaN for an empty number input", () => {
    const root = mount(`<div id="root"><input type="number" name="age"></div>`);
    expect(collectValues(root).age).toBeNaN();
  });

  it("gives the checked value of a radio group", () => {
    const root = mount(`<div id="root">
      <input type="radio" name="kind" value="individual">
      <input type="radio" name="kind" value="business" checked>
    </div>`);
    expect(collectValues(root)).toEqual({ kind: "business" });
  });

  it("finds the checked radio even when it comes before unchecked ones", () => {
    const root = mount(`<div id="root">
      <input type="radio" name="kind" value="individual" checked>
      <input type="radio" name="kind" value="business">
    </div>`);
    expect(collectValues(root)).toEqual({ kind: "individual" });
  });

  it("gives an empty string for a radio group with nothing checked", () => {
    const root = mount(`<div id="root">
      <input type="radio" name="kind" value="individual">
      <input type="radio" name="kind" value="business">
    </div>`);
    expect(collectValues(root)).toEqual({ kind: "" });
  });

  it("gives File[] for a file input", () => {
    const root = mount(`<div id="root"><input type="file" name="resume"></div>`);
    expect(collectValues(root).resume).toEqual([]);

    const file = new File(["hello"], "cv.txt");
    chooseFiles(field(root, "resume"), [file]);
    expect(collectValues(root).resume).toEqual([file]);
  });

  it("gives the string value of a select and a textarea", () => {
    const root = mount(`<div id="root">
      <select name="plan"><option value="free">Free</option><option value="pro" selected>Pro</option></select>
      <textarea name="bio">hello</textarea>
    </div>`);
    expect(collectValues(root)).toEqual({ plan: "pro", bio: "hello" });
  });

  it("skips fields that have no name", () => {
    const root = mount(`<div id="root"><input value="ignored"><input name="kept" value="x"></div>`);
    expect(collectValues(root)).toEqual({ kept: "x" });
  });

  it("reads the current value after the user types", () => {
    const root = mount(`<div id="root"><input name="first"></div>`);
    type(field(root, "first"), "Grace");
    expect(collectValues(root)).toEqual({ first: "Grace" });
  });
});
