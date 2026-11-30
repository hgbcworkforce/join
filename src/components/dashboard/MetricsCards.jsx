import { createElement, useEffect, useState } from "react";
import API from "../../api/axios";
import { CalendarCheck, Compass, ListCheck, UserRoundGroup, UserRoundPlus } from "lucide-react";

const MetricCard = ({
  title,
  icon: Icon,
  iconClassName,
  value,
  valueTitle,
  secondaryValue,
  secondaryTitle,
}) => (
  <div className="group flex items-start justify-between p-4 sm:p-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm transition-all duration-300  cursor-default">
    <div className="flex flex-col space-y-3">
      <h3 className="text-slate-500 text-sm font-medium">
        {title}
      </h3>
      {secondaryValue !== undefined ? (
        <div className="flex space-x-1.5 items-baseline">
          <p
            className="text-slate-700 text-base sm:text-lg font-bold capitalize truncate max-w-[140px]"
            title={secondaryTitle}
          >
            {secondaryValue}
          </p>
          <p className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight">
            {value}
          </p>
        </div>
      ) : (
        <p
          className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight"
          title={valueTitle}
        >
          {value}
        </p>
      )}
    </div>
    <div className={`p-2.5 sm:p-3 rounded-xl mb-3 sm:mb-4 ${iconClassName}`}>
      {createElement(Icon, { className: "text-2xl sm:text-3xl" })}
    </div>
  </div>
);

const MetricsCards = () => {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const res = await API.get("/metrics");
        const data = res.data?.data;
        if (
          !data ||
          typeof data.totalSubmissions !== "number" ||
          typeof data.totalAccounts !== "number" ||
          typeof data.retainedSubmissions !== "number" ||
          typeof data.dailySubmissions !== "number" ||
          typeof data.followedUp !== "number" ||
          typeof data.followUpCompletion !== "number" ||
          typeof data.topDiscoverySource !== "string" ||
          typeof data.topDiscoveryCount !== "number" ||
          typeof data.topDiscoveryShare !== "number" ||
          !data.discoverySourcesBreakdown ||
          typeof data.discoverySourcesBreakdown !== "object" ||
          Array.isArray(data.discoverySourcesBreakdown)
        ) {
          throw new Error("Metrics endpoint returned an invalid response.");
        }
        setMetrics(data);
      } catch {
        setUnavailable(true);
      } finally {
        setLoading(false);
      }
    };

    fetchMetrics();
  }, []);

  if (unavailable) {
    return (
      <div
        role="alert"
        className="w-full rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-800"
      >
        Dashboard metrics are unavailable right now. Please try again later.
      </div>
    );
  }

  const isReady = !loading && Boolean(metrics);

  const cardConfigs = [
    {
      key: "totalSubmissions",
      title: "Total Submissions",
      icon: UserRoundGroup,
      iconClassName: "bg-blue-50 text-blue-600",
      value: isReady ? metrics.totalSubmissions : "...",
    },
    {
      key: "dailySubmissions",
      title: "Submissions Today",
      icon: CalendarCheck,
      iconClassName: "bg-green-50 text-green-600",
      value: isReady ? metrics.dailySubmissions : "...",
    },
    {
      key: "followUpCompletion",
      title: "Follow-up Completion",
      icon: ListCheck,
      iconClassName: "bg-purple-50 text-purple-600",
      value: isReady ? `${metrics.followUpCompletion}%` : "...",
    },
    {
      key: "topDiscoveryChannel",
      title: "Top Discovery Channel",
      icon: Compass,
      iconClassName: "bg-orange-50 text-orange-600",
      secondaryValue: isReady ? metrics.topDiscoverySource : "...",
      secondaryTitle: metrics?.topDiscoverySource,
      value: isReady ? `${metrics.topDiscoveryShare}%` : "",
    },
    {
      key: "totalAccounts",
      title: "Total Accounts",
      icon: UserRoundPlus,
      iconClassName: "bg-cyan-50 text-cyan-600",
      value: isReady ? metrics.totalAccounts : "...",
      valueTitle: "All staff accounts",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6 w-full">
      {cardConfigs.map(({ key, ...cardProps }) => (
        <MetricCard key={key} {...cardProps} />
      ))}
    </div>
  );
};

export default MetricsCards;
