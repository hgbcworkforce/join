const ageBandColors = {
  under_1_day: "bg-green-600",
  "1_3_days": "bg-amber-500",
  "4_7_days": "bg-orange-500",
  over_7_days: "bg-red-600",
};

const FollowUpBacklog = ({ ageBands, pendingCount }) => {
  const maximumCount = Math.max(...ageBands.map(({ count }) => count), 1);

  return (
    <section
      aria-labelledby="follow-up-backlog-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-4">
        <h3 id="follow-up-backlog-heading" className="text-base font-bold text-slate-800">
          Pending Follow-ups by Age
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          {pendingCount} currently pending in the selected date range. Age is measured at request time.
        </p>
      </div>

      <ol className="space-y-4">
        {ageBands.map(({ band, label, count }) => (
          <li key={band}>
            <div className="mb-1 flex items-center justify-between gap-3 text-sm">
              <span className="font-medium text-slate-700">{label}</span>
              <span className="tabular-nums text-slate-600">{count}</span>
            </div>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${ageBandColors[band]}`}
                style={{ width: `${(count / maximumCount) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ol>

      {pendingCount === 0 && (
        <p className="mt-4 text-sm text-slate-500" role="status">
          No submissions in this period are currently pending.
        </p>
      )}
    </section>
  );
};

export default FollowUpBacklog;
