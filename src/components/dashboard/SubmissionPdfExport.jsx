import { useState } from "react";
import API from "../../api/axios";
import {
  defaultSubmissionPdfColumnKeys,
  submissionPdfColumnGroups,
} from "../../utils/submissionPdfColumns";

const pageSize = 100;

const SubmissionPdfExport = ({
  search,
  status,
  followUpStatus,
  dateFrom,
  dateTo,
  assignableMembers,
  onAlert,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedColumnKeys, setSelectedColumnKeys] = useState(defaultSubmissionPdfColumnKeys);
  const allColumns = submissionPdfColumnGroups.flatMap(({ columns }) => columns);

  const toggleColumn = (key) => {
    setSelectedColumnKeys((current) => (
      current.includes(key)
        ? current.filter((selectedKey) => selectedKey !== key)
        : [...current, key]
    ));
  };

  const fetchMatchingSubmissions = async () => {
    const submissions = [];
    let totalPages = 1;

    for (let page = 1; page <= totalPages; page += 1) {
      const response = await API.get("/first-timers", {
        params: {
          page,
          limit: pageSize,
          search,
          status,
          followUpStatus,
          dateFrom,
          dateTo,
        },
      });
      const result = response.data;
      if (
        !Array.isArray(result?.data) ||
        !Number.isSafeInteger(result.pagination?.totalPages) ||
        result.pagination.totalPages < 0 ||
        result.pagination.page !== page
      ) {
        throw new Error("The submissions response was incomplete. Please try again.");
      }

      totalPages = Math.max(totalPages, result.pagination.totalPages);
      submissions.push(...result.data);
    }

    return submissions;
  };

  const handleGeneratePdf = async () => {
    if (selectedColumnKeys.length === 0) return;

    setIsExporting(true);
    try {
      const submissions = await fetchMatchingSubmissions();
      const { exportSubmissionsToPdf } = await import("../../utils/submissionPdf");
      exportSubmissionsToPdf({
        submissions,
        selectedColumnKeys,
        assignableMembers,
        dateFrom,
        dateTo,
      });
      onAlert("success", "Filtered submissions exported to PDF successfully.");
      setIsOpen(false);
    } catch (error) {
      console.error("PDF export failed", error);
      onAlert(
        "error",
        error.response?.data?.message || error.message || "Failed to export PDF. Please try again."
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md disabled:opacity-50 cursor-pointer min-h-[42px]"
      >
        <span>Export PDF</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-3 sm:p-4">
          <section
            aria-labelledby="submission-pdf-heading"
            aria-modal="true"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="submission-pdf-heading" className="text-lg font-bold text-slate-900">
                  Export submissions to PDF
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Choose columns to include. All submissions matching the current search and filters will be exported; wide selections split across landscape pages.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close PDF export"
                disabled={isExporting}
                onClick={() => setIsOpen(false)}
                className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <div className="my-4 flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 py-3">
              <span className="text-sm font-medium text-slate-600">
                {selectedColumnKeys.length} of {allColumns.length} columns selected
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedColumnKeys(allColumns.map(({ key }) => key))}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedColumnKeys(defaultSubmissionPdfColumnKeys)}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Reset defaults
                </button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              {submissionPdfColumnGroups.map(({ label, columns }) => (
                <fieldset key={label} className="space-y-2">
                  <legend className="mb-2 text-sm font-bold text-slate-800">{label}</legend>
                  {columns.map(({ key, label: columnLabel }) => (
                    <label key={key} className="flex items-start gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={selectedColumnKeys.includes(key)}
                        onChange={() => toggleColumn(key)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span>{columnLabel}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setIsOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isExporting || selectedColumnKeys.length === 0}
                onClick={handleGeneratePdf}
                className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isExporting ? "Preparing PDF..." : "Generate PDF"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
};

export default SubmissionPdfExport;
