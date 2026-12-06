import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DiscoverySourceChart from "../DiscoverySourceChart";

const sources = [
  {
    source: "Not specified",
    submissions: 0,
    onTime: 0,
    eligible: 0,
    notYetDue: 0,
    coveragePercent: null,
    attemptedSubmissions: 0,
    connectedSubmissions: 0,
    connectedPercent: null,
  },
  {
    source: "Friend",
    submissions: 3,
    onTime: 1,
    eligible: 1,
    notYetDue: 2,
    coveragePercent: 100,
    attemptedSubmissions: 1,
    connectedSubmissions: 1,
    connectedPercent: 100,
  },
  {
    source: "Social Media",
    submissions: 12,
    onTime: 5,
    eligible: 8,
    notYetDue: 4,
    coveragePercent: 62.5,
    attemptedSubmissions: 10,
    connectedSubmissions: 4,
    connectedPercent: 40,
  },
  ...["Family member", "Online Search", "Billboard/poster", "Other / unrecognized"].map((source) => ({
    source,
    submissions: 0,
    onTime: 0,
    eligible: 0,
    notYetDue: 0,
    coveragePercent: null,
    attemptedSubmissions: 0,
    connectedSubmissions: 0,
    connectedPercent: null,
  })),
];

describe("discovery source chart", () => {
  it("ranks canonical sources and shows rates with denominators and small-sample context", () => {
    render(<DiscoverySourceChart sources={sources} />);

    const region = screen.getByRole("region", { name: "Discovery Source Performance" });
    const rows = within(region).getAllByRole("listitem");
    expect(within(rows[0]).getByRole("heading", { name: "Social Media" })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("heading", { name: "Friend" })).toBeInTheDocument();
    expect(within(rows[1]).getAllByText("1 / 1 (100%)")).toHaveLength(2);
    expect(within(rows[1]).getByText("2 not yet due")).toBeInTheDocument();
    expect(within(rows[1]).getAllByText("Small sample")).toHaveLength(2);
    expect(within(rows[0]).getAllByText("Small sample")).toHaveLength(1);
    expect(within(rows[0]).getByText("5 / 8 (62.5%)")).toBeInTheDocument();
    expect(within(rows[0]).getByText("4 / 10 (40%)")).toBeInTheDocument();
  });

  it("keeps zero-count categories visible without inventing rates", () => {
    render(<DiscoverySourceChart sources={sources} />);

    const row = screen.getByRole("heading", { name: "Not specified" }).closest("li");
    expect(row).toHaveTextContent("0 submissions");
    expect(within(row).getByText("No eligible submissions")).toBeInTheDocument();
    expect(within(row).getByText("No recorded attempts")).toBeInTheDocument();
  });
});
