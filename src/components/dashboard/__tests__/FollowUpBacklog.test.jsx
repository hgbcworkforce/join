import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import FollowUpBacklog from "../FollowUpBacklog";

const ageBands = [
  { band: "under_1_day", label: "Under 1 day", count: 2 },
  { band: "1_3_days", label: "1-3 days", count: 3 },
  { band: "4_7_days", label: "4-7 days", count: 1 },
  { band: "over_7_days", label: "Over 7 days", count: 4 },
];

describe("follow-up backlog", () => {
  it("shows all selected-range pending-age bands and their aggregate counts", () => {
    render(<FollowUpBacklog ageBands={ageBands} pendingCount={10} />);

    const backlog = screen.getByRole("region", { name: "Pending Follow-ups by Age" });
    expect(within(backlog).getByText("10 currently pending in the selected date range. Age is measured at request time.")).toBeInTheDocument();
    for (const { label } of ageBands) {
      expect(within(backlog).getByText(label)).toBeInTheDocument();
    }
    expect(within(backlog).queryByText("No submissions in this period are currently pending.")).not.toBeInTheDocument();
  });

  it("explains an empty pending backlog while retaining zero-count bands", () => {
    render(
      <FollowUpBacklog
        ageBands={ageBands.map((band) => ({ ...band, count: 0 }))}
        pendingCount={0}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "No submissions in this period are currently pending."
    );
    expect(screen.getByText("Over 7 days")).toBeInTheDocument();
  });
});
