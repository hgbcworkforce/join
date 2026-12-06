const smallSampleThreshold = 10;

const formatRate = (numerator, denominator, percent, emptyLabel) => (
  denominator === 0
    ? emptyLabel
    : `${numerator} / ${denominator} (${percent}%)`
);

const SampleContext = ({ denominator }) => (
  denominator > 0 && denominator < smallSampleThreshold ? (
    <span
      aria-label="Small sample: denominator below 10"
      className="ml-2 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800"
    >
      Small sample
    </span>
  ) : null
);

const DiscoverySourceChart = ({ sources }) => {
  const rankedSources = [...sources].sort(
    (left, right) => right.submissions - left.submissions || left.source.localeCompare(right.source)
  );
  const maximumSubmissions = Math.max(...rankedSources.map(({ submissions }) => submissions), 1);
  const totalSubmissions = rankedSources.reduce(
    (total, source) => total + source.submissions,
    0
  );

  return (
    <section
      aria-describedby="discovery-source-context"
      aria-labelledby="discovery-source-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5">
        <h3 id="discovery-source-heading" className="text-base font-bold text-slate-800">
          Discovery Source Performance
        </h3>
        <p id="discovery-source-context" className="mt-1 text-sm text-slate-500">
          {totalSubmissions} submissions by self-reported source. Source association is descriptive, not proof of causation, attendance, or membership.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Rates show their numerator and denominator; denominators below 10 are flagged as small samples.
        </p>
      </div>

      <ol className="space-y-5">
        {rankedSources.map((source) => (
          <li key={source.source} className="border-b border-slate-100 pb-4 last:border-b-0 last:pb-0">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h4 className="font-semibold text-slate-800">{source.source}</h4>
              <span className="text-sm font-semibold tabular-nums text-slate-700">
                {source.submissions} submissions
              </span>
            </div>
            <div aria-hidden="true" className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{ width: `${(source.submissions / maximumSubmissions) * 100}%` }}
              />
            </div>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">
                  24-hour coverage
                  <SampleContext denominator={source.eligible} />
                </dt>
                <dd className="font-medium text-slate-700">
                  {formatRate(
                    source.onTime,
                    source.eligible,
                    source.coveragePercent,
                    "No eligible submissions"
                  )}
                  {source.notYetDue > 0 && (
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      {source.notYetDue} not yet due
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">
                  Connected outcomes
                  <SampleContext denominator={source.attemptedSubmissions} />
                </dt>
                <dd className="font-medium text-slate-700">
                  {formatRate(
                    source.connectedSubmissions,
                    source.attemptedSubmissions,
                    source.connectedPercent,
                    "No recorded attempts"
                  )}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default DiscoverySourceChart;
