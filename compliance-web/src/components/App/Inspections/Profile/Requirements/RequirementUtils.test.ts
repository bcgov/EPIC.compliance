// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  InspectionRequirement,
  InspectionRequirementFormData,
} from "@/models/InspectionRequirement";
import { EnforcementActionEnum } from "@/utils/constants";
import {
  formatRequirementAPIData,
  formatRequirementFormData,
  REQUIREMENT_TYPE_ID,
} from "./RequirementUtils";

const { ORDER, REFERRAL_TO_ORDER, WARNING_LETTER } = EnforcementActionEnum;
const SECONDARY_ACTIONS = [
  EnforcementActionEnum.AP_RECOMMENDATION,
  EnforcementActionEnum.CHARGE_RECOMMENDATION,
  EnforcementActionEnum.VIOLATION_TICKET,
];
const action = (id: string) => ({ id, name: id });

const savedActionIds = (primary: string, secondary: string) =>
  formatRequirementAPIData(
    {
      enforcementAction: action(primary),
      enforcementActionExtra: action(secondary),
    } as unknown as InspectionRequirementFormData,
    REQUIREMENT_TYPE_ID
  ).enforcement_action_ids;

describe.each([ORDER, REFERRAL_TO_ORDER])("primary action %s", (primary) => {
  it.each(SECONDARY_ACTIONS)("saves and reopens with second action %s", (secondary) => {
    expect(savedActionIds(primary, secondary)).toEqual([primary, secondary]);

    const formData = formatRequirementFormData({
      enforcement_action_data: [action(secondary), action(primary)],
    } as unknown as InspectionRequirement);
    expect(formData.enforcementAction?.id).toBe(primary);
    expect(formData.enforcementActionExtra?.id).toBe(secondary);
  });
});

it("drops the second action when the primary action does not allow one", () => {
  expect(savedActionIds(WARNING_LETTER, SECONDARY_ACTIONS[0])).toEqual([WARNING_LETTER]);
});
