// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import base from "@blueprint/config/vitest";
import { defineConfig, mergeConfig } from "vitest/config";

// The pipeline is tested with a fake LlmProvider: no test calls a real API (ADR-0031).
export default mergeConfig(
  base,
  defineConfig({
    test: {
      coverage: {
        enabled: true,
        provider: "v8",
        include: ["src/**/*.ts"],
        exclude: ["src/**/*.test.ts", "src/**/*.d.ts", "src/testing/**"],
        reporter: ["text-summary", "text"],
        thresholds: { lines: 90 },
      },
    },
  }),
);
