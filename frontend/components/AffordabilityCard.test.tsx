import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { fixtureOpportunityScore } from "@/test/fixtures/api";
import { AffordabilityCard } from "./AffordabilityCard";

const row = {
  ...fixtureOpportunityScore,
  price_median_per_sqm: "2000",
  median_valeur_fonciere: "180000",
  borrowing_capacity_eur: "150000",
  price_to_capacity_ratio: "1.2",
};

describe("AffordabilityCard", () => {
  it("uses the local median income without a profile", () => {
    render(<AffordabilityCard row={row} />);
    expect(screen.getByText("1.2×")).toBeInTheDocument();
    expect(screen.getByText("Tight")).toBeInTheDocument();
    expect(screen.getByText("150,000 €")).toBeInTheDocument();
    expect(screen.getByText(/Local median income: 3.50 % rate, 20 years/)).toBeInTheDocument();
  });

  it("uses the buyer's own income and surface once known", () => {
    render(
      <AffordabilityCard
        row={row}
        preferences={{ ...DEFAULT_PREFERENCES, incomeMonthlyEur: 3000, surfaceM2: 50 }}
      />,
    );
    expect(screen.getByText("Estimated price for 50 m²")).toBeInTheDocument();
    expect(screen.getByText("100,000 €")).toBeInTheDocument();
    expect(screen.getByText("Affordable")).toBeInTheDocument();
  });

  it("says so when data is missing", () => {
    render(<AffordabilityCard row={null} />);
    expect(screen.getByText("Not enough data")).toBeInTheDocument();
  });
});
