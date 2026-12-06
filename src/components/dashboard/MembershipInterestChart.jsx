import { membershipInterestOptions } from "../../data/membershipInterest";

const responseCategories = [
  ...membershipInterestOptions,
  { value: "no_response", label: "No response" },
];

const MembershipInterestChart = ({ responses, totalSubmissions }) => {
  const countsByResponse = new Map(
    responses.map(({ response, count }) => [response, count])
  );
  const rows = responseCategories.map(({ value, label }) => {
    const count = countsByResponse.get(value) ?? 0;
    const percent = totalSubmissions === 0 ? null : (count * 100) / totalSubmissions;

    return { value, label, count, percent };
  });

  return (
    <section
      aria-describedby="membership-interest-denominator membership-interest-context"
      aria-labelledby="membership-interest-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5">
        <h3 id="membership-interest-heading" className="text-base font-bold text-slate-800">
          Membership Interest Responses
        </h3>
        <p id="membership-interest-denominator" className="mt-1 text-sm text-slate-500">
          {totalSubmissions === 0
            ? "No submissions in this period; percentages are unavailable."
            : `Percentages use all ${totalSubmissions} selected-period submissions, including No response.`}
        </p>
        <p id="membership-interest-context" className="mt-1 text-xs text-slate-500">
          These are expressed interests, not confirmed membership or proof of contact, visits, or integration. Yes, please contact me applies to the submitted request and does not imply consent to broader communications.
        </p>
      </div>

      <ul className="space-y-4">
        {rows.map(({ value, label, count, percent }) => (
          <li key={value}>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h4 className="font-medium text-slate-800">{label}</h4>
              <span className="text-sm font-semibold tabular-nums text-slate-700">
                {count} {count === 1 ? "submission" : "submissions"} (
                {percent === null ? "—" : `${percent.toFixed(1)}%`})
              </span>
            </div>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600"
                style={{ width: `${percent ?? 0}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default MembershipInterestChart;
