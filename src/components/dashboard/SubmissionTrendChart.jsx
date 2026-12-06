const chartWidth = 960;
const chartHeight = 320;
const margin = { top: 20, right: 20, bottom: 58, left: 48 };
const plotWidth = chartWidth - margin.left - margin.right;
const plotHeight = chartHeight - margin.top - margin.bottom;

const formatDate = (value, options = { day: "numeric", month: "short" }) => (
  new Intl.DateTimeFormat("en-GB", {
    ...options,
    timeZone: "Africa/Lagos",
  }).format(new Date(`${value}T12:00:00.000Z`))
);

const formatBucketRange = (bucket) => (
  bucket.startDate === bucket.endDate
    ? formatDate(bucket.startDate, { day: "numeric", month: "short", year: "numeric" })
    : `${formatDate(bucket.startDate)} – ${formatDate(bucket.endDate, { day: "numeric", month: "short", year: "numeric" })}`
);

const formatTick = (bucket, interval) => (
  interval === "month"
    ? formatDate(bucket.startDate, { month: "short", year: "2-digit" })
    : formatDate(bucket.startDate)
);

const SubmissionTrendChart = ({ trend }) => {
  const { buckets, interval, total, timezone } = trend;
  const maximumCount = Math.max(...buckets.map(({ count }) => count), 0);
  const maximumScale = Math.max(1, Math.ceil(maximumCount / 4) * 4);
  const tickStep = maximumScale / 4;
  const slotWidth = plotWidth / buckets.length;
  const barWidth = Math.max(2, slotWidth * 0.68);
  const labelStep = Math.max(1, Math.ceil(buckets.length / 8));
  const labelIndices = new Set(
    buckets
      .map((_, index) => index)
      .filter((index) => index % labelStep === 0 || index === buckets.length - 1)
  );
  const unitLabel = interval === "day" ? "daily" : interval === "week" ? "weekly" : "monthly";

  return (
    <section
      aria-labelledby="submission-trend-title"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-4">
        <h3 id="submission-trend-title" className="text-base font-bold text-slate-800">
          New Guest Submissions
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          {unitLabel} totals · {timezone} · zero-count buckets included
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {total} submissions in the selected period. Partial first and last intervals are clipped to the selected dates.
        </p>
      </div>

      <svg
        aria-labelledby="submission-trend-svg-title submission-trend-svg-description"
        className="h-auto w-full"
        role="img"
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      >
        <title id="submission-trend-svg-title">
          {`New guest submissions by ${interval}`}
        </title>
        <desc id="submission-trend-svg-description">
          {`${total} submissions across ${buckets.length} ${unitLabel} buckets. Each bucket includes its selected date span and submission count.`}
        </desc>

        {Array.from({ length: 5 }, (_, index) => {
          const value = tickStep * index;
          const y = margin.top + plotHeight - (value / maximumScale) * plotHeight;

          return (
            <g key={value}>
              <line
                stroke="#e2e8f0"
                strokeDasharray={index === 0 ? undefined : "3 4"}
                x1={margin.left}
                x2={chartWidth - margin.right}
                y1={y}
                y2={y}
              />
              <text
                fill="#64748b"
                fontSize="11"
                textAnchor="end"
                x={margin.left - 8}
                y={y + 4}
              >
                {value}
              </text>
            </g>
          );
        })}

        {buckets.map((bucket, index) => {
          const height = (bucket.count / maximumScale) * plotHeight;
          const x = margin.left + index * slotWidth + (slotWidth - barWidth) / 2;
          const y = margin.top + plotHeight - height;

          return (
            <g key={bucket.startDate}>
              <rect
                fill="#2563eb"
                height={height}
                rx="2"
                width={barWidth}
                x={x}
                y={y}
              >
                <title>
                  {`${formatBucketRange(bucket)}: ${bucket.count} submission${bucket.count === 1 ? "" : "s"}${bucket.partial ? " (partial interval)" : ""}`}
                </title>
              </rect>
              {labelIndices.has(index) && (
                <text
                  fill="#64748b"
                  fontSize="10"
                  textAnchor="middle"
                  x={x + barWidth / 2}
                  y={margin.top + plotHeight + 20}
                >
                  {formatTick(bucket, interval)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <table className="sr-only">
        <caption>{`New guest submissions by ${interval}, reporting timezone ${timezone}`}</caption>
        <thead>
          <tr>
            <th scope="col">Date range</th>
            <th scope="col">Submissions</th>
            <th scope="col">Bucket completeness</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.startDate}>
              <th scope="row">{formatBucketRange(bucket)}</th>
              <td>{bucket.count}</td>
              <td>{bucket.partial ? "Partial interval" : "Full interval"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

export default SubmissionTrendChart;
