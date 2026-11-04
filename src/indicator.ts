import type { IndicatorItem } from "./types";

// Draws the bar of steps. The Wizard calls this again whenever the items change, which
// is cheap because only this bar is rebuilt, never the steps (so typed values survive).
export const renderIndicator = (host: HTMLElement, items: readonly IndicatorItem[]): void => {
  const list = document.createElement("ol");
  list.className = "wizard-step-indicator";

  items.forEach((item, index) => {
    const entry = document.createElement("li");
    entry.className = `wizard-step-indicator-item ${item.status}`;
    if (item.status === "current") entry.setAttribute("aria-current", "step");

    const circle = document.createElement("span");
    circle.className = "wizard-step-indicator-circle";
    circle.textContent = String(index + 1);

    const label = document.createElement("span");
    label.className = "wizard-step-indicator-label";
    label.textContent = item.name;

    // Only a completed step can be clicked, so only a completed step is a button.
    if (item.status === "completed") {
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "wizard-step-indicator-jump";
      jump.dataset.stepName = item.name;
      jump.append(circle, label);
      entry.append(jump);
    } else {
      entry.append(circle, label);
    }

    list.append(entry);
  });

  host.replaceChildren(list);
};
