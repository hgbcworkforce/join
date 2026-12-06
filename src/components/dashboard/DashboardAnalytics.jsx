import { useEffect, useState } from "react";
import API from "../../api/axios";
import DiscoverySourceChart from "./DiscoverySourceChart";
import EngagementJourneyFunnel from "./EngagementJourneyFunnel";
import MembershipInterestChart from "./MembershipInterestChart";
import MetricsCards from "./MetricsCards";
import FollowUpBacklog from "./FollowUpBacklog";
import SubmissionTrendChart from "./SubmissionTrendChart";

const pendingAgeBandKeys = [
  "under_1_day",
  "1_3_days",
  "4_7_days",
  "over_7_days",
];
const discoverySourceCategories = [
  "Social Media",
  "Friend",
  "Family member",
  "Online Search",
  "Billboard/poster",
  "Not specified",
  "Other / unrecognized",
];
const membershipInterestResponses = [
  "interested",
  "more_info",
  "not_now",
  "no_response",
];
const engagementJourneyStages = [
  "submitted",
  "first_contact_attempted",
  "return_visit",
  "connected_with_team",
  "formal_member",
];

const getLagosDate = (date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
};

const getInitialDateRange = () => {
  const endDate = getLagosDate(new Date());
  const start = new Date(`${endDate}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - 29);

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate,
  };
};

const hasValidBreakdown = (items, valueKey, submissionCount) => (
  Array.isArray(items) &&
  items.every((item) =>
    typeof item?.[valueKey] === "string" &&
    Number.isInteger(item.count) &&
    item.count >= 0
  ) &&
  items.reduce((total, item) => total + item.count, 0) === submissionCount
);

const addCalendarDays = (date, days) => {
  const nextDate = new Date(`${date}T00:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + days);
  return nextDate.toISOString().slice(0, 10);
};

