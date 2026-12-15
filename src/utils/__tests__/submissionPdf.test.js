import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportSubmissionsToPdf } from "../submissionPdf";

const { mockAutoTable, mockDocument, mockJsPDF } = vi.hoisted(() => {
  const document = {
    setProperties: vi.fn(),
    setFontSize: vi.fn(),
    text: vi.fn(),
    save: vi.fn(),
    setPage: vi.fn(),
    internal: {
      getNumberOfPages: vi.fn(() => 2),
      pageSize: {
        getWidth: vi.fn(() => 842),
        getHeight: vi.fn(() => 595),
      },
    },
  };

  return {
    mockAutoTable: vi.fn(),
    mockDocument: document,
    mockJsPDF: vi.fn(function PdfDocument() {
      return document;
    }),
  };
});

vi.mock("jspdf", () => ({ jsPDF: mockJsPDF }));
vi.mock("jspdf-autotable", () => ({ default: mockAutoTable }));

describe("submission PDF generation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a landscape PDF with selected fields and horizontal page breaks", () => {
    exportSubmissionsToPdf({
      submissions: [{
        fullName: "Ada Guest",
        membershipInterest: "interested",
        assignedTo: "member-1",
        createdAt: "2026-12-01T10:00:00.000Z",
        prayerRequests: "For my family",
      }],
      selectedColumnKeys: [
        "fullName",
        "membershipInterest",
        "assignedTo",
        "createdAt",
        "prayerRequests",
      ],
      assignableMembers: [{ id: "member-1", fullName: "Team Member" }],
      dateFrom: "2026-12-01",
      dateTo: "2026-12-15",
    });

    expect(mockJsPDF).toHaveBeenCalledWith({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
    });
    const options = mockAutoTable.mock.calls[0][1];
    expect(options.columns.map(({ header }) => header)).toEqual([
      "Guest name",
      "Membership interest",
      "Prayer requests",
      "Submission date",
      "Assigned to",
    ]);
    expect(options.body[0]).toMatchObject({
      fullName: "Ada Guest",
      membershipInterest: "Yes, please contact me",
      assignedTo: "Team Member",
      prayerRequests: "For my family",
    });
    expect(options.horizontalPageBreak).toBe(true);
    expect(options.horizontalPageBreakRepeat).toBe("fullName");
    expect(mockDocument.text).toHaveBeenCalledWith(
      "Date range (Africa/Lagos): 2026-12-01 to 2026-12-15",
      28,
      57
    );
    expect(mockDocument.save).toHaveBeenCalledWith(expect.stringMatching(/^hgbc_submissions_\d{4}-\d{2}-\d{2}\.pdf$/));
    expect(mockDocument.setPage).toHaveBeenCalledTimes(2);
  });

  it("rejects generating a PDF with no selected columns", () => {
    expect(() => exportSubmissionsToPdf({
      submissions: [],
      selectedColumnKeys: [],
      assignableMembers: [],
    })).toThrow("Select at least one column to export.");
    expect(mockJsPDF).not.toHaveBeenCalled();
  });
});
