"""Test suite for Draft Orders (COMP-974)."""

import copy
import json
from http import HTTPStatus
from io import BytesIO
from urllib.parse import urljoin

import pytest
from docx import Document

from compliance_api.models.enforcement_action import EnforcementActionOptionEnum
from compliance_api.models.order import Order, OrderProgressEnum, OrderStatusEnum
from compliance_api.services import InspectionRequirementService
from tests.utilities.factory_scenario.inspection_requirement_scenario import InspectionRequirementScenario
from tests.utilities.factory_scenario.order_scenario import OrderScenario


API_BASE_URL = "/api/orders/"
ORDER = EnforcementActionOptionEnum.ORDER.value
REFERRAL_TO_ORDER = EnforcementActionOptionEnum.REFERRAL_TO_ORDER.value


@pytest.fixture
def make_requirement(app, created_inspection, mocker):
    """Return a factory creating a requirement with the given enforcement action."""
    mocker.patch("compliance_api.auth.jwt.contains_role").return_value = True
    mocker.patch(
        "compliance_api.services.service_utils.ServiceUtils.access_check_update_for_inspection"
    ).return_value = True

    def _make(action_id):
        requirement_data = copy.copy(InspectionRequirementScenario.default_value.value)
        requirement_data["enforcement_action_ids"] = [action_id]
        return InspectionRequirementService.create(created_inspection.id, requirement_data)

    return _make


def _create(client, headers, inspection, requirement, **extra):
    data = copy.copy(OrderScenario.default_value.value)
    data["inspection_id"] = inspection.id
    data["issuing_officer_id"] = inspection.primary_officer_id
    data["inspection_requirement_ids"] = [requirement.id]
    data.update(extra)
    return client.post(API_BASE_URL, data=json.dumps(data), headers=headers)


def _serial(order_number):
    """Return the OR serial of an order number: ABC_CF0001_OR002_DRAFT -> OR002."""
    return order_number.removesuffix("_DRAFT").rsplit("_", 1)[-1]


def test_draft_order_numbers_share_the_order_sequence(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """OR001, then OR002_DRAFT, then OR003: the draft reserves OR002."""
    first = _create(client, auth_header_super_user, created_inspection, make_requirement(ORDER))
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )
    third = _create(client, auth_header_super_user, created_inspection, make_requirement(ORDER))
    next_draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )

    assert first.status_code == HTTPStatus.CREATED, first.json
    assert draft.status_code == HTTPStatus.CREATED, draft.json
    assert _serial(first.json["order_number"]) == "OR001"
    assert draft.json["order_number"].endswith("_OR002_DRAFT")
    assert draft.json["is_draft"] is True
    assert draft.json["order_progress"]["id"] == OrderProgressEnum.DRAFTING.name
    assert _serial(third.json["order_number"]) == "OR003"
    assert not third.json["order_number"].endswith("_DRAFT")
    assert next_draft.json["order_number"].endswith("_OR004_DRAFT")


def test_deleted_draft_order_number_is_reused(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """A Draft Order deleted in Drafting frees its number, as a deleted Order does."""
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )
    client.delete(urljoin(API_BASE_URL, str(draft.json["id"])), headers=auth_header_super_user)

    order = _create(client, auth_header_super_user, created_inspection, make_requirement(ORDER))
    assert _serial(order.json["order_number"]) == "OR001"


