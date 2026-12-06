import { useEffect, useState } from "react";
import API from "../../api/axios";
import MetricsCards from "./MetricsCards";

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
  Number.isInteger(analytics.current.followUpCoverage.covered) &&
  Number.isInteger(analytics.current.followUpCoverage.eligible) &&
  Number.isFinite(analytics.current.followUpCoverage.percent) &&
  analytics.current.followUpCoverage.eligible === analytics.current.submissions &&
  analytics.current.followUpCoverage.covered <= analytics.current.followUpCoverage.eligible &&
  hasValidBreakdown(analytics.current.discoverySources, "source", analytics.current.submissions) &&
  hasValidBreakdown(analytics.current.membershipInterest, "response", analytics.current.submissions) &&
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
