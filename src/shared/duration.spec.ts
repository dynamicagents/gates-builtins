import { describe, expect, it } from "vitest";
import { duration } from "./duration.js";

describe("duration", () => {
  it.each([
    [1, "1 second"],
    [45, "45 seconds"],
    [60, "1 minute"],
    [90, "90 seconds"],
    [5400, "90 minutes"],
    [3600, "1 hour"],
    [7200, "2 hours"],
    [86_400, "1 day"],
    [129_600, "36 hours"]
  ])("says %d seconds as %s", (seconds, words) => {
    expect(duration(seconds)).toBe(words);
  });
});
