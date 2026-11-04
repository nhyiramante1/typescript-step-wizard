// Helpers shared by the test files. They mimic what a user does to a page.

// Puts the markup in the document and returns the element with id "root".
export const mount = (html: string): HTMLElement => {
  document.body.innerHTML = html;
  return document.querySelector<HTMLElement>("#root")!;
};

export const field = (root: HTMLElement, name: string): HTMLInputElement =>
  root.querySelector<HTMLInputElement>(`[name="${name}"]`)!;

// Sets the value and fires "input", the way typing does.
export const type = (input: HTMLInputElement | HTMLSelectElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

// Clicking a checkbox or radio toggles it and fires the input and change events itself.
export const click = (input: HTMLElement): void => input.click();

// jsdom cannot open a file picker, so the files property is replaced with a fixed list.
export const chooseFiles = (input: HTMLInputElement, files: File[]): void => {
  Object.defineProperty(input, "files", { value: files, configurable: true });
  input.dispatchEvent(new Event("change", { bubbles: true }));
};

// focusout is what "leaving a field" is. It bubbles, so one listener on a step can see it.
export const leave = (input: HTMLElement): void => {
  input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
};

export const button = (root: HTMLElement, label: string): HTMLButtonElement => {
  const found = Array.from(root.querySelectorAll("button")).find((b) => b.textContent === label);
  if (!found) throw new Error(`No button labelled "${label}"`);
  return found;
};
