import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SubmissionTrendChart from "../SubmissionTrendChart";

describe("submission trend chart", () => {
  it("includes zero-count and partial buckets in the accessible chart data", () => {
    render(
      <SubmissionTrendChart
        trend={{
          interval: "week",
          timezone: "Africa/Lagos",
          total: 3,
          buckets: [
            {
              startDate: "2026-03-01",
              endDate: "2026-03-01",
              count: 1,
              partial: true,
            },
            {
              startDate: "2026-03-02",
              endDate: "2026-03-08",
              count: 2,
              partial: false,
            },
            {
              startDate: "2026-03-09",
              endDate: "2026-03-15",
              count: 0,
              partial: false,
            },
          ],
        }}
      />
    );

    expect(screen.getByRole("img", { name: /New guest submissions by week/ })).toBeInTheDocument();
    expect(screen.getByText("weekly totals · Africa/Lagos · zero-count buckets included")).toBeInTheDocument();

    const dataTable = screen.getByRole("table", { name: /New guest submissions by week/ });
    expect(within(dataTable).getByText("0")).toBeInTheDocument();
    expect(within(dataTable).getByText("Partial interval")).toBeInTheDocument();
    expect(within(dataTable).getByText("9 Mar – 15 Mar 2026")).toBeInTheDocument();
  });
});
