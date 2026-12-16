import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SalesPeriodPicker } from "./SalesPeriodPicker";

const available = { start: "2021-01", end: "2025-12" };

describe("SalesPeriodPicker", () => {
  it("only offers months that leave a full year", () => {
    render(
      <SalesPeriodPicker
        available={available}
        value={{ start: "2025-01", end: "2025-12" }}
        onChange={vi.fn()}
      />,
    );
    const from = screen.getByLabelText("Sales from") as HTMLSelectElement;
    const to = screen.getByLabelText("to") as HTMLSelectElement;
    expect([from.options[0].value, from.options[from.options.length - 1].value]).toEqual(["2021-01", "2025-01"]);
    expect([to.options[0].value, to.options[to.options.length - 1].value]).toEqual(["2021-12", "2025-12"]);
  });

  it("moves the other end when the period would be too short", () => {
    const onChange = vi.fn();
    render(
      <SalesPeriodPicker
        available={available}
        value={{ start: "2025-01", end: "2025-12" }}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByLabelText("to"), { target: { value: "2023-06" } });
    expect(onChange).toHaveBeenLastCalledWith({ start: "2022-07", end: "2023-06" });
    fireEvent.change(screen.getByLabelText("Sales from"), { target: { value: "2021-01" } });
    expect(onChange).toHaveBeenLastCalledWith({ start: "2021-01", end: "2025-12" });
  });
});
