"""Tests for InspectionRecordDataBuilder enforcement summary generation."""
import copy
from datetime import datetime

import pytest

from compliance_api.models import db
from compliance_api.models.compliance_finding import ComplianceFindingOptionEnum
from compliance_api.models.enforcement_action import EnforcementActionOptionEnum
from compliance_api.models.administrative_penalty import (
    AdministrativePenalty,
    AdministrativePenaltyInspectionRequirementMap,
    ReferralStatusEnum,
)
from compliance_api.models.inspection import InspectionRequirement, InspectionRequirementTypeEnum
from compliance_api.models.inspection.inspection_req_enforcement_map import InspectionReqEnforcementMap
from compliance_api.models.inspection.inspection_req_source_detail import InspectionReqSourceDetail
from compliance_api.models.inspection_record import InspectionRecord, IRStatusEnum
from compliance_api.models.order import (
    Order, OrderInspectionRequirementMap, OrderProgressEnum, OrderReplaceStatusEnum, OrderStatusEnum)
from compliance_api.models.requirement_source import RequirementSourceEnum
from compliance_api.services import CaseFileService, InspectionService
from compliance_api.services.inspection_requirement import InspectionRequirementService
from compliance_api.services.report.case_file_management import CaseFileManagementReportGenerator
from compliance_api.services.report.project_compliance import ProjectComplianceReportGenerator
from compliance_api.services.service_utils import ServiceUtils
from compliance_api.services.inspection_record.inspection_record_builder import InspectionRecordDataBuilder
from tests.utilities.factory_scenario import InspectionScenario


