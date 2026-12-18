// App Constants should go here

export const APP_SIDE_NAV_WIDTH = 260;
export const APP_SIDE_NAV_WIDTH_COLLAPSED = 68;

export const DATE_FORMAT = "YYYY-MM-DD";
export const DATE_TIME_FORMAT = "YYYY-MM-DD HH:mm";

export const UNAPPROVED_PROJECT_ID = 99999;
export const UNAPPROVED_PROJECT_ABBREVIATION = "UNPRVD";

export const STAFF_USER_POSITION = {
  OFFICER: 1,
  SENIOR_OFFICER: 2,
  DEPUTY_DIRECTOR: 3,
  DIRECTOR: 4,
  SPECIALIST: 5,
  OTHER: 6,
}

export const INITIATION = {
  INSPECTION_ID: "1",
  COMPLAINTS_ID: "2",
  OTHER_ID: "3",
};

export const IR_STATUS = {
  PRELIMINARY: 1,
  FINAL: 2,
};

export const CORS_ERROR_MSG = "Network error or CORS issue";

export const REGEX_EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const REGEX_PHONE_NUMBER = /^\(\d{3}\) \d{3}-\d{4}$/;

export enum RequirementSourceEnum {
  SCHEDULE_B = "1",
  ORDER = "2",
  EAC = "3",
  CPD = "4",
  ACT2018 = "5",
  COMPLAINCE_AGREEMENT = "6",
  ACT2022 = "7",
  OTHER = "8",
  EACA = "10",
  REGULATION = "11",
  EXEMPTION_ORDER = "12",
}

export enum RequirementDocumentTypeEnum {
  MANAGEMENT_PLAN = "1",
  OTHER_DOCUMENT = "2",
}

export const CR_CONTEXT_TYPE = {
  INSPECTION: "Inspection",
  COMPLAINT: "Complaint",
  CASEFILE: "Casefile",
}

export const CR_CONTEXT_LINK: Record<string, string> = {
  "Inspection": "/ce-database/inspections",
  "Complaint": "/ce-database/complaints",
  "Casefile": "/ce-database/case-files",
}

export const FILE_PROFILE_CONTEXT = CR_CONTEXT_TYPE;

export const DEFAULT_REPORT_TAB_CONTENT = `<p class="editor-paragraph">None at this time.</p>`;

export const DRAWER_WIDTHS = {
  INSPECTION_DRAWER: "1118px",
  COMPLAINT_DRAWER: "1118px",
  CASEFILE_DRAWER: "718px",
  REQUIREMENT_DRAWER: "1240px",
  ENFORCEMENT_DRAWER: "1228px",
};

export const MODAL_WIDTHS = {
  ADMINISTRATIVE_PENALTY: "520px",
  CHARGE_RECOMMENDATION: "568px",
  VIOLATION_TICKET: "520px",
  RESTORATIVE_JUSTICE: "520px",
  REQUIREMENT_SOURCE: "1100px",
};

export enum APPROVAL_STATUS {
  APPROVAL_PENDING = "APPROVAL_PENDING",
  APPROVED = "APPROVED",
  NOT_APPROVED = "NOT_APPROVED",
}

export enum APPROVAL_STATUS_TEXT {
  APPROVAL_PENDING = "Approval Pending",
  APPROVED = "Approved",
  NOT_APPROVED = "Not Approved",
}

export enum IRProgressEnum {
  PRELIMINARY_DRAFTING = "PRELIMINARY_DRAFTING",
  PRELIMINARY_DEPUTY_REVIEW = "PRELIMINARY_DEPUTY_REVIEW",
  PRELIMINARY_APPROVED = "PRELIMINARY_APPROVED",
  HOLDER_PRELIMINARY_REVIEW = "HOLDER_PRELIMINARY_REVIEW",
  FINALIZING_RECORD = "FINALIZING_RECORD",
  FINAL_DEPUTY_REVIEW = "FINAL_DEPUTY_REVIEW",
  FINAL_APPROVED = "FINAL_APPROVED",
  ISSUED = "ISSUED",
}

export enum IRProgressEnumText {
  PRELIMINARY_DRAFTING = "Preliminary Drafting",
  PRELIMINARY_DEPUTY_REVIEW = "Preliminary Deputy Review",
  PRELIMINARY_APPROVED = "Preliminary Approved",
  HOLDER_PRELIMINARY_REVIEW = "Holder Preliminary Review",
  FINALIZING_RECORD = "Finalizing Record",
  FINAL_DEPUTY_REVIEW = "Final Deputy Review",
  FINAL_APPROVED = "Final Approved",
  ISSUED = "Issued",
}

export enum InspectionStatusEnum {
  OPEN = "Open",
  CLOSED = "Closed",
  CLOSE_AS_NOTE = "Closed as Note to File",
  CANCELED = "Canceled",
}

export enum OrderStatusEnum {
  CREATED = "CREATED",
  OPEN = "OPEN",
  CLOSED = "CLOSED",
  RESCINDED = "RESCINDED",
  // An issued Draft Order: Opportunity To Be Heard
  OTBH = "OTBH",
}

// The document an order row holds: an Order, or a Draft Order created from a Referral to Order
export const ORDER_DOCUMENT_NAME = {
  ORDER: "Order",
  DRAFT_ORDER: "Draft Order",
} as const;

export enum OrderProgressEnum {
  DRAFTING = "DRAFTING",
  DEPUTY_REVIEW = "DEPUTY_REVIEW",
  APPROVED = "APPROVED",
  ISSUED = "ISSUED",
}

