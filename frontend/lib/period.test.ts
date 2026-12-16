import { describe, expect, it } from "vitest";
import {
  changeEnd,
  changeStart,
  latestPeriod,
  listMonths,
  periodToDates,
  shiftMonth,
} from "./period";

describe("period", () => {
  it("moves across years", () => {
    expect(shiftMonth("2025-01", -1)).toBe("2024-12");
    expect(shiftMonth("2024-12", 1)).toBe("2025-01");
    expect(listMonths("2024-11", "2025-02")).toEqual(["2024-11", "2024-12", "2025-01", "2025-02"]);
  });

  it("starts with the last 12 months, or everything when there is less", () => {
    expect(latestPeriod({ start: "2021-01", end: "2025-12" })).toEqual({
      start: "2025-01",
      end: "2025-12",
    });
    expect(latestPeriod({ start: "2025-06", end: "2025-12" }).start).toBe("2025-06");
  });

  it("never goes below 12 months", () => {
    const period = { start: "2023-01", end: "2024-06" };
    expect(changeStart(period, "2022-03")).toEqual({ start: "2022-03", end: "2024-06" });
    expect(changeStart(period, "2024-02")).toEqual({ start: "2024-02", end: "2025-01" });
    expect(changeEnd(period, "2025-12")).toEqual({ start: "2023-01", end: "2025-12" });
    expect(changeEnd(period, "2023-06")).toEqual({ start: "2022-07", end: "2023-06" });
  });

  it("converts months to first and last day", () => {
    expect(periodToDates({ start: "2023-03", end: "2024-02" })).toEqual({
      from: "2023-03-01",
      to: "2024-02-29",
    });
  });
});
