import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MembershipInterestChart from "../MembershipInterestChart";

describe("membership interest chart", () => {
  it("shows all four states as counts and percentages of all selected submissions", () => {
    render(
      <MembershipInterestChart
        responses={[
          { response: "interested", count: 1 },
          { response: "more_info", count: 2 },
          { response: "not_now", count: 1 },
          { response: "no_response", count: 1 },
        ]}
        totalSubmissions={5}
      />
    );

    const region = screen.getByRole("region", { name: "Membership Interest Responses" });
    const rows = within(region).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText("Yes, please contact me")).toBeInTheDocument();
    expect(within(rows[0]).getByText("1 submission (20.0%)")).toBeInTheDocument();
    expect(within(rows[1]).getByText("I'd like more information first")).toBeInTheDocument();
    expect(within(rows[1]).getByText("2 submissions (40.0%)")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Not at this time")).toBeInTheDocument();
    expect(within(rows[2]).getByText("1 submission (20.0%)")).toBeInTheDocument();
    expect(within(rows[3]).getByText("No response")).toBeInTheDocument();
    expect(within(rows[3]).getByText("1 submission (20.0%)")).toBeInTheDocument();
    expect(screen.getByText(/not confirmed membership/)).toBeInTheDocument();
    expect(screen.getByText(/does not imply consent to broader communications/)).toBeInTheDocument();
  });

  it("keeps all categories visible and omits percentages for an empty period", () => {
    render(<MembershipInterestChart responses={[]} totalSubmissions={0} />);

    const region = screen.getByRole("region", { name: "Membership Interest Responses" });
    expect(within(region).getAllByRole("listitem")).toHaveLength(4);
    expect(within(region).getAllByText("0 submissions (—)")).toHaveLength(4);
    expect(screen.getByText("No submissions in this period; percentages are unavailable.")).toBeInTheDocument();
  });
});
