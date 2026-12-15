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
  it("compares monthly cohorts side by side for each journey stage", () => {
    const decemberStages = stages.map((stage, index) => {
      const reached = [8, 6, 4, 2, 1][index];
      return { ...stage, reached, denominator: 10, percent: reached * 10 };
    });
    render(
      <EngagementJourneyFunnel
        journey={{
          ...makeJourney(),
          cohorts: [
            makeJourney().cohorts[0],
            {
              cohortStartDate: "2026-12-01",
              submissions: 10,
              complete: true,
              stages: decemberStages,
            },
          ],
        }}
      />
    );

    const region = screen.getByRole("region", { name: "Guest Engagement Journey" });
    const cohortLegend = within(region).getByRole("list", { name: "Monthly cohorts" });
    expect(cohortLegend).toHaveTextContent("January 2026");
    expect(cohortLegend).toHaveTextContent("December 2026");
    expect(within(cohortLegend).getAllByText("90-day window complete")).toHaveLength(2);
    const stageRows = within(region).getAllByRole("heading", { level: 4 });
    expect(stageRows.map((heading) => heading.textContent)).toEqual([
      "Submitted",
      "First contact attempted",
      "Returned for another service",
      "Connected with a follow-up team",
      "Formal member",
    ]);
    const returnedStage = stageRows[2].closest("li");
    const cohortBars = within(returnedStage).getAllByRole("listitem");
    expect(cohortBars).toHaveLength(2);
    expect(within(cohortBars[0]).getByText("6 / 10 (60%)")).toBeInTheDocument();
    expect(within(cohortBars[1]).getByText("4 / 10 (40%)")).toBeInTheDocument();
    expect(cohortBars[0].querySelector('[aria-hidden="true"] > div')).toHaveClass("bg-teal-600");
    expect(cohortBars[1].querySelector('[aria-hidden="true"] > div')).toHaveClass("bg-indigo-600");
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

    const region = screen.getByRole("region", { name: "Guest Engagement Journey" });
    const cohortLegend = within(region).getByRole("list", { name: "Monthly cohorts" });
    expect(cohortLegend).toHaveTextContent("December 2026");
    expect(within(cohortLegend).getByText("Incomplete cohort")).toBeInTheDocument();
    expect(within(region).getByText("Counts are observed so far; percentages are withheld until every submission has a full 90-day window.")).toBeInTheDocument();
    expect(within(region).getByText("6 observed")).toBeInTheDocument();
    expect(within(region).queryByText("6 / 10 (null%)")).not.toBeInTheDocument();
  });

  it("has a distinct empty state when the selected range contains no cohorts", () => {
    render(<EngagementJourneyFunnel journey={{ ...makeJourney(), cohorts: [] }} />);

    expect(screen.getByText("No submissions were recorded during this period.")).toBeInTheDocument();
  });
});
