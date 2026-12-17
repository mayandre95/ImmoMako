import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RankingDashboard } from "./RankingDashboard";
import * as api from "@/api-client";
import { fixtureOpportunityScore } from "@/test/fixtures/api";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { renderWithAuth, toAuthUser } from "@/test/test-utils";

const useCommuneRankingMock = vi.fn((_params: unknown) => ({
  rows: [
    {
      code_commune: "75101",
      nom_commune: "Paris 1er",
      value: "45000",
    },
  ],
  total: 55,
  totalPages: 2,
  offset: 0,
  loading: false,
  error: null,
}));

vi.mock("@/hooks/use-commune-ranking", () => ({
  useCommuneRanking: (params: unknown) => useCommuneRankingMock(params),
}));

vi.mock("@/hooks/use-dashboard-data", () => ({
  useDashboardData: () => ({
    data: {
      socialSummary: null,
      irisSocialSummary: [],
      opportunityScore: null,
    },
    state: { loading: false, error: null, apiReachable: true },
    reload: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-dvf-summary", () => ({
  useDvfSummary: () => ({
    summary: null,
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-department-communes", () => ({
  useDepartmentCommunes: () => ({
    communes: [],
    loading: false,
    error: null,
  }),
}));

vi.mock("./FranceMap", () => ({
  FranceMap: () => <div data-testid="ranking-france-map" />,
}));

describe("RankingDashboard", () => {
  beforeEach(() => {
    vi.spyOn(api, "fetchOpportunityScore").mockResolvedValue([fixtureOpportunityScore]);
    useCommuneRankingMock.mockClear();
  });

  it("updates the ranking when a slider moves, and can go back to the defaults", async () => {
    renderWithAuth(<RankingDashboard />);
    fireEvent.change(screen.getByRole("slider", { name: "Social mix" }), {
      target: { value: "0" },
    });
    await waitFor(() =>
      expect(useCommuneRankingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ weights: expect.objectContaining({ social: 0 }) }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Back to recommended settings" }));
    await waitFor(() =>
      expect(useCommuneRankingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ weights: DEFAULT_PREFERENCES.weights }),
      ),
    );
  });

  it("filters by budget once the income is known, unless the user turns it off", async () => {
    const initialUser = {
      ...toAuthUser({ email: "a@b.fr", displayName: "A" }),
      preferences: { ...DEFAULT_PREFERENCES, incomeMonthlyEur: 1700, surfaceM2: 40 },
    };
    renderWithAuth(<RankingDashboard />, { initialUser });
    await waitFor(() =>
      expect(useCommuneRankingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ budget: { maxPrice: 102593, surface: 40 } }),
      ),
    );

    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() =>
      expect(useCommuneRankingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ budget: undefined }),
      ),
    );
  });

  it("filters by type of commune", async () => {
    renderWithAuth(<RankingDashboard />);
    expect(useCommuneRankingMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ density: undefined }),
    );
    fireEvent.change(screen.getByLabelText("Type of commune"), { target: { value: "dense" } });
    await waitFor(() =>
      expect(useCommuneRankingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ density: "dense", page: 1 }),
      ),
    );
  });

  it("asks for the income when it is unknown", () => {
    renderWithAuth(<RankingDashboard />);
    expect(screen.getByText(/Add your income/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("renders ranking with metric selector", async () => {
    renderWithAuth(<RankingDashboard />);
    await waitFor(() => {
      expect(screen.getByText("Commune rankings")).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Communes ranked with your settings/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Ranked by your priorities" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Ranking metric")).toBeInTheDocument();
    expect(screen.queryByText("Rank by")).not.toBeInTheDocument();
    expect(screen.getByText("Paris 1er")).toBeInTheDocument();
    expect(screen.getByText("1-50 of 55")).toBeInTheDocument();
    expect(screen.getByTestId("ranking-france-map")).toBeInTheDocument();
  });

  it("changes metric via selector", async () => {
    renderWithAuth(<RankingDashboard />);

    fireEvent.change(screen.getByLabelText("Ranking metric"), {
      target: { value: "composite_score" },
    });

    await waitFor(() => {
      expect(useCommuneRankingMock).toHaveBeenCalledWith(
        expect.objectContaining({ metric: "composite_score", page: 1 }),
      );
    });
    expect(
      screen.getByText(/Communes ranked with the recommended settings/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Recommended settings" })).not.toBeInTheDocument();
  });

  it("shows commune stats panel after row selection", async () => {
    renderWithAuth(<RankingDashboard />);

    fireEvent.click(screen.getByText("Paris 1er"));

    await waitFor(() => {
      expect(
        screen.queryByText(
          "Select a commune in the ranking list to see its map and key indicators.",
        ),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Paris 1er" })).toBeInTheDocument();
  });
});
