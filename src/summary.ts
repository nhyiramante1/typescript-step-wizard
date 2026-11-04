import type { FieldValue, SummaryGroup } from "./types";

// "firstName" -> "First name". The capital letter in camelCase marks where a new word starts.
export const humanize = (name: string): string => {
  const spaced = name.replace(/([A-Z])/g, " $1").toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

export const formatValue = (value: FieldValue): string => {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  // An empty number box is NaN (see collectValues). Show it as empty, not as "NaN".
  if (typeof value === "number") return Number.isNaN(value) ? "" : String(value);
  if (typeof value === "string") return value;
  return value.map((file) => file.name).join(", ");
};

// Draws the groups into the summary step's list. Called again whenever the answers change.
export const renderSummary = (container: HTMLElement, groups: readonly SummaryGroup[]): void => {
  const nodes = groups.map((group) => {
    const wrapper = document.createElement("div");
    wrapper.className = "wizard-summary-group";

    const title = document.createElement("h3");
    title.className = "wizard-summary-title";
    title.textContent = group.title;

    const list = document.createElement("dl");
    for (const entry of group.entries) {
      const term = document.createElement("dt");
      term.textContent = entry.label;
      const detail = document.createElement("dd");
      detail.textContent = entry.text === "" ? "Not provided" : entry.text;
      list.append(term, detail);
    }

    wrapper.append(title, list);
    return wrapper;
  });

  container.replaceChildren(...nodes);
};
