const DiscoverySourceChart = ({ sources }) => {
  const rankedSources = [...sources].sort(
    (left, right) => right.submissions - left.submissions || left.source.localeCompare(right.source)
  );
  const maximumSubmissions = Math.max(...rankedSources.map(({ submissions }) => submissions), 1);

  return (
    <section
      aria-labelledby="discovery-source-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5">
        <h3 id="discovery-source-heading" className="text-base font-bold text-slate-800">
          Discovery Source Performance
        </h3>
        {/* <p id="discovery-source-context" className="mt-1 text-sm text-slate-500">
          {totalSubmissions} submissions by self-reported source. Source association is descriptive, not proof of causation, attendance, or membership.
        </p> */}
        <p className="mt-1 text-xs text-slate-500">
          Rates show their numerator and denominator; denominators below 10 are flagged as small samples.
        </p>
      </div>

<ol className="space-y-4">
  {rankedSources.map((source) => {
    const percentage =
      maximumSubmissions > 0
        ? Math.min((source.submissions / maximumSubmissions) * 100, 100)
        : 0;

    return (
      <li
        key={source.source}
        className=""
      >
        <div className="space-y-1.5">
          <div className="break-words font-semibold text-slate-800">
            {source.source}
          </div>

          <div className="flex items-center gap-x-3">
            <div
              aria-hidden="true"
              className="h-3 flex-1 overflow-hidden bg-slate-100"
            >
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${percentage}%` }}
              />
            </div>

            <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-slate-700">
              <span className="text-[18px]">{source.submissions.toLocaleString()} </span> submissions
            </span>
          </div>
        </div>
      </li>
    );
  })}
</ol>

    </section>
  );
};

export default DiscoverySourceChart;
