import { useState, useEffect } from 'react';
import API from '../../api/axios';
import {
  FaFileImport,
  FaDatabase,
  FaCalendarDay,
  FaUserCheck,
  FaShareNodes,
} from "react-icons/fa6";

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

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6 w-full">
      {/* Total Submissions */}
      <div className="group flex flex-col items-start p-4 sm:p-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 cursor-default">
        <div className="p-2.5 sm:p-3 bg-blue-50 text-blue-600 rounded-xl mb-3 sm:mb-4">
          <FaFileImport className="text-2xl sm:text-3xl" />
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="text-slate-500 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            Total Submissions
          </h3>
          <p className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight">
            {loading || !metrics ? "..." : metrics.totalSubmissions}
          </p>
        </div>
      </div>

      {/* Retained Submissions */}
      <div className="group flex flex-col items-start p-4 sm:p-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 cursor-default">
        <div className="p-2.5 sm:p-3 bg-cyan-50 text-cyan-600 rounded-xl mb-3 sm:mb-4">
          <FaDatabase className="text-2xl sm:text-3xl" />
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="text-slate-500 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            Retained Submissions
          </h3>
          <p className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight" title="Within the 13-month retention window">
            {loading || !metrics ? "..." : metrics.retainedSubmissions}
          </p>
        </div>
      </div>

      {/* Submissions Today */}
      <div className="group flex flex-col items-start p-4 sm:p-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 cursor-default">
        <div className="p-2.5 sm:p-3 bg-green-50 text-green-600 rounded-xl mb-3 sm:mb-4">
          <FaCalendarDay className="text-2xl sm:text-3xl" />
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="text-slate-500 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            Submissions Today (Africa/Lagos)
          </h3>
          <p className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight">
            {loading || !metrics ? "..." : metrics.dailySubmissions}
          </p>
        </div>
      </div>

      {/* Follow-up Completion */}
      <div className="group flex flex-col items-start p-4 sm:p-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 cursor-default">
        <div className="p-2.5 sm:p-3 bg-purple-50 text-purple-600 rounded-xl mb-3 sm:mb-4">
          <FaUserCheck className="text-2xl sm:text-3xl" />
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="text-slate-500 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            Follow-up Completion
          </h3>
          <p className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight">
            {loading || !metrics ? "..." : `${metrics.followUpCompletion}%`}
          </p>
        </div>
      </div>

      {/* Top Discovery Channel */}
      <div className="group flex flex-col items-start p-4 sm:p-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 cursor-default">
        <div className="p-2.5 sm:p-3 bg-orange-50 text-orange-600 rounded-xl mb-3 sm:mb-4">
          <FaShareNodes className="text-2xl sm:text-3xl" />
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="text-slate-500 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            Top Discovery Channel
          </h3>
          <div className="flex space-x-1.5 items-baseline">
            <p className="text-slate-700 text-base sm:text-lg font-bold capitalize truncate max-w-[140px]" title={metrics?.topDiscoverySource}>
              {loading || !metrics ? "..." : metrics.topDiscoverySource}
            </p>
            <p className="text-slate-900 text-2xl sm:text-3xl font-extrabold tracking-tight">
              {loading || !metrics ? "" : `${metrics.topDiscoveryShare}%`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MetricsCards;