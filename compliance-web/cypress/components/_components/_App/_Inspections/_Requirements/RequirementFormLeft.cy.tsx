import RequirementFormLeft from "@/components/App/Inspections/Profile/Requirements/RequirementFormLeft";
import ModalProvider from "@/components/Shared/Modals/ModalProvider";
import { EnforcementAction } from "@/models/EnforcementAction";
import { useModal } from "@/store/modalStore";
import {
  AdministrativePenaltyStatus,
  EnforcementActionEnum,
  OrderProgressEnum,
} from "@/utils/constants";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { mockInspection } from "./mockData";

const REQUIREMENT_ID = 1;
const MODAL_TITLE = "Change Enforcement Action?";

const referralToOrder = {
  id: EnforcementActionEnum.REFERRAL_TO_ORDER,
  name: "Referral to Order",
} as EnforcementAction;
const order = {
  id: EnforcementActionEnum.ORDER,
  name: "Order",
} as EnforcementAction;
const warningLetter = {
  id: EnforcementActionEnum.WARNING_LETTER,
  name: "Warning Letter",
} as EnforcementAction;
const apRecommendation = {
  id: EnforcementActionEnum.AP_RECOMMENDATION,
  name: "Administrative Penalty Recommendation",
} as EnforcementAction;

describe("RequirementFormLeft change enforcement action warning", () => {
  // The requirement has a draft AP linked to it, as its second action
  const changeAction = (
    from: EnforcementAction,
    to: EnforcementAction,
    orders: object[] = []
  ) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    queryClient.setQueryData(
      ["enforcement-actions"],
      [warningLetter, referralToOrder, order, apRecommendation]
    );
    queryClient.setQueryData(["inspection-orders", mockInspection.id], orders);
    [
      "inspection-warning-letters",
      "inspection-violation-tickets",
      "inspection-charge-recommendations",
    ].forEach((key) => queryClient.setQueryData([key, mockInspection.id], []));
    queryClient.setQueryData(
      ["inspection-administrative-penalties", mockInspection.id],
      [
        {
          id: 1,
          referral_status: {
            id: AdministrativePenaltyStatus.PREPARING_REFERRAL_FOR_AEO,
          },
          administrative_penalty_requirement_maps: [
            { inspection_requirement_id: REQUIREMENT_ID },
          ],
        },
      ]
    );

    const Harness = () => {
      const methods = useForm({
        defaultValues: {
          enforcementAction: from,
          enforcementActionExtra: apRecommendation,
        },
      });
      return (
        <QueryClientProvider client={queryClient}>
          <FormProvider {...methods}>
            <RequirementFormLeft
              appHeaderHeight={0}
              isEditMode
              requirementId={REQUIREMENT_ID}
              inspectionData={mockInspection}
              currentEnforcementAction={from}
            />
          </FormProvider>
          <ModalProvider />
        </QueryClientProvider>
      );
    };

    cy.mount(<Harness />);
    cy.get('[data-cy="editable-requirement-button"]').click();
    cy.contains("label", "Enforcement Action").parent().find("input").click();
    cy.contains('[role="option"]', new RegExp(`^${to.name}$`)).click();
    cy.contains("label", "Enforcement Action")
      .parent()
      .find("input")
      .should("have.value", to.name);
  };

  beforeEach(() => {
    useModal.getState().setClose();
  });

  it("names the second action's document when changing from Referral to Order deletes it", () => {
    changeAction(referralToOrder, warningLetter);

    cy.contains(MODAL_TITLE).should("be.visible");
    cy.contains("(Referral to Administrative Penalty)").should("be.visible");
    cy.contains("(Referral to Order)").should("not.exist");
  });

  [order, apRecommendation].forEach((to) => {
    it(`does not warn when changing from Referral to Order to ${to.name} keeps the document`, () => {
      changeAction(referralToOrder, to);

      cy.contains(MODAL_TITLE).should("not.exist");
    });
  });

  it("names the second action's document when changing from Order deletes it", () => {
    changeAction(order, warningLetter);

    cy.contains(MODAL_TITLE).should("be.visible");
    cy.contains("(Referral to Administrative Penalty)").should("be.visible");
    cy.contains("(Order)").should("not.exist");
  });

  it("names the Order when changing from Order deletes the Order", () => {
    changeAction(order, warningLetter, [
      {
        id: 1,
        order_progress: { id: OrderProgressEnum.DRAFTING },
        order_requirement_maps: [{ inspection_requirement_id: REQUIREMENT_ID }],
      },
    ]);

    cy.contains(MODAL_TITLE).should("be.visible");
    cy.contains("(Order)").should("be.visible");
  });

  it("does not warn when changing from Order to Referral to Order keeps the only document", () => {
    changeAction(order, referralToOrder);

    cy.contains(MODAL_TITLE).should("not.exist");
  });
});
