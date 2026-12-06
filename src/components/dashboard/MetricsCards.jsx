import { createElement } from "react";
import {
  CalendarDays,
  Clock3,
  ClipboardList,
  Compass,
  ListChecks,
  PhoneCall,
} from "lucide-react";

const MetricCard = ({ title, icon: Icon, iconClassName, value, detail }) => (
  <div className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
    <div className="min-w-0">
      <h3 className="text-sm font-medium text-slate-500">{title}</h3>
      <p className="mt-3 truncate text-2xl font-extrabold tracking-tight text-slate-900" title={value}>
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
    <div className={`shrink-0 rounded-xl p-2.5 ${iconClassName}`}>
      {createElement(Icon, { "aria-hidden": true, className: "h-6 w-6" })}
    </div>
  </div>
);

const formatComparison = (current, previous) => {
  const difference = current - previous;
  if (difference === 0) return "No change from the previous period";
  if (previous === 0) return "No submissions in the previous period";

  const percentage = Math.abs((difference / previous) * 100).toFixed(1);
  return `${difference > 0 ? "+" : "-"}${percentage}% vs previous period`;
};

const MetricsCards = ({ analytics }) => {
  const { current, previous } = analytics;
  const { followUpCoverage, followUpOutcomes } = current;
  const topSource = current.discoverySources
    .filter(({ count }) => count > 0)
    .sort((left, right) => right.count - left.count || left.source.localeCompare(right.source))[0];

  const cards = [
    {
      title: "New Submissions",
      icon: CalendarDays,
      iconClassName: "bg-blue-50 text-blue-600",
      value: current.submissions,
      detail: formatComparison(current.submissions, previous.submissions),
    },
    {
      title: "Pending Follow-ups",
      icon: ClipboardList,
      iconClassName: "bg-amber-50 text-amber-600",
      value: current.pendingFollowUps,
      detail: "In this period; currently pending",
    },
    {
      title: "24-hour Follow-up Coverage",
      icon: ListChecks,
      iconClassName: "bg-purple-50 text-purple-600",
      value: `${followUpCoverage.percent}%`,
      detail: `${followUpCoverage.onTime} of ${followUpCoverage.eligible} eligible submissions met the target; ${followUpCoverage.notYetDue} not yet due`,
    },
    {
      title: "Median First Attempt",
      icon: Clock3,
      iconClassName: "bg-cyan-50 text-cyan-600",
      value: current.medianResponseMinutes === null
        ? "—"
        : `${current.medianResponseMinutes} min`,
      detail: current.medianResponseMinutes === null
        ? "No recorded contact attempts in this period"
        : "From submission to first logged contact attempt",
    },
    {
      title: "Attempted / Connected",
      icon: PhoneCall,
      iconClassName: "bg-green-50 text-green-600",
      value: `${followUpOutcomes.attemptedSubmissions} / ${followUpOutcomes.connectedSubmissions}`,
      detail: "Unique submissions attempted / reached, callback requested, or not interested",
    },
    {
      title: "Top Discovery Source",
      icon: Compass,
      iconClassName: "bg-orange-50 text-orange-600",
      value: topSource?.source || "None",
      detail: topSource ? `${topSource.count} submissions` : "No submissions in this period",
    },
  ];

  return (
    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 sm:gap-6">
      {cards.map(({ title, ...cardProps }) => (
        <MetricCard key={title} title={title} {...cardProps} />
      ))}
    </div>
  );
};

export default MetricsCards;
