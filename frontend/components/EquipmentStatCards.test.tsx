import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fixtureEquipmentSummary, fixtureOpportunityScore } from "@/test/fixtures/api";
import { EquipmentStatCards } from "./EquipmentStatCards";

describe("EquipmentStatCards", () => {
  it("renders equipment counts", () => {
    render(<EquipmentStatCards row={fixtureEquipmentSummary} />);
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.queryByText("BPE 2024")).not.toBeInTheDocument();
  });

  it("shows dashes when row is missing", () => {
    render(<EquipmentStatCards row={null} />);
    expect(screen.getAllByText("-")).toHaveLength(7);
  });

  it("shows ellipsis while loading", () => {
    render(<EquipmentStatCards row={null} loading />);
    expect(screen.getAllByText("…")).toHaveLength(7);
  });

  it("shows shops apart from sport and culture", () => {
    render(
      <EquipmentStatCards
        row={{ ...fixtureEquipmentSummary, commerce_count: "31", sport_culture_count: "27" }}
      />,
    );
    expect(screen.getByText("31")).toBeInTheDocument();
    expect(screen.getByText("27")).toBeInTheDocument();
  });

  it("shows restaurants and access to GPs outside the score", () => {
    render(
      <EquipmentStatCards row={fixtureEquipmentSummary} opportunity={fixtureOpportunityScore} />,
    );
    expect(screen.getByText("431")).toBeInTheDocument();
    expect(screen.getByText("5.1 visits / year")).toBeInTheDocument();
    expect(screen.getAllByText("Not part of the score")).toHaveLength(2);
  });
});
