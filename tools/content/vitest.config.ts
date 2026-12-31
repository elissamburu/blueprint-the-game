// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import base from "@blueprint/config/vitest";
import { defineConfig, mergeConfig } from "vitest/config";

export default mergeConfig(
  base,
  defineConfig({
    test: {
      // The CLI tests copy a workspace and validate or build it for real, some against a git base.
      // On the Windows runner of the CI, with turbo running every package's suite in parallel,
      // that takes 5–8 s: the 5 s default times out now and then.
      testTimeout: 30_000,
    },
  }),
);
