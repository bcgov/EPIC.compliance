/// <reference types="cypress" />
import { OrderReviewBoardItem } from "@/models/ReviewBoard";
import { StaffUser } from "@/models/Staff";
import { APPROVAL_STATUS } from "@/utils/constants";
import { generateDynamicSections } from "@/components/App/ReviewBoard/ReviewBoardUtils";

const approvedWithIssuanceDate: OrderReviewBoardItem = {
  ir_number: "IR001",
  order_number: "EAGMOU_20240049_OR002_DRAFT",
  project_title: "Project",
  inspection_start_date: "2026-11-01T00:00:00",
  primary_officer: { id: 1 } as StaffUser,
  issuing_officer: { id: 1 } as StaffUser,
  send_for_review_date: "2026-11-02T00:00:00",
  deputy_director: { id: 2 } as StaffUser,
  approved_date: "2026-11-03T00:00:00",
  order_status: { id: "CREATED", name: "Created" },
  order_progress: { id: "APPROVED", name: "Approved" },
  approval_status: { id: APPROVAL_STATUS.APPROVED, name: "Approved" },
  intended_issuance_date: "2026-11-10T00:00:00",
  inspection_types: "Field",
  is_draft: true,
};

const sectionOf = (record: OrderReviewBoardItem) =>
  generateDynamicSections([], [record]).find((section) => section.items.length)!;

describe("Review Board - Draft Order", () => {
  it("is in Pending Issuance until issued, like an Order, and reads Draft Order", () => {
    const section = sectionOf(approvedWithIssuanceDate);

    expect(section.sectionTitle).to.equal("Pending Issuance");
    expect(section.items[0].card_type.name).to.equal("Draft Order");
    expect(section.items[0].number).to.equal("EAGMOU_20240049_OR002_DRAFT");
  });

  it("moves to Holder Review once issued (OTBH), with the Response Due Date as its due date", () => {
    const section = sectionOf({
      ...approvedWithIssuanceDate,
      order_status: { id: "OTBH", name: "OTBH" },
      order_progress: { id: "ISSUED", name: "Issued" },
      response_due_date: "2027-01-15T00:00:00",
    });

    expect(section.sectionTitle).to.equal("Holder Review");
    expect(section.items[0].expected_return_date).to.equal("2027-01-15T00:00:00");
  });

  it("keeps an Order out of Holder Review", () => {
    const section = sectionOf({ ...approvedWithIssuanceDate, is_draft: false });

    expect(section.sectionTitle).to.equal("Pending Issuance");
    expect(section.items[0].card_type.name).to.equal("Order");
  });
});
