/// <reference types="cypress" />
import { ReactNode } from "react";
import { mount } from "cypress/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "react-oidc-context";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import ModalProvider from "@/components/Shared/Modals/ModalProvider";
import IssueEnforcementModal from "@/components/App/Inspections/Profile/Enforcements/IssueEnforcementModal";
import OrderCreateModal from "@/components/App/Inspections/Profile/Enforcements/Orders/OrderCreateModal";
import OrderDrawer from "@/components/App/Inspections/Profile/Enforcements/Orders/OrderDrawer";
import { Inspection } from "@/models/Inspection";
import { InspectionOrder } from "@/models/InspectionOrder";
import { InspectionRequirement } from "@/models/InspectionRequirement";
import { InspectionWarningLetter } from "@/models/InspectionWarningLetter";
import { StaffUser } from "@/models/Staff";
import { useDrawer } from "@/store/drawerStore";
import { useModal } from "@/store/modalStore";
import { OidcConfig } from "@/utils/config";
import { EnforcementActionEnum, STAFF_USER_POSITION } from "@/utils/constants";
import { login } from "../../../../../../support/login";
import { localMidnight, usePacificTime } from "../../../../../../support/timezone";

const DRAFT_NUMBER = "EAGMOU_20240049_OR002_DRAFT";

const inspection = {
  id: 10,
  case_file_id: 5,
  primary_officer_id: 1,
  inspection_status: "Open",
  is_history: false,
  case_file: { id: 5, case_file_status: "Open" },
} as unknown as Inspection;

const requirement = {
  id: 7,
  sort_order: 1,
  summary: "Referral requirement",
  enforcement_action_data: [
    { id: EnforcementActionEnum.REFERRAL_TO_ORDER, name: "Referral to Order" },
  ],
} as unknown as InspectionRequirement;

const officer = {
  id: 1,
  name: "Officer One",
  auth_user_guid: "director",
  position_id: STAFF_USER_POSITION.DIRECTOR,
  is_active: true,
} as unknown as StaffUser;

const draftOrder = (overrides: Partial<InspectionOrder> = {}) =>
  ({
    id: 50,
    inspection_id: inspection.id,
    order_number: DRAFT_NUMBER,
    is_draft: true,
    where_as: "<p>Where as</p>",
    now_therefore: "<p>Now therefore</p>",
    issuing_officer: officer,
    section: { id: 1, name: "53" },
    order_progress: { id: "DRAFTING", name: "Drafting" },
    order_status: { id: "CREATED", name: "Created" },
    order_requirement_maps: [{ id: 1, inspection_requirement_id: requirement.id }],
    order_approvals: [],
    ...overrides,
  }) as unknown as InspectionOrder;

const mountWithProviders = (content: ReactNode) =>
  mount(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider {...OidcConfig}>
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          {content}
          <ModalProvider />
        </LocalizationProvider>
      </AuthProvider>
    </QueryClientProvider>
  );

const typeDate = (name: string, date: string) =>
  cy.get(`input[name="${name}"]`).click().type(date.replace(/-/g, ""));

