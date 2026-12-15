import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SubmissionPdfExport from "../SubmissionPdfExport";

const { mockGet, mockExportPdf } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockExportPdf: vi.fn(),
}));

vi.mock("../../../api/axios", () => ({
  default: { get: mockGet },
}));

vi.mock("../../../utils/submissionPdf", () => {
  return { exportSubmissionsToPdf: mockExportPdf };
});

describe("submission PDF export", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockExportPdf.mockReset();
  });

  it("exports all pages matching the active filters with selected columns", async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      id: `submission-${index + 1}`,
      fullName: `Guest ${index + 1}`,
    }));
    const lastPage = [{ id: "submission-101", fullName: "Guest 101" }];
    mockGet
      .mockResolvedValueOnce({
        data: { data: firstPage, pagination: { page: 1, totalPages: 2 } },
      })
      .mockResolvedValueOnce({
        data: { data: lastPage, pagination: { page: 2, totalPages: 2 } },
      });
    const onAlert = vi.fn();

    render(
      <SubmissionPdfExport
        search="guest"
        status="student"
        followUpStatus="pending"
        dateFrom="2026-12-01"
        dateTo="2026-12-15"
        assignableMembers={[]}
        onAlert={onAlert}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Export PDF" }));
    const dialog = screen.getByRole("dialog", { name: "Export submissions to PDF" });
    expect(within(dialog).getByLabelText("Guest name")).toBeChecked();
    expect(within(dialog).getByLabelText("Prayer requests")).not.toBeChecked();
    fireEvent.click(within(dialog).getByLabelText("Prayer requests"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Generate PDF" }));

    await waitFor(() => expect(mockExportPdf).toHaveBeenCalledOnce());
    expect(mockGet).toHaveBeenNthCalledWith(1, "/first-timers", {
      params: {
        page: 1,
        limit: 100,
        search: "guest",
        status: "student",
        followUpStatus: "pending",
        dateFrom: "2026-12-01",
        dateTo: "2026-12-15",
      },
    });
    expect(mockGet).toHaveBeenNthCalledWith(2, "/first-timers", {
      params: {
        page: 2,
        limit: 100,
        search: "guest",
        status: "student",
        followUpStatus: "pending",
        dateFrom: "2026-12-01",
        dateTo: "2026-12-15",
      },
    });
    const [{ submissions, selectedColumnKeys, dateFrom, dateTo }] = mockExportPdf.mock.calls[0];
    expect(submissions).toHaveLength(101);
    expect(selectedColumnKeys).toContain("prayerRequests");
    expect(dateFrom).toBe("2026-12-01");
    expect(dateTo).toBe("2026-12-15");
    expect(onAlert).toHaveBeenCalledWith(
      "success",
      "Filtered submissions exported to PDF successfully."
    );
  });
});
