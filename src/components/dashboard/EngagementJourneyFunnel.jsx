const cohortColors = ["bg-teal-600", "bg-indigo-600", "bg-violet-600", "bg-sky-600"];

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
      <>
        <ul aria-label="Monthly cohorts" className="mb-5 flex flex-wrap gap-3">
          {journey.cohorts.map((cohort, index) => (
            <li
              key={cohort.cohortStartDate}
              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
            >
              <span aria-hidden="true" className={`h-3 w-3 rounded-sm ${cohortColors[index % cohortColors.length]}`} />
              <span className="font-semibold text-slate-800">
                {formatCohort(cohort.cohortStartDate)}
              </span>
              <span className="text-slate-600">{cohort.submissions} submissions</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  cohort.complete
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {cohort.complete ? "90-day window complete" : "Incomplete cohort"}
              </span>
            </li>
          ))}
        </ul>

        {journey.cohorts.some((cohort) => !cohort.complete) && (
          <p className="mb-4 text-xs text-amber-800">
            Counts are observed so far; percentages are withheld until every submission has a full 90-day window.
          </p>
        )}

        <ol className="space-y-5">
          {journey.cohorts[0].stages.map((stage, stageIndex) => (
            <li key={stage.stage}>
              <h4 className="mb-2 font-semibold text-slate-700">{stage.label}</h4>
              <ul
                className="grid gap-3"
                style={{ gridTemplateColumns: `repeat(${journey.cohorts.length}, minmax(0, 1fr))` }}
              >
                {journey.cohorts.map((cohort, cohortIndex) => {
                  const cohortStage = cohort.stages[stageIndex];
                  const percentage = cohort.complete
                    ? cohortStage.percent
                    : (cohortStage.reached / cohort.submissions) * 100;

                  return (
                    <li
                      key={cohort.cohortStartDate}
                      className="min-w-0"
                    >
                      <div
                        aria-hidden="true"
                        className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                      >
                        <div
                          className={`h-full rounded-full ${cohortColors[cohortIndex % cohortColors.length]}`}
                          style={{ width: `${percentage ?? 0}%` }}
                        />
                      </div>
                      <span className="mt-1 block truncate text-right text-xs font-medium tabular-nums text-slate-600">
                        {cohort.complete
                          ? `${cohortStage.reached} / ${cohortStage.denominator} (${cohortStage.percent}%)`
                          : `${cohortStage.reached} observed`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      </>
    )}
  </section>
);

export default EngagementJourneyFunnel;
