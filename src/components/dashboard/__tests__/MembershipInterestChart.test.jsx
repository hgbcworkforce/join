import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MembershipInterestChart from "../MembershipInterestChart";

describe("membership interest chart", () => {
  it("shows each response count permanently on its pie slice", () => {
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
    const pie = within(region).getByRole("group", { name: "Membership interest responses pie chart" });
    const legend = within(region).getByRole("list", { name: "Membership interest response legend" });

    expect(pie).toHaveAccessibleDescription(/Yes, please contact me: 1 submission, 20\.0%/);
    expect(region.querySelectorAll("path[d]")).toHaveLength(4);
    const labels = [...region.querySelectorAll("svg text")];
    expect(labels.map(({ textContent }) => textContent)).toEqual(["1", "2", "1", "1"]);
    expect(Number.parseFloat(labels[0].getAttribute("x"))).toBeGreaterThan(90);
    expect(Number.parseFloat(labels[0].getAttribute("y"))).toBeLessThan(90);
    expect(legend).toHaveTextContent("Yes, please contact me");
    expect(pie.parentElement.parentElement.nextElementSibling).toBe(legend);
    expect(screen.getByText(/not confirmed membership/)).toBeInTheDocument();
  });

  it("shows an empty pie without separate values when there are no submissions", () => {
    render(<MembershipInterestChart responses={[]} totalSubmissions={0} />);

    const region = screen.getByRole("region", { name: "Membership Interest Responses" });
    expect(within(region).getByRole("group", { name: "Membership interest responses pie chart" }))
      .toHaveAccessibleDescription("No submissions in this period.");
    expect(region.querySelectorAll("path[d]")).toHaveLength(0);
    expect(region.querySelectorAll("svg text")).toHaveLength(0);
    expect(region.querySelector('circle[fill="#e2e8f0"]')).toBeInTheDocument();
    expect(within(region).getByRole("list", { name: "Membership interest response legend" }))
      .toHaveTextContent("No response");
    expect(screen.getByText("No submissions in this period; percentages are unavailable.")).toBeInTheDocument();
  });

  it("renders a complete pie when all submissions share one response", () => {
    render(
      <MembershipInterestChart
        responses={[{ response: "interested", count: 3 }]}
        totalSubmissions={3}
      />
    );

    const region = screen.getByRole("region", { name: "Membership Interest Responses" });
    expect(region.querySelector('circle[fill="#4f46e5"]')).toBeInTheDocument();
    expect(region.querySelectorAll("path[d]")).toHaveLength(0);
    expect(region.querySelector("svg text")).toHaveTextContent("3");
  });
});
