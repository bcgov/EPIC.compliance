// @vitest-environment jsdom
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InspectionRequirement } from "@/models/InspectionRequirement";
import { EnforcementActionEnum } from "@/utils/constants";
import EnforcementNotificationCard from "./EnforcementNotificationCard";

describe("EnforcementNotificationCard", () => {
  let container: HTMLDivElement;
  let root: Root;

  const openEnforcementModal = vi.fn();

  const render = (id: EnforcementActionEnum, name: string) =>
    act(() => {
      root.render(
        <EnforcementNotificationCard
          requirement={
            {
              summary: "Dust control",
              enforcement_action_data: [{ id, name }],
            } as unknown as InspectionRequirement
          }
          openEnforcementModal={openEnforcementModal}
        />
      );
    });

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

  it("shows Referral to Order with a Proceed button that opens the Draft Order create step", () => {
    render(EnforcementActionEnum.REFERRAL_TO_ORDER, "Referral to Order");

    expect(container.textContent).toContain(
      "You have selected Referral to Order as an enforcement action for Dust control. Please proceed to create it."
    );
    const proceed = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Proceed"
    );
    act(() => proceed!.click());
    expect(openEnforcementModal).toHaveBeenCalledWith(
      EnforcementActionEnum.REFERRAL_TO_ORDER,
      expect.objectContaining({ summary: "Dust control" })
    );

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="close"]')!.click());
    expect(container.textContent).toBe("");
  });

  it("keeps the Proceed button for other actions", () => {
    render(EnforcementActionEnum.ORDER, "Order");

    expect(container.textContent).toContain("Proceed");
  });
});
