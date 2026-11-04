import type { FieldValue, StepValues } from "./types";

export type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// Only fields with a name take part. Without a name there is no key to store the value under.
const FIELD_SELECTOR = "input[name], select[name], textarea[name]";

// Array.from because querySelectorAll returns a NodeList, which is not an array and
// (with this tsconfig) cannot be used in a for...of loop.
export const listFields = (step: HTMLElement): Field[] =>
  Array.from(step.querySelectorAll<Field>(FIELD_SELECTOR));

const readField = (field: Field): FieldValue => {
  // instanceof narrows the type so .checked, .valueAsNumber and .files are known to exist.
  if (field instanceof HTMLInputElement) {
    if (field.type === "checkbox") return field.checked;
    // valueAsNumber lets the browser do the parsing. It is NaN when the box is empty.
    if (field.type === "number") return field.valueAsNumber;
    // files is a FileList, which is not an array, so copy it into one.
    if (field.type === "file") return Array.from(field.files ?? []);
  }
  return field.value;
};

export const collectValues = (step: HTMLElement): StepValues => {
  const values: StepValues = {};

  for (const field of listFields(step)) {
    // A radio group is several inputs sharing one name, so the loop visits each of them.
    // A checked radio writes its value. An unchecked one only writes "" if the group has
    // no entry yet, so it can never overwrite a checked radio that came earlier.
    if (field instanceof HTMLInputElement && field.type === "radio") {
      if (field.checked) values[field.name] = field.value;
      else if (!(field.name in values)) values[field.name] = "";
      continue;
    }
    values[field.name] = readField(field);
  }

  return values;
};