def test_order_number_reserved_by_draft_cannot_be_entered(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """With OR001_DRAFT in the case file, OR001 cannot be given to another order."""
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )
    reserved = draft.json["order_number"].removesuffix("_DRAFT")

    result = _create(
        client, auth_header_super_user, created_inspection, make_requirement(ORDER), order_number=reserved
    )
    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_draft_order_number_cannot_be_entered(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """A Draft Order is always created new: its number is generated."""
    result = _create(
        client,
        auth_header_super_user,
        created_inspection,
        make_requirement(REFERRAL_TO_ORDER),
        is_draft=True,
        order_number="HISTORICAL_OR009",
    )
    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_draft_order_requires_referral_to_order_requirements(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """A Draft Order covers Referral to Order requirements only, and an Order covers Order ones only."""
    draft_on_order = _create(
        client, auth_header_super_user, created_inspection, make_requirement(ORDER), is_draft=True
    )
    order_on_referral = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER)
    )
    assert draft_on_order.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert order_on_referral.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_draft_order_template_has_grounds_for_issuance(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """A generated Draft Order uses the Draft Order template; an Order keeps the Order template."""
    draft = _create(
        client,
        auth_header_super_user,
        created_inspection,
        make_requirement(REFERRAL_TO_ORDER),
        is_draft=True,
        where_as=None,
        now_therefore=None,
    )
    order = _create(
        client,
        auth_header_super_user,
        created_inspection,
        make_requirement(ORDER),
        where_as=None,
        now_therefore=None,
    )
    assert "GROUNDS FOR ISSUANCE" in draft.json["where_as"]
    assert "GROUNDS FOR ISSUANCE" not in order.json["where_as"]


def test_issue_draft_order_moves_it_to_otbh(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """Issuing a Draft Order sets OTBH and saves both dates; it can no longer be deleted."""
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )
    issue = copy.copy(OrderScenario.issue_value.value)
    issue["response_due_date"] = "2027-01-15T08:00:00.000000Z"

    result = client.patch(
        urljoin(API_BASE_URL, f"{draft.json['id']}/issue"), data=json.dumps(issue), headers=auth_header_super_user
    )
    assert result.status_code == HTTPStatus.NO_CONTENT

    issued = Order.find_by_id(draft.json["id"])
    assert issued.order_status == OrderStatusEnum.OTBH
    assert issued.order_progress == OrderProgressEnum.ISSUED
    assert issued.date_issued is not None
    assert issued.response_due_date.date().isoformat() == "2027-01-15"

    delete = client.delete(urljoin(API_BASE_URL, str(issued.id)), headers=auth_header_super_user)
    assert delete.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_issue_draft_order_without_response_due_date(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """The Response Due Date is optional when issuing."""
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )
    result = client.patch(
        urljoin(API_BASE_URL, f"{draft.json['id']}/issue"),
        data=json.dumps(OrderScenario.issue_value.value),
        headers=auth_header_super_user,
    )
    assert result.status_code == HTTPStatus.NO_CONTENT
    issued = Order.find_by_id(draft.json["id"])
    assert issued.order_status == OrderStatusEnum.OTBH
    assert issued.response_due_date is None


def test_otbh_draft_order_saves_only_response_due_date(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """An issued Draft Order is read-only except for the Response Due Date."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    draft = _create(client, auth_header_super_user, created_inspection, requirement, is_draft=True)
    client.patch(
        urljoin(API_BASE_URL, f"{draft.json['id']}/issue"),
        data=json.dumps(OrderScenario.issue_value.value),
        headers=auth_header_super_user,
    )

    update = {
        "inspection_id": created_inspection.id,
        "inspection_requirement_ids": [requirement.id],
        "where_as": "Changed",
        "response_due_date": "2027-02-01T08:00:00.000000Z",
    }
    result = client.patch(
        urljoin(API_BASE_URL, str(draft.json["id"])), data=json.dumps(update), headers=auth_header_super_user
    )
    assert result.status_code == HTTPStatus.OK, result.json

    saved = Order.find_by_id(draft.json["id"])
    assert saved.where_as == draft.json["where_as"]
    assert saved.response_due_date.date().isoformat() == "2027-02-01"


def _issued_with_due_date(client, headers, inspection, requirement):
    """Create a Draft Order and issue it with a Response Due Date of 2027-01-15."""
    draft = _create(client, headers, inspection, requirement, is_draft=True)
    issue = copy.copy(OrderScenario.issue_value.value)
    issue["response_due_date"] = "2027-01-15T08:00:00.000000Z"
    client.patch(urljoin(API_BASE_URL, f"{draft.json['id']}/issue"), data=json.dumps(issue), headers=headers)
    return draft.json["id"]


def test_otbh_update_without_response_due_date_is_refused(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """A save that leaves out the Response Due Date (a drawer opened before issuance) keeps the date."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    order_id = _issued_with_due_date(client, auth_header_super_user, created_inspection, requirement)

    update = {
        "inspection_id": created_inspection.id,
        "inspection_requirement_ids": [requirement.id],
        "where_as": "Changed",
    }
    result = client.patch(urljoin(API_BASE_URL, str(order_id)), data=json.dumps(update), headers=auth_header_super_user)
    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY, result.json
    assert Order.find_by_id(order_id).response_due_date.date().isoformat() == "2027-01-15"


def test_otbh_update_with_null_response_due_date_clears_it(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """An explicit null clears the Response Due Date."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    order_id = _issued_with_due_date(client, auth_header_super_user, created_inspection, requirement)

    update = {
        "inspection_id": created_inspection.id,
        "inspection_requirement_ids": [requirement.id],
        "response_due_date": None,
    }
    result = client.patch(urljoin(API_BASE_URL, str(order_id)), data=json.dumps(update), headers=auth_header_super_user)
    assert result.status_code == HTTPStatus.OK, result.json
    assert Order.find_by_id(order_id).response_due_date is None


def test_draft_order_is_not_offered_or_linked_as_an_order(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """Draft Orders are left out of the existing-order list and cannot be linked or replaced."""
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )

    listed = client.get(
        urljoin(API_BASE_URL, f"projectwise?case_file_id={created_inspection.case_file_id}"),
        headers=auth_header_super_user,
    )
    assert draft.json["id"] not in [order["id"] for order in listed.json]

    link = client.post(
        urljoin(API_BASE_URL, "links"),
        data=json.dumps(
            {
                "order_id": draft.json["id"],
                "inspection_id": created_inspection.id,
                "inspection_requirement_ids": [make_requirement(ORDER).id],
            }
        ),
        headers=auth_header_super_user,
    )
    assert link.status_code == HTTPStatus.UNPROCESSABLE_ENTITY

    replace = client.post(
        urljoin(API_BASE_URL, f"{draft.json['id']}/replace"), data=json.dumps({}), headers=auth_header_super_user
    )
    assert replace.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_replacement_order_cannot_take_a_number_reserved_by_a_draft(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """Replacing an Order with OR002 is rejected while OR002_DRAFT exists."""
    order = _create(client, auth_header_super_user, created_inspection, make_requirement(ORDER))
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )

    reserved_number = draft.json["order_number"].removesuffix("_DRAFT")
    replace = client.post(
        urljoin(API_BASE_URL, f"{order.json['id']}/replace"),
        data=json.dumps({"replacement_order_number": reserved_number}),
        headers=auth_header_super_user,
    )

    assert replace.status_code == HTTPStatus.UNPROCESSABLE_ENTITY, replace.json
    assert replace.json["message"] == f"Order number '{reserved_number}' already exists"


REQUIREMENTS_URL = "/api/inspections/{inspection_id}/requirements/{requirement_id}"


def _draft_order_for(client, headers, inspection, requirement, issued=False):
    """Create a Draft Order for the requirement, issued to OTBH if asked."""
    draft = _create(client, headers, inspection, requirement, is_draft=True)
    if issued:
        result = client.patch(
            urljoin(API_BASE_URL, f"{draft.json['id']}/issue"),
            data=json.dumps(OrderScenario.issue_value.value),
            headers=headers,
        )
        assert result.status_code == HTTPStatus.NO_CONTENT
    return draft.json["id"]


def _change_action_to_be_determined(client, headers, inspection, requirement):
    data = copy.copy(InspectionRequirementScenario.default_value.value)
    data["enforcement_action_ids"] = [EnforcementActionOptionEnum.TO_BE_DETERMINED.value]
    return client.patch(
        REQUIREMENTS_URL.format(inspection_id=inspection.id, requirement_id=requirement.id),
        data=json.dumps(data),
        headers=headers,
    )


def test_delete_requirement_deletes_its_drafting_draft_order(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """Deleting the only requirement of a Draft Order in Drafting deletes the Draft Order."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    draft_id = _draft_order_for(client, auth_header_super_user, created_inspection, requirement)

    result = client.delete(
        REQUIREMENTS_URL.format(inspection_id=created_inspection.id, requirement_id=requirement.id),
        headers=auth_header_super_user,
    )

    assert result.status_code == HTTPStatus.NO_CONTENT
    assert Order.find_by_id(draft_id) is None


def test_delete_requirement_blocked_by_issued_draft_order(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """A requirement whose Draft Order is issued (OTBH) cannot be deleted."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    draft_id = _draft_order_for(client, auth_header_super_user, created_inspection, requirement, issued=True)

    result = client.delete(
        REQUIREMENTS_URL.format(inspection_id=created_inspection.id, requirement_id=requirement.id),
        headers=auth_header_super_user,
    )

    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert result.json["message"] == "Active order found"
    assert Order.find_by_id(draft_id) is not None


def test_change_action_removes_drafting_draft_order(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """Changing Referral to Order to another action removes its Draft Order in Drafting."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    draft_id = _draft_order_for(client, auth_header_super_user, created_inspection, requirement)

    result = _change_action_to_be_determined(client, auth_header_super_user, created_inspection, requirement)

    assert result.status_code == HTTPStatus.OK, result.json
    assert Order.find_by_id(draft_id) is None


def test_change_action_blocked_by_issued_draft_order(
    client, auth_header_super_user, created_inspection, make_requirement
):
    """Referral to Order cannot be changed once its Draft Order is issued (OTBH)."""
    requirement = make_requirement(REFERRAL_TO_ORDER)
    draft_id = _draft_order_for(client, auth_header_super_user, created_inspection, requirement, issued=True)

    result = _change_action_to_be_determined(client, auth_header_super_user, created_inspection, requirement)

    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY
    assert result.json["message"] == (
        "You cannot change enforcement action as draft order exists and is not in DRAFTING status."
    )
    assert Order.find_by_id(draft_id) is not None


def test_draft_order_docx_has_draft_watermark(
    client, auth_header_super_user, created_inspection, make_requirement, mocker
):
    """The Draft Order DOCX carries a DRAFT watermark in its page header."""
    mocker.patch(
        "compliance_api.services.order.order._create_order_data",
        return_value={"order_details": {"where_as": "<p>a</p>", "now_therefore": "<p>b</p>"}},
    )
    draft = _create(
        client, auth_header_super_user, created_inspection, make_requirement(REFERRAL_TO_ORDER), is_draft=True
    )
    result = client.post(
        urljoin(API_BASE_URL, f"{draft.json['id']}/render"),
        data=json.dumps({"output_format": "docx"}),
        headers=auth_header_super_user,
    )
    assert result.status_code == HTTPStatus.OK
    header_xml = Document(BytesIO(result.data)).sections[0].header._element.xml  # pylint: disable=protected-access
    assert 'string="DRAFT"' in header_xml