const hasValidSubmissionTrend = (trend, dateRange, submissionCount) => {
  if (
    !trend ||
    !["day", "week", "month"].includes(trend.interval) ||
    trend.timezone !== "Africa/Lagos" ||
    trend.total !== submissionCount ||
    !Array.isArray(trend.buckets) ||
    trend.buckets.length === 0
  ) {
    return false;
  }

  const rangeDays = (
    Date.parse(`${dateRange.endDate}T00:00:00.000Z`) -
    Date.parse(`${dateRange.startDate}T00:00:00.000Z`)
  ) / 86_400_000 + 1;
  const expectedInterval = rangeDays <= 90 ? "day" : rangeDays <= 365 ? "week" : "month";
  if (trend.interval !== expectedInterval) return false;

  const hasValidBuckets = trend.buckets.every((bucket) => (
    /^\d{4}-\d{2}-\d{2}$/.test(bucket.startDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(bucket.endDate) &&
    bucket.startDate <= bucket.endDate &&
    Number.isInteger(bucket.count) &&
    bucket.count >= 0 &&
    typeof bucket.partial === "boolean"
  ));
  if (!hasValidBuckets) return false;

  const bucketsAreContiguous = trend.buckets.every((bucket, index) => (
    index === 0
      ? bucket.startDate === dateRange.startDate
      : bucket.startDate === addCalendarDays(trend.buckets[index - 1].endDate, 1)
  ));

  return (
    bucketsAreContiguous &&
    trend.buckets.at(-1).endDate === dateRange.endDate &&
    trend.buckets.reduce((total, bucket) => total + bucket.count, 0) === submissionCount
  );
};

const hasValidPendingAgeBands = (bands, pendingCount) => (
  Array.isArray(bands) &&
  bands.length === pendingAgeBandKeys.length &&
  bands.every((band, index) => (
    band?.band === pendingAgeBandKeys[index] &&
    typeof band.label === "string" &&
    Number.isInteger(band.count) &&
    band.count >= 0
  )) &&
  bands.reduce((total, band) => total + band.count, 0) === pendingCount
);

const hasValidRate = (rate, numerator, denominator) => (
  denominator === 0
    ? rate === null
    : Number.isFinite(rate) &&
      rate >= 0 &&
      rate <= 100 &&
      Math.abs(rate - (numerator * 100 / denominator)) <= 0.051
);

const hasValidSourcePerformance = (performance, discoverySources, submissionCount) => {
  if (
    !Array.isArray(performance) ||
    performance.length !== discoverySourceCategories.length ||
    !Array.isArray(discoverySources)
  ) {
    return false;
  }

  const validRows = performance.every((source) => (
    discoverySourceCategories.includes(source?.source) &&
    Number.isInteger(source.submissions) &&
    source.submissions >= 0 &&
    Number.isInteger(source.onTime) &&
    source.onTime >= 0 &&
    Number.isInteger(source.eligible) &&
    source.eligible >= 0 &&
    Number.isInteger(source.notYetDue) &&
    source.notYetDue >= 0 &&
    source.eligible + source.notYetDue === source.submissions &&
    source.onTime <= source.eligible &&
    hasValidRate(source.coveragePercent, source.onTime, source.eligible) &&
    Number.isInteger(source.attemptedSubmissions) &&
    source.attemptedSubmissions >= 0 &&
    Number.isInteger(source.connectedSubmissions) &&
    source.connectedSubmissions >= 0 &&
    source.connectedSubmissions <= source.attemptedSubmissions &&
    source.attemptedSubmissions <= source.submissions &&
    hasValidRate(
      source.connectedPercent,
      source.connectedSubmissions,
      source.attemptedSubmissions
    )
  ));
  if (!validRows) return false;

  const uniqueSources = new Set(performance.map(({ source }) => source));
  const uniqueBreakdownSources = new Set(discoverySources.map(({ source }) => source));
  const performanceBySource = new Map(
    performance.map(({ source, submissions }) => [source, submissions])
  );

  return (
    uniqueSources.size === discoverySourceCategories.length &&
    uniqueBreakdownSources.size === discoverySourceCategories.length &&
    discoverySourceCategories.every((source) => uniqueBreakdownSources.has(source)) &&
    performance.reduce((total, source) => total + source.submissions, 0) === submissionCount &&
    discoverySources.length === performance.length &&
    discoverySources.every((source) => performanceBySource.get(source.source) === source.count)
  );
};

const hasValidMembershipInterest = (responses, submissionCount) => (
  Array.isArray(responses) &&
  responses.every((item) => (
    membershipInterestResponses.includes(item?.response) &&
    Number.isInteger(item.count) &&
    item.count >= 0
  )) &&
  new Set(responses.map(({ response }) => response)).size === responses.length &&
  responses.reduce((total, item) => total + item.count, 0) === submissionCount
);

const hasValidEngagementJourney = (journey, dateRange) => {
  if (
    journey?.timezone !== "Africa/Lagos" ||
    journey.observationWindowDays !== 90 ||
    journey.rateDenominator !== "mature_cohort_submissions" ||
    !Array.isArray(journey.cohorts)
  ) {
    return false;
  }

  const firstCohortMonth = `${dateRange.startDate.slice(0, 7)}-01`;
  const lastCohortMonth = `${dateRange.endDate.slice(0, 7)}-01`;
  let previousCohortMonth = "";

  return journey.cohorts.every((cohort) => {
    if (
      !/^\d{4}-\d{2}-01$/.test(cohort?.cohortStartDate) ||
      cohort.cohortStartDate < firstCohortMonth ||
      cohort.cohortStartDate > lastCohortMonth ||
      cohort.cohortStartDate <= previousCohortMonth ||
      !Number.isInteger(cohort.submissions) ||
      cohort.submissions <= 0 ||
      typeof cohort.complete !== "boolean" ||
      !Array.isArray(cohort.stages) ||
      cohort.stages.length !== engagementJourneyStages.length
    ) {
      return false;
    }

    previousCohortMonth = cohort.cohortStartDate;

    return cohort.stages.every((stage, index) => (
      stage?.stage === engagementJourneyStages[index] &&
      typeof stage.label === "string" &&
      Number.isInteger(stage.reached) &&
      stage.reached >= 0 &&
      stage.reached <= cohort.submissions &&
      (cohort.complete
        ? stage.denominator === cohort.submissions &&
          Number.isFinite(stage.percent) &&
          stage.percent >= 0 &&
          stage.percent <= 100 &&
          Math.abs(stage.percent - (stage.reached * 100 / stage.denominator)) <= 0.051
        : stage.denominator === null && stage.percent === null)
    ));
  });
};

const isValidAnalytics = (analytics, dateRange) => (
  analytics &&
  analytics.period?.startDate === dateRange.startDate &&
  analytics.period?.endDate === dateRange.endDate &&
  analytics.period?.timezone === "Africa/Lagos" &&
  analytics.current &&
  Number.isInteger(analytics.current.submissions) &&
  analytics.current.submissions >= 0 &&
  Number.isInteger(analytics.current.pendingFollowUps) &&
  analytics.current.pendingFollowUps >= 0 &&
  analytics.current.followUpCoverage &&
  analytics.current.followUpCoverage.targetHours === 24 &&
  Number.isInteger(analytics.current.followUpCoverage.onTime) &&
  analytics.current.followUpCoverage.onTime >= 0 &&
  Number.isInteger(analytics.current.followUpCoverage.eligible) &&
  analytics.current.followUpCoverage.eligible >= 0 &&
  Number.isInteger(analytics.current.followUpCoverage.notYetDue) &&
  analytics.current.followUpCoverage.notYetDue >= 0 &&
  Number.isFinite(analytics.current.followUpCoverage.percent) &&
  analytics.current.followUpCoverage.percent >= 0 &&
  analytics.current.followUpCoverage.percent <= 100 &&
  analytics.current.followUpCoverage.eligible + analytics.current.followUpCoverage.notYetDue ===
    analytics.current.submissions &&
  analytics.current.followUpCoverage.onTime <= analytics.current.followUpCoverage.eligible &&
  analytics.current.followUpOutcomes &&
  Number.isInteger(analytics.current.followUpOutcomes.attemptedSubmissions) &&
  analytics.current.followUpOutcomes.attemptedSubmissions >= 0 &&
  Number.isInteger(analytics.current.followUpOutcomes.connectedSubmissions) &&
  analytics.current.followUpOutcomes.connectedSubmissions >= 0 &&
  analytics.current.followUpOutcomes.connectedSubmissions <=
    analytics.current.followUpOutcomes.attemptedSubmissions &&
  analytics.current.followUpOutcomes.attemptedSubmissions <= analytics.current.submissions &&
  hasValidPendingAgeBands(
    analytics.current.pendingAgeBands,
    analytics.current.pendingFollowUps
  ) &&
  hasValidBreakdown(analytics.current.discoverySources, "source", analytics.current.submissions) &&
  hasValidSourcePerformance(
    analytics.current.discoverySourcePerformance,
    analytics.current.discoverySources,
    analytics.current.submissions
  ) &&
  hasValidMembershipInterest(
    analytics.current.membershipInterest,
    analytics.current.submissions
  ) &&
  hasValidEngagementJourney(analytics.engagementJourney, dateRange) &&
  hasValidSubmissionTrend(analytics.submissionTrend, dateRange, analytics.current.submissions) &&
  (analytics.current.medianResponseMinutes === null ||
    (Number.isFinite(analytics.current.medianResponseMinutes) &&
      analytics.current.medianResponseMinutes >= 0)) &&
  Number.isInteger(analytics.previous?.submissions) &&
  analytics.previous.submissions >= 0
);

const formatDate = (value) => new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  dateStyle: "medium",
}).format(new Date(`${value}T12:00:00.000Z`));

