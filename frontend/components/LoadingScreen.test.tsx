import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadingScreen } from "./LoadingScreen";
import { LocaleProvider } from "@/lib/locale-context";

describe("LoadingScreen", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("explains a long wait, but not a short one", () => {
    vi.useFakeTimers();
    localStorage.setItem("immomako_locale", "en");
    render(<LoadingScreen />, { wrapper: LocaleProvider });
    expect(screen.queryByText(/waking up/i)).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText(/waking up/i)).toBeInTheDocument();
  });
});
