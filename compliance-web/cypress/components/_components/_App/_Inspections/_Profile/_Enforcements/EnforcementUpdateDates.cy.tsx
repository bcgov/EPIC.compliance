/// <reference types="cypress" />
import { ReactNode } from "react";
import { mount } from "cypress/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "react-oidc-context";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import ChargeRecommendationUpdateModal from "@/components/App/Inspections/Profile/Enforcements/ChargeRecommendation/ChargeRecommendationUpdateModal";
import RestorativeJusticeUpdateModal from "@/components/App/Inspections/Profile/Enforcements/RestorativeJustice/RestorativeJusticeUpdateModal";
import ViolationTicketUpdateModal from "@/components/App/Inspections/Profile/Enforcements/ViolationTicket/ViolationTicketUpdateModal";
import { ChargeRecommendation } from "@/models/ChargeRecommendation";
import { Inspection } from "@/models/Inspection";
import { RestorativeJustice } from "@/models/RestorativeJustice";
import { ViolationTicket } from "@/models/ViolationTicket";
import { OidcConfig } from "@/utils/config";
import { localMidnight, usePacificTime } from "../../../../../../support/timezone";

const inspection = { id: 10, case_file: { id: 5, case_file_status: "Open" } } as unknown as Inspection;

// Seeds the OIDC session that useAuth and the API client read.
const login = (username: string) => {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const accessToken = [
    encode({ alg: "none" }),
    encode({ resource_access: { [OidcConfig.client_id]: { roles: [] } } }),
    "sig",
  ].join(".");
  sessionStorage.setItem(
    `oidc.user:${OidcConfig.authority}:${OidcConfig.client_id}`,
    JSON.stringify({
      access_token: accessToken,
      token_type: "Bearer",
      profile: { sub: username, preferred_username: username },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    })
  );
};

const mountWithProviders = (modal: ReactNode) =>
  mount(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider {...OidcConfig}>
        <LocalizationProvider dateAdapter={AdapterDayjs}>{modal}</LocalizationProvider>
      </AuthProvider>
    </QueryClientProvider>
  );

// Saves without changes, through the lock prompt a record with all its dates shows.
const saveUnchanged = (url: string, record: object, confirm = false) => {
  cy.intercept("PATCH", url, record).as("save");
  cy.contains("button", "Save").click();
  if (confirm) cy.contains("button", "Yes, Save").click();
  return cy.wait("@save").its("request.body");
};

describe("Enforcement update windows keep saved dates", () => {
  usePacificTime();
  beforeEach(() => {
    sessionStorage.clear();
    login("officer");
  });

  it("Charge Recommendation", () => {
    const cr = {
      id: 1,
      inspection_id: 10,
      status: { id: "SUBMITTED_TO_CROWN_COUNSEL", name: "Submitted to Crown Counsel" },
      date_to_crown_counsel: localMidnight("2026-12-14"),
      charge_decision: { id: "APPROVED", name: "Approved" },
      charge_decision_date: localMidnight("2026-12-15"),
      court_decision_date: localMidnight("2026-12-16"),
      sentence_date: localMidnight("2026-12-17"),
      sentence_type_mappings: [],
      charge_recommendation_requirement_maps: [],
    } as unknown as ChargeRecommendation;
    cy.intercept("GET", "**/sentence-type-options", []);
    mountWithProviders(
      <ChargeRecommendationUpdateModal
        chargeRecommendationData={cr}
        inspectionData={inspection}
        isPrimaryOfficerOrSuperUser
        onSubmit={() => {}}
      />
    );
    saveUnchanged("**/charge-recommendations/1", cr, true).should((body) => {
      expect(body.date_to_crown_counsel).to.equal(cr.date_to_crown_counsel);
      expect(body.charge_decision_date).to.equal(cr.charge_decision_date);
      expect(body.court_decision_date).to.equal(cr.court_decision_date);
      expect(body.sentence_date).to.equal(cr.sentence_date);
    });
  });

  it("Violation Ticket", () => {
    const vt = {
      id: 1,
      inspection_id: 10,
      ticket_number: "VT-001",
      date_issued: localMidnight("2026-12-14"),
      fine_amount: "500",
      status: { id: "ISSUED", name: "Issued" },
      status_date: localMidnight("2026-12-15"),
      violation_ticket_requirement_maps: [],
    } as unknown as ViolationTicket;
    mountWithProviders(
      <ViolationTicketUpdateModal violationTicket={vt} inspectionData={inspection} isPrimaryOfficerOrSuperUser />
    );
    saveUnchanged("**/violation-tickets/1", vt).should((body) => {
      expect(body.date_issued).to.equal(vt.date_issued);
      expect(body.status_date).to.equal(vt.status_date);
    });
  });

  it("Restorative Justice", () => {
    const rj = {
      id: 1,
      inspection_id: 10,
      status: { id: "OPEN", name: "Open" },
      restitution_details: "Details",
      date_restitution_complete: localMidnight("2026-12-14"),
      restorative_justice_requirement_maps: [],
    } as unknown as RestorativeJustice;
    mountWithProviders(
      <RestorativeJusticeUpdateModal
        restorativeJustice={rj}
        inspectionData={inspection}
        isPrimaryOfficerOrSuperUser
        onSuccess={() => {}}
      />
    );
    saveUnchanged("**/restorative-justices/1", rj, true)
      .its("date_restitution_complete")
      .should("equal", rj.date_restitution_complete);
  });
});
