import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardAnalytics from "../DashboardAnalytics";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../../api/axios", () => ({
  default: { get: mockGet },
}));

const makeAnalytics = (submissions = 2, dateRange) => {
  const startDate = dateRange?.startDate || "2026-03-01";
  const endDate = dateRange?.endDate || "2026-03-31";
  const buckets = [];
  const bucketDate = new Date(`${startDate}T00:00:00.000Z`);
  const finalDate = new Date(`${endDate}T00:00:00.000Z`);

  while (bucketDate <= finalDate) {
    const date = bucketDate.toISOString().slice(0, 10);
    buckets.push({
      startDate: date,
      endDate: date,
      count: buckets.length === 0 ? submissions : 0,
      partial: false,
    });
    bucketDate.setUTCDate(bucketDate.getUTCDate() + 1);
  }

  return {
    period: {
      startDate,
      endDate,
      previousStartDate: "2026-01-29",
      previousEndDate: "2026-02-28",
      timezone: "Africa/Lagos",
    },
    current: {
      submissions,
      pendingFollowUps: submissions ? 1 : 0,
      followUpCoverage: {
        targetHours: 24,
        onTime: submissions ? 1 : 0,
        eligible: submissions ? 1 : 0,
        notYetDue: submissions ? 1 : 0,
        percent: submissions ? 100 : 0,
      },
      followUpOutcomes: {
        attemptedSubmissions: submissions ? 1 : 0,
        connectedSubmissions: submissions ? 1 : 0,
      },
      pendingAgeBands: [
        { band: "under_1_day", label: "Under 1 day", count: submissions ? 1 : 0 },
        { band: "1_3_days", label: "1-3 days", count: 0 },
        { band: "4_7_days", label: "4-7 days", count: 0 },
        { band: "over_7_days", label: "Over 7 days", count: 0 },
      ],
      medianResponseMinutes: submissions ? 60 : null,
      discoverySources: submissions ? [{ source: "Friend", count: submissions }] : [],
      membershipInterest: submissions ? [{ response: "interested", count: submissions }] : [],
    },
    submissionTrend: {
      interval: "day",
      timezone: "Africa/Lagos",
      total: submissions,
      buckets,
    },
    previous: { submissions: 1 },
  };
};

describe("dashboard analytics", () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it("requests and displays aggregate analytics for a visible reporting period", async () => {
    mockGet.mockImplementation((_path, { params }) => (
      Promise.resolve({ data: { data: makeAnalytics(2, params) } })
    ));

    render(<DashboardAnalytics />);

    expect(await screen.findByText("New Submissions")).toBeInTheDocument();
    expect(screen.getByText("24-hour Follow-up Coverage")).toBeInTheDocument();
    expect(screen.getByText("Attempted / Connected")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Pending Follow-ups by Age" })).toBeInTheDocument();
    expect(screen.getByText("daily totals · Africa/Lagos · zero-count buckets included")).toBeInTheDocument();
    expect(screen.getByText("Reporting timezone: Africa/Lagos")).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith("/metrics", {
      params: {
        startDate: expect.any(String),
        endDate: expect.any(String),
      },
    });
  });

  it("applies one shared date range to the analytics request", async () => {
    const user = userEvent.setup();
    mockGet.mockImplementation((_path, { params }) => (
      Promise.resolve({ data: { data: makeAnalytics(2, params) } })
    ));
    render(<DashboardAnalytics />);

    await screen.findByText("New Submissions");
    await user.clear(screen.getByLabelText("Start date"));
    await user.type(screen.getByLabelText("Start date"), "2026-03-01");
    await user.clear(screen.getByLabelText("End date"));
    await user.type(screen.getByLabelText("End date"), "2026-03-31");
    await user.click(screen.getByRole("button", { name: "Apply range" }));

    await waitFor(() => {
      expect(mockGet).toHaveBeenLastCalledWith("/metrics", {
        params: { startDate: "2026-03-01", endDate: "2026-03-31" },
      });
    });
  });

  it("shows a clear empty state for a valid period with no submissions", async () => {
    mockGet.mockImplementation((_path, { params }) => (
      Promise.resolve({ data: { data: makeAnalytics(0, params) } })
    ));
    render(<DashboardAnalytics />);

    expect(await screen.findByRole("status")).toHaveTextContent("No submissions were recorded");
    expect(within(screen.getByText("New Submissions").parentElement).getByText("0")).toBeInTheDocument();
  });

  it("shows a clear error state when analytics are unavailable", async () => {
    mockGet.mockRejectedValue(new Error("Service unavailable"));

    render(<DashboardAnalytics />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Dashboard analytics are unavailable");
  });
});