export enum WarningLetterStatusEnum {
  CREATED = "CREATED",
  ISSUED = "ISSUED",
}

export enum WarningLetterProgressEnum {
  DRAFTING = "DRAFTING",
  DEPUTY_REVIEW = "DEPUTY_REVIEW",
  APPROVED = "APPROVED",
  ISSUED = "ISSUED",
}

export enum AttendanceEnum {
  AGENCIES = "1",
  FIRST_NATIONS = "2",
  INDIVIDUAL_ENV_MONITOR = "4",
  CH_RP_REPRESENTATIVE = "5",
  OTHER = "7",
  OFFICERS = "8",
}

export enum EnforcementActionEnum {
  TO_BE_DETERMINED = "1",
  NOT_APPLICABLE = "2",
  WARNING_LETTER = "4",
  ORDER = "5",
  AP_RECOMMENDATION = "6",
  REFER_TO_ANOTHER_AGENCY = "7",
  VIOLATION_TICKET = "8",
  CHARGE_RECOMMENDATION = "9",
  ADVISORY = "10",
  WARNING = "11",
  RESTORATIVE_JUSTICE = "12",
  REFERRAL_TO_ORDER = "13",
}

export enum ViolationTicketStatus {
  ISSUED = "ISSUED",
  PAID = "PAID",
  DISPUTED = "DISPUTED",
  DEEMED_GUILTY = "DEEMED_GUILTY",
}

export enum AdministrativePenaltyStatus {
  PREPARING_REFERRAL_FOR_AEO = "PREPARING_REFERRAL_FOR_AEO",
  REFERRED_TO_AEO = "REFERRED_TO_AEO",
  AP_NOT_PROCEEDING = "AP_NOT_PROCEEDING",
  JUDICIAL_REVIEW = "JUDICIAL_REVIEW",
}

export enum ChargeRecommendationStatus {
  DRAFTING = "DRAFTING",
  DEPUTY_REVIEW = "DEPUTY_REVIEW",
  SUBMITTED_TO_CROWN_COUNSEL = "SUBMITTED_TO_CROWN_COUNSEL",
  CEB_NOT_PROCEEDING = "CEB_NOT_PROCEEDING"
}
export enum RestorativeJusticeStatus {
  DRAFTING = "DRAFTING",
  OPEN = "OPEN",
  CLOSED = "CLOSED"
}
export enum ComplaintStatusEnum {
  OPEN = "Open",
  CLOSED = "Closed",
}

export enum CaseFileStatusEnum {
  OPEN = "Open",
  CLOSED = "Closed",
} 

export const APReferralStatus = {
  PREPARING_REFERRAL_FOR_AEO: { id: "PREPARING_REFERRAL_FOR_AEO", name: "Preparing Referral for AEO" },
  REFERRED_TO_AEO: { id: "REFERRED_TO_AEO", name: "Referred to AEO" },
  AP_NOT_PROCEEDING: { id: "AP_NOT_PROCEEDING", name: "AP Not Proceeding" },
};

// Not selectable in the Status dropdown; set by ticking "subject to a judicial review".
export const APJudicialReviewStatus = {
  id: "JUDICIAL_REVIEW",
  name: "Judicial Review",
};

export const APJudicialReviewDecision = {
  REVERSED: { id: "REVERSED", name: "Reversed" },
  QUASHED_AND_REMITTED: { id: "QUASHED_AND_REMITTED", name: "Quashed and Remitted" },
  SUBSTITUTED: { id: "SUBSTITUTED", name: "Substituted" },
  UPHELD: { id: "UPHELD", name: "Upheld" },
};

export const APDecisionStatus = {
  AP_ISSUED: { id: "AP_ISSUED", name: "AP Issued" },
  AP_NOT_PROCEEDING: { id: "AP_NOT_PROCEEDING", name: "AP Not Proceeding" },
};

export const CRStatus = {
  DRAFTING: { id: "DRAFTING", name: "Drafting" },
  DEPUTY_REVIEW: { id: "DEPUTY_REVIEW", name: "Deputy Review" },
  SUBMITTED_TO_CROWN_COUNSEL: { id: "SUBMITTED_TO_CROWN_COUNSEL", name: "Submitted to Crown Counsel" },
  CEB_NOT_PROCEEDING: { id: "CEB_NOT_PROCEEDING", name: "CEB Not Proceeding" },
};

export const CRDecision = {
  APPROVED: { id: "APPROVED", name: "Approved" },
  NOT_PROCEEDING: { id: "NOT_PROCEEDING", name: "Not Proceeding" },
};

export const CRCourtDecision = {
  GUILTY: { id: "GUILTY", name: "Guilty" },
  NOT_GUILTY: { id: "NOT_GUILTY", name: "Not Guilty" },
  WITHDRAWN: { id: "WITHDRAWN", name: "Withdrawn" }
};

// Keep old export for backward compatibility during transition
export const CRJudgment = CRCourtDecision;

export const DEFAULT_PAGE_SIZE = 15;

export type ALERT_SEVERITY_COLORS = "error" | "info" | "success" | "warning";
export type VARIANT_COLORS = "default" | "primary" | "secondary" | ALERT_SEVERITY_COLORS;

export const hasLinkedEnforcementDeleteWarning = "This requirement is associated with an enforcement action in Drafting status. If you delete this requirement, the associated enforcement action may be updated or deleted. Review and save any information you wish to retain before proceeding."

export const defaultRequirementDeleteWarning = "You are about to delete this Requirement. Are you sure?"