const DashboardAnalytics = () => {
  const [draftRange, setDraftRange] = useState(getInitialDateRange);
  const [dateRange, setDateRange] = useState(draftRange);
  const [requestState, setRequestState] = useState({
    key: null,
    analytics: null,
    error: false,
  });
  const requestKey = `${dateRange.startDate}/${dateRange.endDate}`;
  const loading = requestState.key !== requestKey;
  const analytics = loading ? null : requestState.analytics;
  const error = !loading && requestState.error;
  const invalidRange = draftRange.startDate > draftRange.endDate;

  useEffect(() => {
    let active = true;

    API.get("/metrics", { params: dateRange })
      .then((response) => {
        const result = response.data?.data;
        if (!isValidAnalytics(result, dateRange)) {
          throw new Error("Analytics endpoint returned an invalid response.");
        }
        if (active) setRequestState({ key: requestKey, analytics: result, error: false });
      })
      .catch(() => {
        if (active) setRequestState({ key: requestKey, analytics: null, error: true });
      });

    return () => {
      active = false;
    };
  }, [dateRange, requestKey]);

  const updateDraftRange = (event) => {
    const { name, value } = event.target;
    setDraftRange((current) => ({ ...current, [name]: value }));
  };

  const applyDateRange = (event) => {
    event.preventDefault();
    if (!invalidRange) setDateRange(draftRange);
  };

  return (
    <section aria-labelledby="analytics-heading" className="space-y-4 sm:space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div>
          <h3 id="analytics-heading" className="text-base font-bold text-slate-800">
            Analytics
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Reporting timezone: Africa/Lagos
          </p>
          <p className="mt-1 text-xs text-slate-500" aria-live="polite">
            {dateRange.startDate && dateRange.endDate
              ? `${formatDate(dateRange.startDate)} – ${formatDate(dateRange.endDate)}`
              : "Select a reporting period"}
          </p>
          {analytics?.period && (
            <p className="mt-1 text-xs text-slate-500">
              Compared with {formatDate(analytics.period.previousStartDate)} – {formatDate(analytics.period.previousEndDate)}
            </p>
          )}
        </div>

        <form onSubmit={applyDateRange} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Start date
            <input
              aria-label="Start date"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800"
              max={draftRange.endDate}
              name="startDate"
              onChange={updateDraftRange}
              required
              type="date"
              value={draftRange.startDate}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            End date
            <input
              aria-label="End date"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800"
              min={draftRange.startDate}
              name="endDate"
              onChange={updateDraftRange}
              required
              type="date"
              value={draftRange.endDate}
            />
          </label>
          <button
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={invalidRange}
            type="submit"
          >
            Apply range
          </button>
        </form>
      </div>

      {invalidRange && (
        <p className="text-sm font-medium text-red-700" role="alert">
          Start date must be on or before end date.
        </p>
      )}

      {loading ? (
        <div
          aria-label="Loading analytics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 sm:gap-6"
          role="status"
        >
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : error ? (
        <div
          className="w-full rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-800"
          role="alert"
        >
          Dashboard analytics are unavailable right now. Please try again later.
        </div>
      ) : analytics ? (
        <div className="space-y-3">
          <MetricsCards analytics={analytics} />
          <SubmissionTrendChart trend={analytics.submissionTrend} />
          <DiscoverySourceChart sources={analytics.current.discoverySourcePerformance} />
          <MembershipInterestChart
            responses={analytics.current.membershipInterest}
            totalSubmissions={analytics.current.submissions}
          />
          <EngagementJourneyFunnel journey={analytics.engagementJourney} />
          <FollowUpBacklog
            ageBands={analytics.current.pendingAgeBands}
            pendingCount={analytics.current.pendingFollowUps}
          />
          {analytics.current.submissions === 0 && (
            <p className="text-sm text-slate-500" role="status">
              No submissions were recorded during this period.
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
};

export default DashboardAnalytics;
