import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import EngagementJourneyFunnel from "../EngagementJourneyFunnel";

const stages = [
  { stage: "submitted", label: "Submitted", reached: 10, denominator: 10, percent: 100 },
  { stage: "first_contact_attempted", label: "First contact attempted", reached: 8, denominator: 10, percent: 80 },
  { stage: "return_visit", label: "Returned for another service", reached: 6, denominator: 10, percent: 60 },
  { stage: "connected_with_team", label: "Connected with a follow-up team", reached: 4, denominator: 10, percent: 40 },
  { stage: "formal_member", label: "Formal member", reached: 2, denominator: 10, percent: 20 },
];

const makeJourney = (cohortOverrides = {}) => ({
  timezone: "Africa/Lagos",
  observationWindowDays: 90,
  rateDenominator: "mature_cohort_submissions",
  cohorts: [{
    cohortStartDate: "2026-01-01",
    submissions: 10,
    complete: true,
    stages,
    ...cohortOverrides,
  }],
});

describe("engagement journey funnel", () => {
  it("shows cohort counts, reach rates, denominators, and the observation window", () => {
    render(<EngagementJourneyFunnel journey={makeJourney()} />);

    const region = screen.getByRole("region", { name: "Guest Engagement Journey" });
    const cohort = within(region).getByRole("region", { name: "January 2026" });
    expect(within(cohort).getByText("10 submissions / 90-day window complete")).toBeInTheDocument();
    expect(within(cohort).getByText("6 / 10 (60%)")).toBeInTheDocument();
    expect(within(cohort).getByText("2 / 10 (20%)")).toBeInTheDocument();
    expect(screen.getByText(/Stages may be skipped/)).toBeInTheDocument();
  });

  it("marks recent cohorts incomplete and withholds conversion percentages", () => {
    const incompleteStages = stages.map((stage) => ({
      ...stage,
      denominator: null,
      percent: null,
    }));
    render(
      <EngagementJourneyFunnel
        journey={makeJourney({
          cohortStartDate: "2026-12-01",
          complete: false,
          stages: incompleteStages,
        })}
      />
    );

    const cohort = screen.getByRole("region", { name: "December 2026" });
    expect(within(cohort).getByText("10 submissions / Incomplete cohort")).toBeInTheDocument();
    expect(within(cohort).getByText("Counts are observed so far; percentages are withheld until every submission has a full 90-day window.")).toBeInTheDocument();
    expect(within(cohort).getByText("6 observed")).toBeInTheDocument();
    expect(within(cohort).queryByText("6 / 10 (null%)")).not.toBeInTheDocument();
  });

  it("has a distinct empty state when the selected range contains no cohorts", () => {
    render(<EngagementJourneyFunnel journey={{ ...makeJourney(), cohorts: [] }} />);

    expect(screen.getByText("No submissions were recorded during this period.")).toBeInTheDocument();
  });
});
