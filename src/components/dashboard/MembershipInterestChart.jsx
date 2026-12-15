import { membershipInterestOptions } from "../../data/membershipInterest";

const responseCategories = [
  { ...membershipInterestOptions[0], color: "#4f46e5" },
  { ...membershipInterestOptions[1], color: "#0d9488" },
  { ...membershipInterestOptions[2], color: "#f59e0b" },
  { value: "no_response", label: "No response", color: "#64748b" },
];

const getSlicePath = (startPercent, endPercent) => {
  const center = 90;
  const radius = 82;
  const startAngle = (startPercent * 3.6 - 90) * (Math.PI / 180);
  const endAngle = (endPercent * 3.6 - 90) * (Math.PI / 180);
  const startX = center + radius * Math.cos(startAngle);
  const startY = center + radius * Math.sin(startAngle);
  const endX = center + radius * Math.cos(endAngle);
  const endY = center + radius * Math.sin(endAngle);
  const largeArc = endPercent - startPercent > 50 ? 1 : 0;

  return `M ${center} ${center} L ${startX} ${startY} A ${radius} ${radius} 0 ${largeArc} 1 ${endX} ${endY} Z`;
};

const getSliceLabelPosition = (startPercent, endPercent, center) => {
  const angle = (((startPercent + endPercent) / 2) * 3.6 - 90) * (Math.PI / 180);
  const radius = 48;

  return {
    x: center + radius * Math.cos(angle),
    y: center + radius * Math.sin(angle),
  };
};

const MembershipInterestChart = ({ responses, totalSubmissions }) => {
  const countsByResponse = new Map(
    responses.map(({ response, count }) => [response, count])
  );
  const rows = responseCategories.map(({ value, label, color }) => {
    const count = countsByResponse.get(value) ?? 0;
    const percent = totalSubmissions === 0 ? null : (count * 100) / totalSubmissions;

    return { value, label, color, count, percent };
  });
  const { slices } = rows
    .filter(({ count }) => count > 0)
    .reduce(
      ({ slices: accumulatedSlices, offset }, row) => ({
        slices: [...accumulatedSlices, { ...row, offset }],
        offset: offset + row.percent,
      }),
      { slices: [], offset: 0 }
    );

  return (
    <section
      aria-describedby="membership-interest-denominator membership-interest-context"
      aria-labelledby="membership-interest-heading"
      className="w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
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
          These are expressed interests, not confirmed membership or proof of contact, visits, or integration.
        </p>
      </div>

      <div className="mx-auto w-full max-w-xs">
        <div className="relative w-full">
          <svg
            aria-describedby="membership-interest-chart-description"
            aria-label="Membership interest responses pie chart"
            className="h-auto w-full"
            role="group"
            viewBox="0 0 180 180"
          >
            <desc id="membership-interest-chart-description">
              {totalSubmissions === 0
                ? "No submissions in this period."
                : rows.map(({ label, count, percent }) =>
                  `${label}: ${count} ${count === 1 ? "submission" : "submissions"}, ${percent.toFixed(1)}%`
                ).join(". ")}
            </desc>
            {totalSubmissions === 0 && (
              <circle cx="70" cy="70" fill="#e2e8f0" r="82" />
            )}
            {slices.map(({ value, label, color, count, percent, offset }) => {
              const center = count === totalSubmissions ? 70 : 90;
              const position = getSliceLabelPosition(offset, offset + percent, center);

              return (
                <g key={value}>
                  {count === totalSubmissions ? (
                    <circle
                      aria-label={`${label}: ${count} ${count === 1 ? "submission" : "submissions"}, ${percent.toFixed(1)}%`}
                      cx="70"
                      cy="70"
                      fill={color}
                      r="82"
                    />
                  ) : (
                    <path
                      aria-label={`${label}: ${count} ${count === 1 ? "submission" : "submissions"}, ${percent.toFixed(1)}%`}
                      d={getSlicePath(offset, offset + percent)}
                      fill={color}
                    />
                  )}
                  <text
                    aria-hidden="true"
                    dominantBaseline="middle"
                    fill="white"
                    fontSize="12"
                    fontWeight="700"
                    paintOrder="stroke"
                    stroke="#0f172a"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    textAnchor="middle"
                    x={position.x}
                    y={position.y}
                  >
                    {count}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

        <ul
          aria-label="Membership interest response legend"
          className="mt-4 grid grid-cols-1 gap-y-2 text-sm sm:grid-cols-2"
        >
          {rows.map(({ value, label, color }) => (
            <li key={value} className="flex items-center gap-2 text-slate-700">
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0"
                style={{ backgroundColor: color }}
              />
              {label}
            </li>
          ))}
        </ul>
    </section>
  );
};

export default MembershipInterestChart;
