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
  it("ranks sources and shows only labels, submission counts, and proportional bars", () => {
    render(<DiscoverySourceChart sources={sources} />);

    const region = screen.getByRole("region", { name: "Discovery Source Performance" });
    const rows = within(region).getAllByRole("listitem");
    expect(within(rows[0]).getByRole("heading", { name: "Social Media" })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("heading", { name: "Friend" })).toBeInTheDocument();
    expect(within(rows[0]).getByText("12 submissions")).toBeInTheDocument();
    expect(within(rows[1]).getByText("3 submissions")).toBeInTheDocument();
    expect(rows[0].querySelector('[aria-hidden="true"] > div').style.width).toBe("100%");
    expect(rows[1].querySelector('[aria-hidden="true"] > div').style.width).toBe("25%");
    expect(within(region).queryByText("24-hour coverage")).not.toBeInTheDocument();
    expect(within(region).queryByText("Connected outcomes")).not.toBeInTheDocument();
    expect(within(region).queryByText("Small sample")).not.toBeInTheDocument();
  });

  it("keeps zero-count categories visible with an empty bar", () => {
    render(<DiscoverySourceChart sources={sources} />);

    const row = screen.getByRole("heading", { name: "Not specified" }).closest("li");
    expect(row).toHaveTextContent("0 submissions");
    expect(row.querySelector('[aria-hidden="true"] > div').style.width).toBe("0%");
  });
});
