import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // jsdom gives the tests a fake browser DOM, so they can build steps and click buttons.
    environment: "jsdom",
  },
});
