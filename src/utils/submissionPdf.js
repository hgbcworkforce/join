import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { submissionPdfColumnGroups } from "./submissionPdfColumns";

export const exportSubmissionsToPdf = ({
  submissions,
  selectedColumnKeys,
  assignableMembers,
  dateFrom,
  dateTo,
}) => {
  const selectedColumns = submissionPdfColumnGroups
    .flatMap(({ columns }) => columns)
    .filter(({ key }) => selectedColumnKeys.includes(key));

  if (selectedColumns.length === 0) {
    throw new Error("Select at least one column to export.");
  }

  const document = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const generatedAt = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date());

  document.setProperties({ title: "HGBC Submission Export" });
  document.setFontSize(15);
  document.text("First Timer Submissions", 28, 30);
  document.setFontSize(8);
  document.text(`${submissions.length} submissions`, 28, 45);
  document.text(
    `Date range (Africa/Lagos): ${dateFrom || "Any"} to ${dateTo || "Any"}`,
    28,
    57
  );
  document.text(`Exported ${generatedAt}`, 28, 69);

  const tableColumns = selectedColumns.map(({ key, label }) => ({ header: label, dataKey: key }));
  const body = submissions.map((submission) => Object.fromEntries(
    selectedColumns.map(({ key, value }) => [
      key,
      String(value(submission, assignableMembers) ?? ""),
    ])
  ));

  autoTable(document, {
    columns: tableColumns,
    body,
    startY: 78,
    margin: { top: 78, right: 28, bottom: 28, left: 28 },
    styles: { fontSize: 7, cellPadding: 4, overflow: "linebreak" },
    headStyles: { fillColor: [15, 37, 72], textColor: 255 },
    horizontalPageBreak: true,
    horizontalPageBreakRepeat: selectedColumns.some(({ key }) => key === "fullName")
      ? "fullName"
      : selectedColumns[0].key,
    horizontalPageBreakBehaviour: "afterAllRows",
    showHead: "everyPage",
  });

  const pageCount = document.internal.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    document.setPage(pageNumber);
    document.setFontSize(7);
    document.text(
      `Page ${pageNumber} of ${pageCount}`,
      document.internal.pageSize.getWidth() - 28,
      document.internal.pageSize.getHeight() - 12,
      { align: "right" }
    );
  }

  document.save(`hgbc_submissions_${new Date().toISOString().slice(0, 10)}.pdf`);
};