describe("Draft Order", () => {
  usePacificTime();
  beforeEach(() => {
    sessionStorage.clear();
    // The modal store outlives a test; start each one with it closed
    useModal.getState().setClose();
    useDrawer.setState({ isOpen: false });
    login("director");
    cy.intercept("GET", "**/staff-users/active", [officer]);
    cy.intercept("GET", "**/sections", [{ id: 1, name: "53" }]);
    cy.intercept("GET", "**/orders/50/approvals", [{ id: 9 }]);
  });

  describe("OrderCreateModal", () => {
    it("creates a Draft Order with a generated number, without the historical options", () => {
      cy.intercept("POST", "**/orders", draftOrder()).as("create");
      mountWithProviders(
        <OrderCreateModal
          inspectionData={{ ...inspection, is_history: true }}
          requirementsList={[requirement]}
          requirement={requirement}
          nonProceededRequirements={[]}
          enforcementAction={EnforcementActionEnum.REFERRAL_TO_ORDER}
          isDraft
          onSubmit={() => {}}
        />
      );

      cy.contains("Create Draft Order").should("be.visible");
      cy.contains("already been used to create Draft Order").should("be.visible");
      cy.contains("Link existing").should("not.exist");
      cy.contains("button", "Create").click();
      cy.wait("@create")
        .its("request.body")
        .should((body) => {
          expect(body.is_draft).to.equal(true);
          expect(body.inspection_requirement_ids).to.deep.equal([requirement.id]);
          expect(body).not.to.have.property("order_number");
        });
    });
  });

  describe("IssueEnforcementModal", () => {
    it("issues a Draft Order with its Response Due Date", () => {
      cy.intercept("PATCH", "**/orders/50/issue", draftOrder()).as("issue");
      mountWithProviders(
        <IssueEnforcementModal
          onSubmit={() => {}}
          inspectionOrder={draftOrder({
            order_progress: { id: "APPROVED", name: "Approved" },
            intended_issuance_date: localMidnight("2026-12-14"),
          } as Partial<InspectionOrder>)}
        />
      );

      cy.contains("Issue Draft Order?").should("be.visible");
      cy.contains("different from the issuance date").should("be.visible");
      typeDate("responseDueDate", "2027-01-15");
      cy.get('input[name="responseDueDate"]').should("have.value", "2027-01-15");
      cy.contains("button", "Issue").click();
      cy.wait("@issue")
        .its("request.body")
        .should((body) => {
          expect(body.date_issued).to.equal(localMidnight("2026-12-14"));
          expect(body.response_due_date).to.equal(localMidnight("2027-01-15"));
        });
    });
  });

  describe("IssueEnforcementModal, regular Order", () => {
    it("refers to the issuance date, not the intended issuance date", () => {
      mountWithProviders(
        <IssueEnforcementModal
          onSubmit={() => {}}
          inspectionOrder={draftOrder({ is_draft: false })}
        />
      );

      cy.contains("Issue Order?").should("be.visible");
      cy.contains(
        "If actual issue date is different from the issuance date, please update it below."
      ).should("be.visible");
    });
  });

  describe("IssueEnforcementModal, Warning Letter", () => {
    it("keeps the intended issuance date text", () => {
      mountWithProviders(
        <IssueEnforcementModal
          onSubmit={() => {}}
          warningLetter={{ id: 60, warning_letter_number: "WL001" } as InspectionWarningLetter}
        />
      );

      cy.contains("Issue Warning Letter?").should("be.visible");
      cy.contains("different from the intended issuance date").should("be.visible");
    });
  });

  describe("IssueEnforcementModal, half-typed Response Due Date", () => {
    it("refuses to issue with a half-typed date", () => {
      mountWithProviders(
        <IssueEnforcementModal
          onSubmit={() => {}}
          inspectionOrder={draftOrder({
            order_progress: { id: "APPROVED", name: "Approved" },
            intended_issuance_date: localMidnight("2026-12-14"),
          } as Partial<InspectionOrder>)}
        />
      );

      typeDate("responseDueDate", "2027");
      cy.contains("Invalid date").should("be.visible");
      cy.contains("button", /^Issue$/).should("be.disabled");
    });
  });

  describe("OrderDrawer", () => {
    const mountDrawer = (order: InspectionOrder, inspectionData = inspection) => {
      cy.intercept("GET", "**/orders?inspection_id=10", [order]);
      // The title bar resets the form while the drawer store reads closed, as when the drawer shuts
      useDrawer.setState({ isOpen: true });
      mountWithProviders(
        <OrderDrawer
          onSubmit={() => {}}
          inspection={inspectionData}
          enforcementOrder={order}
          staffUsersList={[officer]}
        />
      );
    };

    it("labels the date field Issuance Date", () => {
      mountDrawer(draftOrder({ is_draft: false }));

      cy.contains("label", /^Issuance Date$/).should("be.visible");
    });

    it("shows Issue Draft Order once approved, and opens the issue modal", () => {
      mountDrawer(
        draftOrder({
          order_progress: { id: "APPROVED", name: "Approved" },
          intended_issuance_date: localMidnight("2026-12-14"),
        } as Partial<InspectionOrder>)
      );

      cy.contains("button", "Issue Draft Order").click();
      cy.contains("Issue Draft Order?").should("be.visible");
    });

    it("names the Draft Order in the approval prompt", () => {
      mountDrawer(draftOrder({ order_progress: { id: "DEPUTY_REVIEW", name: "Deputy Review" } } as Partial<InspectionOrder>));

      cy.contains("button", "Approve").click();
      cy.contains("Approve Draft Order?").should("be.visible");
      cy.contains("approve this Draft Order").should("be.visible");
    });

    it("in OTBH, saves a typed Response Due Date once the field is left, and only once", () => {
      const issued = draftOrder({
        order_progress: { id: "ISSUED", name: "Issued" },
        order_status: { id: "OTBH", name: "OTBH" },
        date_issued: localMidnight("2026-12-14"),
      } as Partial<InspectionOrder>);
      cy.intercept("PATCH", "**/orders/50", { ...issued, response_due_date: localMidnight("2027-02-01") }).as("save");
      mountDrawer(issued);

      typeDate("responseDueDate", "2027-02-01");
      cy.get("@save.all").should("have.length", 0);
      cy.get('input[name="responseDueDate"]').blur();
      cy.wait("@save").its("request.body.response_due_date").should("equal", localMidnight("2027-02-01"));
      // Leaving the field again without a change saves nothing more
      cy.get('input[name="responseDueDate"]').focus().blur();
      cy.get("@save.all").should("have.length", 1);
    });

    it("in OTBH, locks the Response Due Date once the inspection is closed", () => {
      mountDrawer(
        draftOrder({
          order_progress: { id: "ISSUED", name: "Issued" },
          order_status: { id: "OTBH", name: "OTBH" },
        } as Partial<InspectionOrder>),
        { ...inspection, inspection_status: "Closed" } as Inspection
      );

      cy.get('input[name="responseDueDate"]').should("be.disabled");
    });

    it("in OTBH, shows the issue date and saves only the Response Due Date", () => {
      const issued = draftOrder({
        order_progress: { id: "ISSUED", name: "Issued" },
        order_status: { id: "OTBH", name: "OTBH" },
        intended_issuance_date: localMidnight("2026-12-10"),
        date_issued: localMidnight("2026-12-14"),
        response_due_date: localMidnight("2027-01-15"),
      } as Partial<InspectionOrder>);
      cy.intercept("PATCH", "**/orders/50", issued).as("save");
      mountDrawer(issued);

      cy.contains("OTBH").should("be.visible");
      cy.contains("button", "Record Holder Response").should("be.disabled");
      cy.get('input[name="intendedIssuanceDate"]').should("have.value", "2026-12-14").and("be.disabled");
      cy.get('input[name="responseDueDate"]').should("have.value", "2027-01-15").and("be.enabled");
      cy.get('input[name="responseDueDate"]')
        .closest(".MuiFormControl-root")
        .find('button[aria-label^="Choose date"]')
        .click();
      cy.get(".MuiPickersDay-root").contains(/^20$/).click();
      cy.wait("@save")
        .its("request.body")
        .should((body) => {
          expect(body.response_due_date).to.equal(localMidnight("2027-01-20"));
          expect(body.inspection_requirement_ids).to.deep.equal([requirement.id]);
          expect(body).not.to.have.property("where_as");
        });
    });

    const issuedWithDueDate = () =>
      draftOrder({
        order_progress: { id: "ISSUED", name: "Issued" },
        order_status: { id: "OTBH", name: "OTBH" },
        date_issued: localMidnight("2026-12-14"),
        response_due_date: localMidnight("2027-01-15"),
      } as Partial<InspectionOrder>);

    it("in OTBH, keeps the Response Due Date empty after clearing it", () => {
      const issued = issuedWithDueDate();
      cy.intercept("PATCH", "**/orders/50", { ...issued, response_due_date: null }).as("save");
      mountDrawer(issued);

      cy.get('input[name="responseDueDate"]').click().type("{selectall}{backspace}").blur();
      cy.wait("@save")
        .its("request.body")
        .should((body) => expect(body.response_due_date).to.equal(null));
      cy.get('input[name="responseDueDate"]').should("not.have.value", "2027-01-15");
    });

    it("in OTBH, saves once when a year and then a day are picked", () => {
      const issued = issuedWithDueDate();
      cy.intercept("PATCH", "**/orders/50", { ...issued, response_due_date: localMidnight("2028-01-20") }).as("save");
      mountDrawer(issued);

      cy.get('input[name="responseDueDate"]')
        .closest(".MuiFormControl-root")
        .find('button[aria-label^="Choose date"]')
        .click();
      cy.get(".MuiPickersCalendarHeader-switchViewButton").click();
      cy.contains(".MuiPickersYear-yearButton", /^2028$/).click();
      cy.get("@save.all").should("have.length", 0);
      cy.get(".MuiPickersDay-root").contains(/^20$/).click();
      cy.wait("@save").its("request.body.response_due_date").should("equal", localMidnight("2028-01-20"));
      cy.get("@save.all").should("have.length", 1);
    });
  });
});
