import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Submissions from "../Submissions";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../../api/axios", () => ({
  default: { get: mockGet },
}));

vi.mock("../../../context/useAuth", () => ({
  useAuth: () => ({ user: { role: "admin" } }),
}));

vi.mock("../../../components/dashboard/SubmissionModal", () => ({
  default: () => null,
}));

describe("submissions date filters", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockImplementation((path) => {
      if (path === "/users") return Promise.resolve({ data: { data: [] } });
      return Promise.resolve({
        data: {
          data: [],
          pagination: { total: 0, page: 1, totalPages: 0 },
        },
        headers: {},
      });
    });
  });

  it("filters the submission list by an inclusive date range", async () => {
    render(<Submissions />);
    await screen.findByText("No submissions matching your filter criteria.");

    fireEvent.change(screen.getByLabelText("Submission date from"), {
      target: { value: "2026-12-10" },
    });
    fireEvent.change(screen.getByLabelText("Submission date to"), {
      target: { value: "2026-12-15" },
    });

    await waitFor(() => {
      const listRequests = mockGet.mock.calls.filter(([path]) => path === "/first-timers");
      expect(listRequests.at(-1)[1].params).toMatchObject({
        page: 1,
        dateFrom: "2026-12-10",
        dateTo: "2026-12-15",
      });
    });

    expect(screen.getByText(/One date filters that day/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear dates" })).toBeInTheDocument();
  });

  it("treats a single selected date as that whole calendar day", async () => {
    render(<Submissions />);
    await screen.findByText("No submissions matching your filter criteria.");

    fireEvent.change(screen.getByLabelText("Submission date from"), {
      target: { value: "2026-12-10" },
    });

    await waitFor(() => {
      const listRequests = mockGet.mock.calls.filter(([path]) => path === "/first-timers");
      expect(listRequests.at(-1)[1].params).toMatchObject({
        dateFrom: "2026-12-10",
        dateTo: "2026-12-10",
      });
    });
  });
});
