import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardAnalytics from "../DashboardAnalytics";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));
const discoverySourceCategories = [
  "Social Media",
  "Friend",
  "Family member",
  "Online Search",
  "Billboard/poster",
  "Not specified",
  "Other / unrecognized",
];

vi.mock("../../../api/axios", () => ({
  default: { get: mockGet },
}));

const makeAnalytics = (submissions = 2, dateRange) => {
  const startDate = dateRange?.startDate || "2026-03-01";
  const endDate = dateRange?.endDate || "2026-03-31";
  const discoverySources = discoverySourceCategories.map((source) => ({
    source,
    count: source === "Friend" ? submissions : 0,
  }));
  const discoverySourcePerformance = discoverySourceCategories.map((source) => {
    const sourceSubmissions = source === "Friend" ? submissions : 0;
    const eligible = sourceSubmissions ? 1 : 0;
    const attemptedSubmissions = sourceSubmissions ? 1 : 0;
    const connectedSubmissions = sourceSubmissions ? 1 : 0;

    return {
      source,
      submissions: sourceSubmissions,
      onTime: eligible,
      eligible,
      notYetDue: sourceSubmissions - eligible,
      coveragePercent: eligible ? 100 : null,
      attemptedSubmissions,
      connectedSubmissions,
      connectedPercent: attemptedSubmissions ? 100 : null,
    };
  });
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
      discoverySources,
      discoverySourcePerformance,
      membershipInterest: submissions ? [{ response: "interested", count: submissions }] : [],
    },
    submissionTrend: {
      interval: "day",
      timezone: "Africa/Lagos",
      total: submissions,
      buckets,
    },
    engagementJourney: {
      timezone: "Africa/Lagos",
      observationWindowDays: 90,
      rateDenominator: "mature_cohort_submissions",
      cohorts: [],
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
    const discoverySourceChart = screen.getByRole("region", { name: "Discovery Source Performance" });
    const membershipInterestChart = screen.getByRole("region", { name: "Membership Interest Responses" });
    expect(discoverySourceChart.parentElement).toHaveClass("grid-cols-1", "lg:grid-cols-2");
    expect(discoverySourceChart.parentElement).toBe(membershipInterestChart.parentElement);
    expect(screen.queryByRole("region", { name: "Guest Engagement Journey" })).not.toBeInTheDocument();
    expect(screen.getByText("Percentages use all 2 selected-period submissions, including No response.")).toBeInTheDocument();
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

  it("rejects source metrics that do not reconcile to the selected-period totals", async () => {
    mockGet.mockImplementation((_path, { params }) => {
      const analytics = makeAnalytics(2, params);
      analytics.current.discoverySourcePerformance[0].submissions = 1;
      return Promise.resolve({ data: { data: analytics } });
    });
    render(<DashboardAnalytics />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Dashboard analytics are unavailable"
    );
  });

  it("rejects source rates that do not match their numerator and denominator", async () => {
    mockGet.mockImplementation((_path, { params }) => {
      const analytics = makeAnalytics(2, params);
      analytics.current.discoverySourcePerformance[1].coveragePercent = 0;
      return Promise.resolve({ data: { data: analytics } });
    });
    render(<DashboardAnalytics />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Dashboard analytics are unavailable"
    );
  });

  it("rejects membership-interest counts that do not reconcile to submissions", async () => {
    mockGet.mockImplementation((_path, { params }) => {
      const analytics = makeAnalytics(2, params);
      analytics.current.membershipInterest = [
        { response: "interested", count: 1 },
      ];
      return Promise.resolve({ data: { data: analytics } });
    });
    render(<DashboardAnalytics />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Dashboard analytics are unavailable"
    );
  });

  it("rejects engagement rates that do not match the cohort denominator", async () => {
    mockGet.mockImplementation((_path, { params }) => {
      const analytics = makeAnalytics(2, params);
      analytics.engagementJourney.cohorts = [{
        cohortStartDate: `${params.startDate.slice(0, 7)}-01`,
        submissions: 2,
        complete: true,
        stages: [
          { stage: "submitted", label: "Submitted", reached: 2, denominator: 2, percent: 100 },
          { stage: "first_contact_attempted", label: "First contact attempted", reached: 1, denominator: 2, percent: 50 },
          { stage: "return_visit", label: "Returned for another service", reached: 1, denominator: 2, percent: 50 },
          { stage: "connected_with_team", label: "Connected with a follow-up team", reached: 0, denominator: 2, percent: 100 },
          { stage: "formal_member", label: "Formal member", reached: 0, denominator: 2, percent: 0 },
        ],
      }];
      return Promise.resolve({ data: { data: analytics } });
    });
    render(<DashboardAnalytics />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Dashboard analytics are unavailable"
    );
  });

  it("shows a clear error state when analytics are unavailable", async () => {
    mockGet.mockRejectedValue(new Error("Service unavailable"));

    render(<DashboardAnalytics />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Dashboard analytics are unavailable");
  });
});