class TestEnforcementSummaryAPHandling:
    """Tests for standalone vs. combined AP phrasing in build_enforcement_summary."""

    _PROJECT_DETAILS = {
        "proponent": "Test Mining Ltd.",
        "eac_certificate": "M99-01",
        "name": "Test Mine Project",
    }

    # -------------------------------------------------------------------------
    # Helpers
    # -------------------------------------------------------------------------

    def _create_ap_requirement(self, inspection_id, sort_order=1):
        """Create a non-compliant requirement with AP enforcement action and source details."""
        requirement = InspectionRequirement(
            inspection_id=inspection_id,
            summary="AP requirement summary",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="AP requirement finding",
            sort_order=sort_order,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(requirement)
        db.session.flush()

        db.session.add(InspectionReqEnforcementMap(
            enforcement_action_id=6,  # ADMINISTRATIVE_PENALTY_RECOMMENDATION
            requirement_id=requirement.id,
        ))

        # SCHEDULE_B yields "Condition <condition_number>" via get_requirement_source_number_field
        db.session.add(InspectionReqSourceDetail(
            requirement_id=requirement.id,
            requirement_source_id=RequirementSourceEnum.SCHEDULE_B.value,
            condition_number="21",
            source_title="Schedule B - Table of Conditions",
            description="AP source description",
        ))

        db.session.commit()
        return requirement

    def _create_ap_record(self, inspection_id, requirement_id):
        """Create an AdministrativePenalty linked to the given requirement."""
        ap = AdministrativePenalty(
            inspection_id=inspection_id,
            referral_status=ReferralStatusEnum.PREPARING_REFERRAL_FOR_AEO,
        )
        db.session.add(ap)
        db.session.flush()

        db.session.add(AdministrativePenaltyInspectionRequirementMap(
            administrative_penalty_id=ap.id,
            inspection_requirement_id=requirement_id,
        ))
        db.session.commit()
        return ap

    def _create_wl_requirement(self, inspection_id, sort_order=2):
        """Create a requirement with WARNING_LETTER enforcement action (no WL record needed)."""
        requirement = InspectionRequirement(
            inspection_id=inspection_id,
            summary="WL requirement summary",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="WL requirement finding",
            sort_order=sort_order,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(requirement)
        db.session.flush()

        db.session.add(InspectionReqEnforcementMap(
            enforcement_action_id=4,  # WARNING_LETTER
            requirement_id=requirement.id,
        ))
        db.session.commit()
        return requirement

    def _build_enforcement_summary(self, inspection):
        """Instantiate the builder, pre-populate project_details, and run build_enforcement_summary."""
        builder = InspectionRecordDataBuilder(inspection, IRStatusEnum.FINAL.value)
        builder.data["project_details"] = self._PROJECT_DETAILS
        builder.build_enforcement_summary()
        return builder.data.get("enforcement_summary", "")

    # -------------------------------------------------------------------------
    # Scenario 1a: Standalone AP — no AP record created yet
    # -------------------------------------------------------------------------

    def test_standalone_ap_no_record_omits_in_addition(self, created_inspection, mocker):
        """Standalone AP with no AP record must not use additive phrasing."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_ap_requirement(created_inspection.id)

        summary = self._build_enforcement_summary(created_inspection)

        assert "In addition" not in summary

    def test_standalone_ap_no_record_includes_non_compliance_statement(self, created_inspection, mocker):
        """Standalone AP with no AP record must generate a full non-compliance statement."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_ap_requirement(created_inspection.id)

        summary = self._build_enforcement_summary(created_inspection)

        # Template wraps between "is not" and "compliant with", so check each side of the break
        assert "is not" in summary
        assert "compliant with" in summary
        assert "may be referred to a decision maker" in summary
        assert "administrative penalty" in summary

    # -------------------------------------------------------------------------
    # Scenario 1b: Standalone AP — AP record exists
    # -------------------------------------------------------------------------

    def test_standalone_ap_with_record_omits_in_addition(self, created_inspection, mocker):
        """Standalone AP with an AP record must still not use additive phrasing."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        requirement = self._create_ap_requirement(created_inspection.id)
        self._create_ap_record(created_inspection.id, requirement.id)

        summary = self._build_enforcement_summary(created_inspection)

        assert "In addition" not in summary

    def test_standalone_ap_with_record_references_requirement_number(self, created_inspection, mocker):
        """Standalone AP summary must reference the correct requirement position number."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        # Create two plain REQ requirements before the AP requirement so the AP
        # requirement ends up as the 3rd REQ when numbered by position.
        for sort_order in (1, 2):
            req = InspectionRequirement(
                inspection_id=created_inspection.id,
                summary=f"Plain requirement {sort_order}",
                topic_id=1,
                req_type=InspectionRequirementTypeEnum.REQ,
                compliance_finding_id=1,
                findings="finding",
                sort_order=sort_order,
                is_active=True,
                is_deleted=False,
            )
            db.session.add(req)
        db.session.commit()

        requirement = self._create_ap_requirement(created_inspection.id, sort_order=3)
        self._create_ap_record(created_inspection.id, requirement.id)

        summary = self._build_enforcement_summary(created_inspection)

        assert "Requirement 3" in summary

    def test_standalone_ap_no_record_lists_requirements_ascending(self, created_inspection, mocker):
        """Requirements created out of order must be referenced in ascending order."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_ap_requirement(created_inspection.id, sort_order=2)
        self._create_ap_requirement(created_inspection.id, sort_order=1)

        summary = self._build_enforcement_summary(created_inspection)

        assert "Requirement 1, Requirement 2" in summary

    def test_ap_record_lists_requirements_ascending(self, created_inspection, mocker):
        """Requirements associated with an AP record out of order must be referenced in ascending order."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        later = self._create_ap_requirement(created_inspection.id, sort_order=2)
        earlier = self._create_ap_requirement(created_inspection.id, sort_order=1)
        ap = self._create_ap_record(created_inspection.id, later.id)
        db.session.add(AdministrativePenaltyInspectionRequirementMap(
            administrative_penalty_id=ap.id,
            inspection_requirement_id=earlier.id,
        ))
        db.session.commit()

        summary = self._build_enforcement_summary(created_inspection)

        assert "Requirement 1, Requirement 2" in summary

    # -------------------------------------------------------------------------
    # Scenario 2: AP alongside another special enforcement action
    # -------------------------------------------------------------------------

    def test_ap_with_warning_letter_uses_additive_phrasing(self, created_inspection, mocker):
        """AP present alongside WARNING_LETTER must retain 'In addition' phrasing."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        ap_requirement = self._create_ap_requirement(created_inspection.id, sort_order=1)
        self._create_ap_record(created_inspection.id, ap_requirement.id)
        self._create_wl_requirement(created_inspection.id, sort_order=2)

        summary = self._build_enforcement_summary(created_inspection)

        assert "In addition" in summary

    def test_ap_linked_across_inspections_only_references_current_requirements(
        self, created_inspection, created_staff, mocker
    ):
        """An AP shared with another inspection must not pull in that inspection's requirements."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        other_data = copy.copy(InspectionScenario.default_value.value)
        other_data["case_file_id"] = created_inspection.case_file_id
        other_data["primary_officer_id"] = created_staff.id
        other_data["initiation_id"] = 1
        other_data["start_date"] = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%fZ")
        other_inspection = InspectionService.create(other_data)

        # The other inspection's Requirement 1 owns the AP.
        other_requirement = self._create_ap_requirement(other_inspection.id, sort_order=1)
        ap = self._create_ap_record(other_inspection.id, other_requirement.id)

        # This inspection's Requirement 2 is linked to the existing AP.
        db.session.add(InspectionRequirement(
            inspection_id=created_inspection.id,
            summary="Plain requirement",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="finding",
            sort_order=1,
            is_active=True,
            is_deleted=False,
        ))
        requirement = self._create_ap_requirement(created_inspection.id, sort_order=2)
        db.session.add(AdministrativePenaltyInspectionRequirementMap(
            administrative_penalty_id=ap.id,
            inspection_requirement_id=requirement.id,
        ))
        db.session.commit()

        summary = self._build_enforcement_summary(created_inspection)

        assert "Requirement 2" in summary
        assert "Requirement 1" not in summary


class TestRequirementNumberingWithRegulatoryConsideration:
    """Regulatory Considerations must not consume a Requirement number in enforcement summaries."""

    _PROJECT_DETAILS = {
        "proponent": "Test Mining Ltd.",
        "eac_certificate": "M99-01",
        "name": "Test Mine Project",
    }

    def _create_reg_consideration(self, inspection_id, sort_order):
        """Create a Regulatory Consideration (REG type) with no enforcement action."""
        reg = InspectionRequirement(
            inspection_id=inspection_id,
            summary="Regulatory consideration summary",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REG,
            compliance_finding_id=1,
            findings="Regulatory findings",
            sort_order=sort_order,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(reg)
        db.session.commit()
        return reg

    def _create_ap_requirement(self, inspection_id, sort_order):
        """Create a REQ with AP enforcement action and a Schedule B source detail."""
        requirement = InspectionRequirement(
            inspection_id=inspection_id,
            summary="AP requirement summary",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="AP requirement finding",
            sort_order=sort_order,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(requirement)
        db.session.flush()

        db.session.add(InspectionReqEnforcementMap(
            enforcement_action_id=6,  # ADMINISTRATIVE_PENALTY_RECOMMENDATION
            requirement_id=requirement.id,
        ))
        db.session.add(InspectionReqSourceDetail(
            requirement_id=requirement.id,
            requirement_source_id=RequirementSourceEnum.SCHEDULE_B.value,
            condition_number="5",
            source_title="Schedule B - Table of Conditions",
            description="Source description",
        ))
        db.session.commit()
        return requirement

    def _create_ap_record(self, inspection_id, requirement_id):
        """Create an AdministrativePenalty linked to the given requirement."""
        ap = AdministrativePenalty(
            inspection_id=inspection_id,
            referral_status=ReferralStatusEnum.PREPARING_REFERRAL_FOR_AEO,
        )
        db.session.add(ap)
        db.session.flush()
        db.session.add(AdministrativePenaltyInspectionRequirementMap(
            administrative_penalty_id=ap.id,
            inspection_requirement_id=requirement_id,
        ))
        db.session.commit()
        return ap

    def _build_enforcement_summary(self, inspection):
        builder = InspectionRecordDataBuilder(inspection, IRStatusEnum.FINAL.value)
        builder.data["project_details"] = self._PROJECT_DETAILS
        builder.build_enforcement_summary()
        return builder.data.get("enforcement_summary", "")

    def test_reg_created_before_req_does_not_shift_requirement_number(
        self, created_inspection, mocker
    ):
        """Scenario 2 from the bug report: REG at sort_order=1 must not push the first REQ to 'Requirement 2'."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        # REG is created first and gets sort_order=1
        self._create_reg_consideration(created_inspection.id, sort_order=1)
        # The only REQ gets sort_order=2, but it is the 1st REQ by position
        req = self._create_ap_requirement(created_inspection.id, sort_order=2)
        self._create_ap_record(created_inspection.id, req.id)

        summary = self._build_enforcement_summary(created_inspection)

        assert "Requirement 1" in summary
        assert "Requirement 2" not in summary

    def test_reg_in_middle_does_not_create_numbering_gap(
        self, created_inspection, mocker
    ):
        """REG between two REQs must not skip a number — second REQ must be 'Requirement 2'."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        # First REQ (no AP)
        plain_req = InspectionRequirement(
            inspection_id=created_inspection.id,
            summary="Plain requirement",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="finding",
            sort_order=1,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(plain_req)
        db.session.commit()

        # REG in the middle
        self._create_reg_consideration(created_inspection.id, sort_order=2)

        # Second REQ with AP gets sort_order=3 but is the 2nd REQ by position
        req = self._create_ap_requirement(created_inspection.id, sort_order=3)
        self._create_ap_record(created_inspection.id, req.id)

        summary = self._build_enforcement_summary(created_inspection)

        assert "Requirement 2" in summary
        assert "Requirement 3" not in summary

    def test_reg_only_produces_no_enforcement_summary(
        self, created_inspection, mocker
    ):
        """A Regulatory Consideration with no Enforcement Action must not produce an enforcement summary."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_reg_consideration(created_inspection.id, sort_order=1)

        summary = self._build_enforcement_summary(created_inspection)

        assert summary == ""

    def test_reg_is_not_referenced_alongside_enforcement_action(
        self, created_inspection, mocker
    ):
        """The enforcement summary must not reference Regulatory Considerations even when an action exists."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_reg_consideration(created_inspection.id, sort_order=1)
        req = self._create_ap_requirement(created_inspection.id, sort_order=2)
        self._create_ap_record(created_inspection.id, req.id)

        summary = self._build_enforcement_summary(created_inspection)

        assert "Regulatory Considerations" not in summary


class TestInspectionScopeRequirementSource:
    """Tests for the requirement source cited in build_inspection_scope."""

    def _create_requirement(self, inspection_id, requirement_source_id, source_title):
        """Create a requirement with a single section-numbered source detail."""
        requirement = InspectionRequirement(
            inspection_id=inspection_id,
            summary="dust control",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="finding",
            sort_order=1,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(requirement)
        db.session.flush()
        db.session.add(InspectionReqSourceDetail(
            requirement_id=requirement.id,
            requirement_source_id=requirement_source_id,
            section_number="12.4",
            source_title=source_title,
            description="source description",
        ))
        db.session.commit()

    def _build_inspection_scope(self, inspection):
        """Run build_inspection_scope and return the rendered scope."""
        builder = InspectionRecordDataBuilder(inspection, IRStatusEnum.PRELIMINARY.value)
        builder.build_inspection_scope()
        return builder.data["inspection_scope"]

    def test_other_source_cites_source_title(self, created_inspection, mocker):
        """When the source is Other, the scope cites the entered Source Title."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_requirement(
            created_inspection.id, RequirementSourceEnum.OTHER.value, "Order in Council 296/2026"
        )

        scope = self._build_inspection_scope(created_inspection)

        assert "Section 12.4 of Order in Council 296/2026 with respect to dust control" in scope
        assert "of Other" not in scope

    def test_non_other_source_keeps_source_name(self, created_inspection, mocker):
        """Sources other than Other keep citing the requirement source name."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_requirement(
            created_inspection.id, RequirementSourceEnum.ACT_2018.value, "Some Title"
        )

        scope = self._build_inspection_scope(created_inspection)

        assert "Some Title" not in scope
        assert "with respect to dust control" in scope


class TestEnforcementSummaryAdvisory:
    """Advisory statements in build_enforcement_summary."""

    ADVISORY = EnforcementActionOptionEnum.ADVISORY
    NOTICE_OF_NON_COMPLIANCE = EnforcementActionOptionEnum.NOTICE_OF_NON_COMPLIANCE

    _PROJECT_DETAILS = {
        "proponent": "Test Mining Ltd.",
        "eac_certificate": "M99-01",
        "name": "Test Mine Project",
    }

    def _create_requirement(self, inspection_id, enforcement_action_id, condition_number, sort_order):
        """Create a REQ with an enforcement action and a Schedule B source."""
        requirement = InspectionRequirement(
            inspection_id=inspection_id,
            summary="Requirement summary",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=1,
            findings="finding",
            sort_order=sort_order,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(requirement)
        db.session.flush()
        db.session.add(InspectionReqEnforcementMap(
            enforcement_action_id=enforcement_action_id,
            requirement_id=requirement.id,
        ))
        db.session.add(InspectionReqSourceDetail(
            requirement_id=requirement.id,
            requirement_source_id=RequirementSourceEnum.SCHEDULE_B.value,
            condition_number=condition_number,
            source_title="Schedule B - Table of Conditions",
            description="Source description",
        ))
        db.session.commit()
        return requirement

    def _build_enforcement_summary(self, inspection):
        builder = InspectionRecordDataBuilder(inspection, IRStatusEnum.FINAL.value)
        builder.data["project_details"] = self._PROJECT_DETAILS
        builder.build_enforcement_summary()
        return " ".join(builder.data.get("enforcement_summary", "").split())

    def test_advisory_generates_statement(self, created_inspection, mocker):
        """Advisory produces a non-compliance statement."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=1)

        summary = self._build_enforcement_summary(created_inspection)

        assert "is not compliant with Condition 7" in summary
        assert "has been issued an Advisory. See Requirement 1 for further information." in summary

    def test_advisory_generates_one_statement_per_requirement(self, created_inspection, mocker):
        """Each Advisory requirement gets its own statement."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=1)
        self._create_requirement(created_inspection.id, self.ADVISORY.value, "8", sort_order=2)

        summary = self._build_enforcement_summary(created_inspection)

        assert summary.count("has been issued an Advisory") == 2
        assert "See Requirement 1 for further information." in summary
        assert "See Requirement 2 for further information." in summary

    def test_advisory_generates_statement_for_historical_inspection(self, created_inspection, mocker):
        """Historical inspections also get the Advisory statement."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)
        created_inspection.is_history = True
        db.session.commit()

        self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=1)

        summary = self._build_enforcement_summary(created_inspection)

        assert "has been issued an Advisory. See Requirement 1 for further information." in summary

    def test_advisory_alongside_notice_of_non_compliance(self, created_inspection, mocker):
        """Advisory leaves the Notice of Non-Compliance statement unchanged."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_requirement(created_inspection.id, self.NOTICE_OF_NON_COMPLIANCE.value, "5", sort_order=1)
        self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=2)

        summary = self._build_enforcement_summary(created_inspection)

        assert "has been issued a Notice of Non-Compliance. See Requirement 1 for further information." in summary
        assert "has been issued an Advisory. See Requirement 2 for further information." in summary

    def test_advisory_listed_before_other_actions(self, created_inspection, mocker):
        """Advisory comes first in the summary, ahead of lower action ids."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        self._create_requirement(created_inspection.id, self.NOTICE_OF_NON_COMPLIANCE.value, "5", sort_order=1)
        self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=2)

        summary = self._build_enforcement_summary(created_inspection)

        assert summary.index("has been issued an Advisory") < summary.index(
            "has been issued a Notice of Non-Compliance"
        )

    def test_advisory_listed_first_for_historical_inspection(self, created_inspection, mocker):
        """Historical inspections also list Advisory first."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)
        created_inspection.is_history = True
        db.session.commit()

        self._create_requirement(created_inspection.id, self.NOTICE_OF_NON_COMPLIANCE.value, "5", sort_order=1)
        self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=2)

        summary = self._build_enforcement_summary(created_inspection)

        assert summary.index("has been issued an Advisory") < summary.index(
            "has been issued a Notice of Non-Compliance"
        )

    def test_advisory_displayed_as_enforcement_action_in_final_ir(self, created_inspection, mocker):
        """Final IR displays Advisory as the enforcement action."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

        requirement = self._create_requirement(created_inspection.id, self.ADVISORY.value, "7", sort_order=1)
        requirement.compliance_finding_id = ComplianceFindingOptionEnum.OUT.value
        db.session.commit()

        assert ServiceUtils.get_enforcement_action(requirement, IRStatusEnum.FINAL.value) == "Advisory"


class TestEnforcementSummaryReferralToOrder:
    """Referral to Order in the Enforcement Summary and the requirement's Enforcement Action."""

    AP = EnforcementActionOptionEnum.ADMINISTRATIVE_PENALTY_RECOMMENDATION
    ORDER = EnforcementActionOptionEnum.ORDER
    REFERRAL = EnforcementActionOptionEnum.REFERRAL_TO_ORDER
    REFERRAL_TEXT = (
        "Test Mining Ltd. may be issued an Order under Section 53 of the <i>Environmental Assessment Act</i> (2018) "
        "and will be provided additional information regarding the potential Order."
    )

    @pytest.fixture(autouse=True)
    def setup(self, mocker):
        """Allow access for every test."""
        mocker.patch("compliance_api.auth.jwt.contains_role", return_value=True)

    def _create_requirement(
        self, inspection_id, actions, condition_number, sort_order=1, source=RequirementSourceEnum.SCHEDULE_B
    ):
        """Create an Out requirement carrying the given enforcement actions, inserted in order."""
        requirement = InspectionRequirement(
            inspection_id=inspection_id,
            summary="Requirement summary",
            topic_id=1,
            req_type=InspectionRequirementTypeEnum.REQ,
            compliance_finding_id=ComplianceFindingOptionEnum.OUT.value,
            findings="finding",
            sort_order=sort_order,
            is_active=True,
            is_deleted=False,
        )
        db.session.add(requirement)
        db.session.flush()
        for action in actions:
            db.session.add(InspectionReqEnforcementMap(
                enforcement_action_id=action.value, requirement_id=requirement.id
            ))
            db.session.flush()
        db.session.add(InspectionReqSourceDetail(
            requirement_id=requirement.id,
            requirement_source_id=source.value,
            condition_number=condition_number,
            source_title="Source title",
            description="Source description",
        ))
        db.session.commit()
        return requirement

    def _create_ap_record(self, inspection_id, *requirement_ids):
        """Create an AP record linked to the requirements."""
        penalty = AdministrativePenalty(
            inspection_id=inspection_id,
            referral_status=ReferralStatusEnum.PREPARING_REFERRAL_FOR_AEO,
        )
        db.session.add(penalty)
        db.session.flush()
        for requirement_id in requirement_ids:
            db.session.add(AdministrativePenaltyInspectionRequirementMap(
                administrative_penalty_id=penalty.id, inspection_requirement_id=requirement_id
            ))
        db.session.commit()

    def _build_enforcement_summary(self, inspection, ir_status=IRStatusEnum.FINAL):
        builder = InspectionRecordDataBuilder(inspection, ir_status.value)
        builder.data["project_details"] = TestEnforcementSummaryAPHandling._PROJECT_DETAILS
        builder.build_enforcement_summary()
        return " ".join((builder.data.get("enforcement_summary") or "").split())

    def test_sentence_shown_without_a_record(self, created_inspection):
        """The Final sentence needs no record, and the closing paragraph follows once."""
        self._create_requirement(created_inspection.id, [self.REFERRAL], "7")

        summary = self._build_enforcement_summary(created_inspection)

        assert "Test Mining Ltd. is not compliant with Condition 7 of" in summary
        assert f"{self.REFERRAL_TEXT} See Requirement 1 for further information." in summary
        assert summary.count("EA C&amp;E may inspect to determine if") == 1

    def test_requirements_merged_and_grouped_by_source(self, created_inspection):
        """Several requirements give one sentence, grouped by source, in requirement order."""
        self._create_requirement(created_inspection.id, [self.REFERRAL], "9", sort_order=3)
        self._create_requirement(
            created_inspection.id, [self.REFERRAL], "8", sort_order=2, source=RequirementSourceEnum.EAC_CERTIFICATE
        )
        self._create_requirement(created_inspection.id, [self.REFERRAL], "7", sort_order=1)

        summary = self._build_enforcement_summary(created_inspection)

        assert summary.count("may be issued an Order") == 1
        assert summary.index("Condition 7, Condition 9 of") < summary.index("Condition 8 of")
        assert "See Requirement 1, Requirement 2, Requirement 3 for further information." in summary

    def test_not_disclosed_on_preliminary_record(self, created_inspection):
        """The Preliminary record has no sentence and reads To Be Determined."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL], "7")

        assert self._build_enforcement_summary(created_inspection, IRStatusEnum.PRELIMINARY) == ""
        assert (
            ServiceUtils.get_enforcement_action(requirement, IRStatusEnum.PRELIMINARY.value) == "To Be Determined"
        )

    def test_enforcement_action_on_final_record(self, created_inspection):
        """The Final record points to the Enforcement Summary."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL], "7")

        assert (
            ServiceUtils.get_enforcement_action(requirement, IRStatusEnum.FINAL.value)
            == "Referral to Order - Refer to Enforcement Summary"
        )

    @pytest.mark.parametrize("primary", [REFERRAL, ORDER])
    def test_enforcement_action_on_final_record_lists_primary_first(self, created_inspection, primary):
        """The primary action is named first, even when the second action was stored first."""
        requirement = self._create_requirement(
            created_inspection.id, [EnforcementActionOptionEnum.VIOLATION_TICKET, primary], "7"
        )
        primary_name = "Referral to Order" if primary == self.REFERRAL else "Order"

        assert (
            ServiceUtils.get_enforcement_action(requirement, IRStatusEnum.FINAL.value)
            == f"{primary_name}, Violation Ticket - Refer to Enforcement Summary"
        )

    def test_grid_case_file_and_reports_show_name_without_status_or_number(self, created_inspection):
        """Every list shows Referral to Order by name, with no status or document number."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL], "7")

        requirement.summary = "Referral to Order list views"
        # Reports only list inspections that have an inspection record
        db.session.add(InspectionRecord(
            inspection_id=created_inspection.id,
            ir_status_id=IRStatusEnum.PRELIMINARY.value,
        ))
        db.session.commit()

        grid_rows, _ = InspectionRequirementService.get_all_inspection_requirements(
            {"summary": requirement.summary}
        )
        grid_row = next(item for item in grid_rows if item["id"] == requirement.id)
        assert grid_row["enforcement_action"]["name"] == "Referral to Order"
        assert not grid_row["status"] and not grid_row["progress"] and not grid_row["enforcement_number"]

        inspections = InspectionService.get_inspection_details(created_inspection.case_file_id)
        details = next(item for item in inspections if item.id == created_inspection.id).requirement_details
        assert [detail["enforcement_action"] for detail in details] == [
            {"id": self.REFERRAL.value, "name": "Referral to Order"}
        ]

        project_report = ProjectComplianceReportGenerator({"project_id": created_inspection.project_id})
        case_file_report = CaseFileManagementReportGenerator({})
        for rows in (
            project_report._format_inspection_requirements_data(
                project_report._build_inspection_requirements_query(created_inspection.project_id).all()
            ),
            case_file_report._format_inspections_tab_data(case_file_report._build_inspections_tab_query().all()),
        ):
            row = next(row for row in rows if row["enforcement_action"] == "Referral to Order")
            assert not row["enforcement_status"] and not row["enforcement_document_number"]

    def _create_draft_order(self, inspection, requirement, issued):
        """Create a Draft Order for the requirement, issued (OTBH) or still Drafting."""
        order = Order(
            inspection_id=inspection.id,
            issuing_officer_id=inspection.primary_officer_id,
            order_number=f"TEST_CF{requirement.id:04d}_OR001_DRAFT",
            is_draft=True,
            order_status=OrderStatusEnum.OTBH if issued else OrderStatusEnum.CREATED,
            order_progress=OrderProgressEnum.ISSUED if issued else OrderProgressEnum.DRAFTING,
            order_replace_status=OrderReplaceStatusEnum.ORIGINAL,
        )
        db.session.add(order)
        db.session.flush()
        db.session.add(OrderInspectionRequirementMap(order_id=order.id, inspection_requirement_id=requirement.id))
        db.session.commit()
        return order

    @pytest.mark.parametrize("issued", [False, True])
    def test_draft_order_is_not_an_order_on_the_record(self, created_inspection, issued):
        """A Draft Order, issued or not, never gives the Order sentence; the referral wording stays."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL], "7")
        self._create_draft_order(created_inspection, requirement, issued)

        final = self._build_enforcement_summary(created_inspection)
        assert self.REFERRAL_TEXT in final
        assert "has been issued under" not in final
        assert self._build_enforcement_summary(created_inspection, IRStatusEnum.PRELIMINARY) == ""
        assert (
            ServiceUtils.get_enforcement_action(requirement, IRStatusEnum.PRELIMINARY.value) == "To Be Determined"
        )

    @pytest.mark.parametrize("draft_order", [None, False, True])
    def test_referral_to_order_never_blocks_closing(self, created_inspection, draft_order):
        """No Draft Order, one in Drafting, or one issued: none blocks closing the inspection or case file."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL], "7")
        if draft_order is not None:
            self._create_draft_order(created_inspection, requirement, issued=draft_order)

        pending = InspectionService.get_pending_items(created_inspection.id)
        assert [item for item in pending if (item.get("requirement") or {}).get("id") == requirement.id] == []
        open_orders = CaseFileService.get_open_enforcement_actions(created_inspection.case_file_id)["orders"]
        assert open_orders == []

    def test_grid_shows_draft_order_number_and_status(self, created_inspection):
        """With a Draft Order, the requirement grid shows its number, status and progress."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL], "7")
        requirement.summary = "Referral to Order with a Draft Order"
        db.session.commit()
        self._create_draft_order(created_inspection, requirement, issued=True)

        grid_rows, _ = InspectionRequirementService.get_all_inspection_requirements(
            {"summary": requirement.summary}
        )
        grid_row = next(item for item in grid_rows if item["id"] == requirement.id)
        assert grid_row["enforcement_number"] == f"TEST_CF{requirement.id:04d}_OR001_DRAFT"
        assert grid_row["status"]["id"] == OrderStatusEnum.OTBH.name
        assert grid_row["progress"]["id"] == OrderProgressEnum.ISSUED.name

    def test_ap_on_same_requirement_behaves_as_added_to_order(self, created_inspection):
        """AP added to Referral to Order appears only once its record exists, after the referral sentence."""
        requirement = self._create_requirement(created_inspection.id, [self.REFERRAL, self.AP], "7")

        summary = self._build_enforcement_summary(created_inspection)
        assert self.REFERRAL_TEXT in summary
        assert "administrative penalty" not in summary

        self._create_ap_record(created_inspection.id, requirement.id)
        summary = self._build_enforcement_summary(created_inspection)
        assert summary.index(self.REFERRAL_TEXT) < summary.index("In addition, the findings for Requirement 1 may be")

    def test_ap_on_another_requirement_stays_standalone(self, created_inspection):
        """An AP-only requirement keeps its stand-alone sentence when another requirement has Referral to Order."""
        self._create_requirement(created_inspection.id, [self.REFERRAL], "7", sort_order=1)
        self._create_requirement(created_inspection.id, [self.AP], "8", sort_order=2)

        summary = self._build_enforcement_summary(created_inspection)

        assert self.REFERRAL_TEXT in summary
        assert "The findings for Requirement 2 may be referred to a decision maker" in summary
        assert "In addition" not in summary

    @pytest.mark.parametrize("recorded", [(), (0,), (1,), (0, 1)])
    def test_ap_wording_chosen_per_requirement(self, created_inspection, recorded):
        """An AP-only requirement keeps its stand-alone sentence beside one with Referral to Order and AP."""
        requirement_ids = [
            self._create_requirement(created_inspection.id, actions, condition, sort_order=sort_order).id
            for sort_order, (actions, condition) in enumerate(
                [([self.REFERRAL, self.AP], "7"), ([self.AP], "8")], start=1
            )
        ]
        if recorded:
            self._create_ap_record(created_inspection.id, *(requirement_ids[index] for index in recorded))

        summary = self._build_enforcement_summary(created_inspection)

        assert summary.count("Test Mining Ltd. is not compliant with Condition 8 of") == 1
        assert summary.count("The findings for Requirement 2 may be referred to a decision maker") == 1
        assert summary.count("In addition, the findings for Requirement 1 may be") == (1 if 0 in recorded else 0)
        assert "In addition, the findings for Requirement 2" not in summary
        assert "Requirement 1, Requirement 2" not in summary

    @pytest.mark.parametrize("primary", [ORDER, REFERRAL])
    @pytest.mark.parametrize("secondary", [
        AP, EnforcementActionOptionEnum.CHARGE_RECOMMENDATION, EnforcementActionOptionEnum.VIOLATION_TICKET
    ])
    def test_primary_action_sorted_first(self, created_inspection, primary, secondary):
        """The primary action comes first even when the second action was stored first."""
        requirement = self._create_requirement(created_inspection.id, [secondary, primary], "7")

        assert [action.enforcement_action_id for action in requirement.sorted_enforcement_actions] == [
            primary.value, secondary.value
        ]
