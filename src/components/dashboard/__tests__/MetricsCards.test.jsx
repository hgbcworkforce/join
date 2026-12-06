import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MetricsCards from "../MetricsCards";

const analytics = {
  period: {
    startDate: "2026-03-01",
    endDate: "2026-03-31",
    previousStartDate: "2026-01-29",
    previousEndDate: "2026-02-28",
    timezone: "Africa/Lagos",
  },
  current: {
    submissions: 3,
    pendingFollowUps: 1,
    followUpCoverage: { covered: 2, eligible: 3, percent: 66.7 },
    medianResponseMinutes: 45,
    discoverySources: [{ source: "Friend", count: 2 }],
    membershipInterest: [{ response: "interested", count: 3 }],
  },
  previous: { submissions: 2 },
};

describe("dashboard metrics cards", () => {
  it("renders period-scoped aggregate metrics and an equivalent-period comparison", () => {
    render(<MetricsCards analytics={analytics} />);

    expect(screen.getByText("New Submissions")).toBeInTheDocument();
    expect(screen.getByText("+50.0% vs previous period")).toBeInTheDocument();
    expect(screen.getByText("Pending Follow-ups")).toBeInTheDocument();
    expect(screen.getByText("Follow-up Coverage")).toBeInTheDocument();
    expect(screen.getByText("66.7%")).toBeInTheDocument();
    expect(screen.getByText("2 of 3 submissions have an interaction")).toBeInTheDocument();
    expect(screen.getByText("45 min")).toBeInTheDocument();
    expect(screen.getByText("Friend")).toBeInTheDocument();
  });

  it("does not imply a response time when the selected period has no interaction records", () => {
    render(
      <MetricsCards
        analytics={{
          ...analytics,
          current: {
            ...analytics.current,
            submissions: 0,
            pendingFollowUps: 0,
            followUpCoverage: { covered: 0, eligible: 0, percent: 0 },
            medianResponseMinutes: null,
            discoverySources: [],
          },
          previous: { submissions: 0 },
        }}
      />
    );

    const responseCard = screen.getByText("Median Response Time").parentElement;
    expect(within(responseCard).getByText("—")).toBeInTheDocument();
    expect(responseCard).toHaveTextContent("No recorded interactions");
  });
});
