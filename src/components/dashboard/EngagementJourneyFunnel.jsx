const formatCohort = (cohortStartDate) => new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
  timeZone: "Africa/Lagos",
}).format(new Date(`${cohortStartDate}T12:00:00.000Z`));

const EngagementJourneyFunnel = ({ journey }) => (
  <section
    aria-describedby="engagement-journey-context"
    aria-labelledby="engagement-journey-heading"
    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
  >
    <div className="mb-5">
      <h3 id="engagement-journey-heading" className="text-base font-bold text-slate-800">
        Guest Engagement Journey
      </h3>
      <p id="engagement-journey-context" className="mt-1 text-sm text-slate-500">
        Monthly submission cohorts. Each stage counts guests who reached it within 90 days; rates use all submissions in a fully observed cohort. Stages may be skipped.
      </p>
    </div>

    {journey.cohorts.length === 0 ? (
      <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
        No submissions were recorded during this period.
      </p>
    ) : (
      <div className="space-y-5">
        {journey.cohorts.map((cohort) => (
          <section
            key={cohort.cohortStartDate}
            aria-labelledby={`engagement-cohort-${cohort.cohortStartDate}`}
            className="rounded-xl border border-slate-200 p-4"
          >
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h4
                id={`engagement-cohort-${cohort.cohortStartDate}`}
                className="font-semibold text-slate-800"
              >
                {formatCohort(cohort.cohortStartDate)}
              </h4>
              <span className="text-sm text-slate-600">
                {cohort.submissions} submissions / {cohort.complete
                  ? "90-day window complete"
                  : "Incomplete cohort"}
              </span>
            </div>

            {!cohort.complete && (
              <p className="mb-4 text-xs text-amber-800">
                Counts are observed so far; percentages are withheld until every submission has a full 90-day window.
              </p>
            )}

            <ol className="space-y-4">
              {cohort.stages.map((stage) => (
                <li key={stage.stage}>
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="font-medium text-slate-700">{stage.label}</span>
                    <span className="text-sm font-semibold tabular-nums text-slate-700">
                      {cohort.complete
                        ? `${stage.reached} / ${stage.denominator} (${stage.percent}%)`
                        : `${stage.reached} observed`}
                    </span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-teal-600"
                      style={{ width: `${stage.percent ?? 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    )}
  </section>
);

export default EngagementJourneyFunnel;
