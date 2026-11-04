import "./style.css";
import { Wizard } from "./wizard";

const root = document.querySelector<HTMLElement>("#wizard")!;
const output = document.querySelector<HTMLElement>("#output")!;

const wizard = new Wizard(root);

// Rule 1 for choosing the next step: a function. Businesses go to Business Details.
// For anyone else the function returns nothing, so the data-next attribute and then
// page order decide (Personal Information is next in the page).
wizard.onNextStep("Account Type", (values) => (values.accountType === "business" ? "Business Details" : undefined));

// A rule HTML cannot express: the second password must equal the first.
wizard
  .getStep("Account Setup")
  .setFieldValidator("confirmPassword", (value, values) => value === values.password, "The passwords do not match.");

// JSON.stringify turns a File into {}, so show its name instead, and hide passwords.
const replacer = (key: string, value: unknown): unknown => {
  if (value instanceof File) return value.name;
  if (key === "password" || key === "confirmPassword") return "********";
  return value;
};

const show = (eventName: string, detail: unknown): void => {
  output.textContent = `${eventName}\n${JSON.stringify(detail, replacer, 2)}`;
};

root.addEventListener("wizard-step-navigate", (event) => show("wizard-step-navigate", event.detail));
root.addEventListener("wizard-complete", (event) => show("wizard-complete", event.detail));
