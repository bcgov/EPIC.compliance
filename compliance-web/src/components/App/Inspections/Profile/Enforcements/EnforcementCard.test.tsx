// @vitest-environment jsdom
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AdministrativePenalty } from "@/models/AdministrativePenalty";
import { InspectionOrder } from "@/models/InspectionOrder";
import dateUtils from "@/utils/dateUtils";
import { APJudicialReviewDecision } from "@/utils/constants";
import EnforcementCard from "./EnforcementCard";

const baseAp: AdministrativePenalty = {
  administrative_penalty_requirement_maps: [],
  id: 1,
  inspection_id: 1,
  administrative_penalty_number: "AP-1",
  date_referred: "2026-01-05T00:00:00",
  decision_date: "2026-02-10T00:00:00",
  is_active: true,
  referral_status: { id: "REFERRED_TO_AEO", name: "Referred to AEO" },
  decision: { id: "AP_ISSUED", name: "AP Issued" },
  penalty_amount: "5000.00",
  is_closed: true,
  is_jr_complete: false,
};

const completedJr = (
  decision: { id: string; name: string },
  amount: string
): AdministrativePenalty => ({
  ...baseAp,
  referral_status: { id: "JUDICIAL_REVIEW", name: "Judicial Review" },
  jr_decision_date: "2026-03-15T00:00:00",
  jr_decision: decision,
  jr_new_penalty_amount: amount,
  is_jr_complete: true,
});

describe("EnforcementCard - Administrative Penalty", () => {
  let container: HTMLDivElement;
  let root: Root;

  const render = (ap: AdministrativePenalty) => {
    act(() => {
      root.render(
        <EnforcementCard administrativePenalty={ap} requirementEnforcements={[]} />
      );
    });
  };

  // Label/value pairs in DOM order, i.e. the order the grid lays them out.
  const pairs = () =>
    Array.from(container.querySelectorAll(".MuiGrid-item")).map((item) => {
      const [label, value] = Array.from(item.querySelectorAll(".MuiTypography-root"));
      return [label?.textContent ?? "", value?.textContent ?? ""];
    });
  const labels = () => pairs().map(([label]) => label);
  const valueOf = (label: string) => pairs().find(([l]) => l === label)?.[1];

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("labels the decision DM Decision", () => {
    render(baseAp);
    expect(labels()).toContain("DM Decision");
    expect(labels()).not.toContain("Decision");
    expect(valueOf("DM Decision")).toBe("AP Issued");
  });

  it("shows no JR row for an AP never subject to a judicial review", () => {
    render(baseAp);
    expect(labels()).not.toContain("JR Decision");
    expect(labels()).not.toContain("New Penalty Amount");
  });

  it("shows no JR row while the judicial review is in progress", () => {
    render({
      ...completedJr(APJudicialReviewDecision.SUBSTITUTED, "2500.00"),
      jr_new_penalty_amount: undefined,
      is_jr_complete: false,
      is_closed: false,
    });
    expect(labels()).not.toContain("JR Decision");
    expect(labels()).not.toContain("New Penalty Amount");
  });

  it("shows JR Decision under DM Decision and New Penalty Amount under Penalty Amount once complete", () => {
    render(completedJr(APJudicialReviewDecision.SUBSTITUTED, "2500.00"));
    const order = labels();
    const apLabels = order.slice(order.indexOf("Date Referred to AEO"));
    expect(apLabels).toEqual([
      "Date Referred to AEO",
      "DM Decision Date",
      "DM Decision",
      "Penalty Amount",
      "JR Decision",
      "New Penalty Amount",
    ]);
    expect(valueOf("DM Decision")).toBe("AP Issued");
    expect(valueOf("Penalty Amount")).toBe("$5,000");
    expect(valueOf("JR Decision")).toBe("Substituted");
    expect(valueOf("New Penalty Amount")).toBe("$2,500");
  });

  it.each([
    [APJudicialReviewDecision.REVERSED, "0.00", "$0"],
    [APJudicialReviewDecision.QUASHED_AND_REMITTED, "1234.50", "$1,234.50"],
    [APJudicialReviewDecision.UPHELD, "5000.00", "$5,000"],
  ])("shows the saved new amount for %o", (decision, amount, expected) => {
    render(completedJr(decision, amount));
    expect(valueOf("JR Decision")).toBe(decision.name);
    expect(valueOf("New Penalty Amount")).toBe(expected);
  });

  it("drops the JR row once the judicial review is discarded", () => {
    render(completedJr(APJudicialReviewDecision.SUBSTITUTED, "2500.00"));
    expect(labels()).toContain("JR Decision");
    render(baseAp);
    expect(labels()).not.toContain("JR Decision");
    expect(labels()).not.toContain("New Penalty Amount");
  });
});

describe("EnforcementCard - Draft Order", () => {
  let container: HTMLDivElement;
  let root: Root;

  const baseOrder: InspectionOrder = {
    id: 7,
    order_number: "EAGMOU_20240049_OR002_DRAFT",
    order_requirement_maps: [],
    order_approvals: [],
    is_draft: true,
    order_progress: { id: "APPROVED", name: "Approved" },
    order_status: { id: "CREATED", name: "Created" },
  };

  const render = (order: InspectionOrder) => {
    act(() => {
      root.render(<EnforcementCard order={order} requirementEnforcements={[]} />);
    });
  };

  const pairs = () =>
    Array.from(container.querySelectorAll(".MuiGrid-item")).map((item) => {
      const [label, value] = Array.from(item.querySelectorAll(".MuiTypography-root"));
      return [label?.textContent ?? "", value?.textContent ?? ""];
    });
  const valueOf = (label: string) => pairs().find(([l]) => l === label)?.[1];
  const badge = () => container.querySelector(".MuiChip-label")?.textContent;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows the progress badge and an empty Response Due Date before issuance", () => {
    render(baseOrder);

    expect(container.textContent).toContain("EAGMOU_20240049_OR002_DRAFT");
    expect(badge()).toBe("Approved");
    expect(valueOf("Response Due Date")).toBe("");
  });

  it("shows OTBH, the issue date and the Response Due Date once issued", () => {
    render({
      ...baseOrder,
      order_progress: { id: "ISSUED", name: "Issued" },
      order_status: { id: "OTBH", name: "OTBH" },
      date_issued: "2026-12-01T12:00:00",
      response_due_date: "2027-01-15T12:00:00",
    });

    expect(badge()).toBe("OTBH");
    expect(valueOf("Date Issued")).toBe(dateUtils.formatDate("2026-12-01T12:00:00"));
    expect(valueOf("Response Due Date")).toBe(dateUtils.formatDate("2027-01-15T12:00:00"));
  });

  it("keeps an issued Order Open, with no Response Due Date", () => {
    render({
      ...baseOrder,
      is_draft: false,
      order_number: "EAGMOU_20240049_OR001",
      order_progress: { id: "ISSUED", name: "Issued" },
      order_status: { id: "OPEN", name: "Open" },
    });

    expect(badge()).toBe("Open");
    expect(valueOf("Response Due Date")).toBeUndefined();
  });
});
