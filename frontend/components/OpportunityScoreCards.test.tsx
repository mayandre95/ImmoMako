import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "@/api-client";
import { fixtureOpportunityScore } from "@/test/fixtures/api";
import { OpportunityScoreCards } from "./OpportunityScoreCards";

describe("OpportunityScoreCards", () => {
  afterEach(() => vi.restoreAllMocks());

  it("compares the commune with similar ones, using the same weights", async () => {
    const fetchPosition = vi.spyOn(api, "fetchCommunePosition").mockResolvedValue([
      {
        density_type: "dense",
        national_count: 28472,
        national_better_than_pct: 33.6,
        peer_count: 741,
        peer_better_than_pct: 62.9,
      },
    ]);
    render(
      <OpportunityScoreCards
        row={fixtureOpportunityScore}
        weights={{ price: 1, social: 1, equipment: 0, safety: 0 }}
      />,
    );
    expect(await screen.findByText("63 %")).toBeInTheDocument();
    expect(screen.getByText(/741 ranked dense urban communes/)).toBeInTheDocument();
    expect(fetchPosition).toHaveBeenCalledWith({
      code_commune: "75101",
      w_price: 0.5,
      w_social: 0.5,
      w_equipment: 0,
      w_safety: 0,
    });
  });

  it("shows the default score and the share of each criterion", () => {
    render(<OpportunityScoreCards row={fixtureOpportunityScore} />);
    // 40 * 0.50 + 60 * 0.25 + 80 * 0.15 + 20 * 0.10
    expect(screen.getByText("49 / 100")).toBeInTheDocument();
    expect(screen.getByText("40 / 100")).toBeInTheDocument();
    expect(screen.getByText("Counts for 50 % of the score")).toBeInTheDocument();
    expect(screen.getByText("Counts for 10 % of the score")).toBeInTheDocument();
  });

  it("applies the user's own weights", () => {
    render(
      <OpportunityScoreCards
        row={fixtureOpportunityScore}
        weights={{ price: 0, social: 1, equipment: 1, safety: 0 }}
      />,
    );
    expect(screen.getByText("Your score")).toBeInTheDocument();
    expect(screen.getByText("70 / 100")).toBeInTheDocument();
    expect(screen.getAllByText("Counts for 0 % of the score")).toHaveLength(2);
  });

  it("explains why a commune is not ranked instead of showing a score", () => {
    render(
      <OpportunityScoreCards
        row={{
          ...fixtureOpportunityScore,
          is_ranked: false,
          missing_data: ["price_not_published"],
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/not enough information/i);
    expect(screen.getByText(/Alsace, Moselle and Mayotte/)).toBeInTheDocument();
    expect(screen.queryByText(/\/ 100/)).not.toBeInTheDocument();
  });

  it("points to arrondissements for the three split cities", () => {
    render(
      <OpportunityScoreCards
        row={{
          ...fixtureOpportunityScore,
          is_ranked: false,
          missing_data: ["split_by_arrondissement"],
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/ranked by arrondissement/i);
  });

  it("shows dashes when row is missing", () => {
    render(<OpportunityScoreCards row={null} />);
    expect(screen.getAllByText("-")).toHaveLength(5);
  });

  it("shows ellipsis while loading", () => {
    render(<OpportunityScoreCards row={null} loading />);
    expect(screen.getAllByText("…")).toHaveLength(5);
  });
});
