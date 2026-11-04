# Wizard

A small framework for multi-step wizards (sign-up forms, checkout flows, onboarding), written in vanilla TypeScript and built with Vite. You write plain HTML. One line of code turns it into a wizard with a step indicator, validation, branching and a confirmation screen.

There are no UI frameworks and no custom elements. State lives in [nanostores](https://github.com/nanostores/nanostores), and validation is the browser's own Constraint Validation API.

## Run it

```
npm install
npm run dev        # the demo, at the address Vite prints
npm test           # Vitest with jsdom
npm run typecheck  # tsc, strict mode
npm run build      # typecheck, then a production build in dist/
```

## Use it

Describe the wizard in HTML. Each step is a `<section class="wizard-step">` directly inside the wizard's `<div>`:

```html
<div id="wizard" data-title="User Registration" data-description="Create an account">
  <section class="wizard-step" data-name="Personal Info">
    <label>
      First Name
      <input name="firstName" required minlength="2" />
    </label>
  </section>

  <section class="wizard-step" data-name="Confirmation" data-summary></section>
</div>
```

Then create the wizard:

```ts
import "./style.css";
import { Wizard } from "./wizard";

const wizard = new Wizard(document.querySelector<HTMLElement>("#wizard")!);
```

`style.css` is the demo's stylesheet. Use it as it is, or style the class names listed at the end of this file yourself.

### Attributes

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-title`, `data-description` | the wizard div | Heading text above the step indicator. Both are optional. |
| `data-name` | a step | The step's name. It is the label in the indicator and the key in the results. Defaults to `Step 1`, `Step 2`, and so on. |
| `data-next` | a step | The name of the step that comes after this one. See branching below. |
| `data-summary` | a step | This step lists the answers from the steps the user visited. |
| `data-error-message` | a field | The message shown when this field is invalid. |

Every field you want collected needs a `name`. A field without one is ignored.

### Options

```ts
new Wizard(element, { nextLabel: "Continue", previousLabel: "Back", submitLabel: "Finish" });
```

All three are optional. The defaults are "Next", "Previous" and "Submit".

## What the wizard does

- Shows one step at a time. Steps are hidden and shown, never rebuilt, so what the user typed (and a chosen file) is still there when they come back.
- Shows a bar of steps at the top. The current step is highlighted, finished steps are marked, and clicking a finished step jumps back to it.
- Disables Next until every field in the current step is valid. On the last step the button reads Submit.

## Values

Each step's values are collected by field type:

| Field | Value |
| --- | --- |
| checkbox | `boolean` |
| number input | `number` (`NaN` while the box is empty) |
| radio group | the checked radio's value, or `""` if none is checked |
| file input | `File[]` |
| anything else | the string value |

A step's values live in `step.values`, an atom. `wizard.allValues` is a computed store holding every step's values keyed by step name, and `wizard.visitedValues` holds only the steps the user passed through.

## Events

Both events bubble, so you can listen on the wizard element or anywhere above it.

```ts
wizard.element.addEventListener("wizard-step-navigate", (event) => {
  const { from, to, direction } = event.detail; // direction is "forward" or "backward"
});

wizard.element.addEventListener("wizard-complete", (event) => {
  console.log(event.detail.values); // { "Personal Info": { firstName: "Ada" }, ... }
});
```

`wizard-complete` fires when Submit is clicked. Its `detail.values` holds the values of the steps the user visited, keyed by step name. Steps on a branch that was not taken are left out, and so is the summary step.

## Validation

Put the browser's attributes on the fields (`required`, `minlength`, `pattern`, `min`, `max`, `type="email"`). The wizard asks the browser whether each field is valid.

Errors appear only after the user leaves a field. An invalid field then gets a red border and a message below it, and both go away as soon as the value is valid. A form the user has not touched shows nothing. The message is the browser's wording, unless the field has a `data-error-message`.

For a rule HTML cannot express, register a validator on the step:

```ts
wizard
  .getStep("Account Setup")
  .setFieldValidator("confirmPassword", (value, values) => value === values.password, "Passwords must match.");
```

The function gets the field's value and all of the step's values, and returns `true` when the field is valid. It runs only after the browser's own checks pass, so a `required` message is never hidden by a custom one.

If a field has a rule that the user cannot see, say so on the page. The demo lists the password rules above the field before anyone types.

## Branching

A step can lead to different steps depending on an answer. After a step, the next step is chosen by the first of these rules that names an existing step:

1. A function registered with `wizard.onNextStep(fromStep, fn)`. It receives that step's values and every step's values, and returns the name of the next step. Returning nothing passes the decision to the next rule.
2. The step's `data-next` attribute.
3. The next step in page order.

```ts
wizard.onNextStep("Account Type", (values) => (values.accountType === "business" ? "Business Details" : undefined));
```

A path never revisits a step the user has already been to, so a rule that points backwards cannot cause a loop.

The step indicator always shows the steps visited so far, the current one, and the steps the current answers lead to, and nothing else. Change an answer and the indicator changes at once, before anyone clicks Next.

## The confirmation step

A step marked `data-summary` lists the visited steps' answers grouped by step, labelled from the field names ("firstName" becomes "First name"). The branch that was not taken is left out. Password fields show `********`. The list is drawn from the same atoms as the results, so what is on the screen is what will be submitted.

## Structure

| File | Job |
| --- | --- |
| `src/types.ts` | The value types and the event detail interfaces |
| `src/collectValues.ts` | Reads a step's fields into a values object |
| `src/step.ts` | One step: values, validity, touched fields and inline errors, as atoms |
| `src/wizard.ts` | Navigation, branching, the Next gate, events |
| `src/indicator.ts` | Draws the step indicator |
| `src/summary.ts` | Formats and draws the confirmation list |
| `src/main.ts`, `index.html` | The demo |

The wizard keeps one atom of its own: `trail`, the names of the steps visited. The current step, the projected path, the indicator items, whether Next is allowed, the Submit label and the summary are all computed from it and the steps' atoms.

## CSS class names

`wizard`, `wizard-header`, `wizard-title`, `wizard-description`, `wizard-indicator-host`, `wizard-step-indicator`, `wizard-step-indicator-item` (with `current`, `completed` or `upcoming`), `wizard-step-indicator-circle`, `wizard-step-indicator-label`, `wizard-step-indicator-jump`, `wizard-step`, `wizard-step-title`, `wizard-invalid` (on a field), `wizard-error`, `wizard-entries`, `wizard-summary-group`, `wizard-summary-title`, `wizard-nav`, `wizard-button`, `wizard-previous`, `wizard-next`.

## Tests

`npm test` runs the Vitest suite in jsdom. It covers value collection for every field type, validation and inline errors, navigation and the Next gate, values surviving navigation, both events and the `wizard-complete` payload, each of the three branching rules and their order, the indicator following the projected path, and the summary skipping the branch not taken.

## What I learned by studying the code
