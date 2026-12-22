"""End-to-end checks that the paginated list endpoints reject bad page_size (COMP-932)."""
from http import HTTPStatus
from urllib.parse import urlencode

import pytest

from compliance_api.models import ContinuationReport as ContinuationReportModel
from compliance_api.models import db
from compliance_api.utils.constant import MAX_PAGE_SIZE
from compliance_api.utils.enum import ContextEnum

# Every list endpoint that reads page_size straight from request.args.
LIST_ENDPOINTS = [
    "/api/inspections",
    "/api/case-files",
    "/api/complaints",
    "/api/inspection-requirements",
]

BAD_PAGE_SIZES = [str(MAX_PAGE_SIZE + 1), "1000000", "abc", "0", "-5"]


@pytest.mark.parametrize("url", LIST_ENDPOINTS)
@pytest.mark.parametrize("page_size", BAD_PAGE_SIZES)
def test_rejects_invalid_page_size(client, auth_header_super_user, url, page_size):
    """An out-of-range or non-numeric page_size is a validation error, never a 500."""
    result = client.get(f"{url}?page_size={page_size}", headers=auth_header_super_user)

    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


@pytest.mark.parametrize("url", LIST_ENDPOINTS)
@pytest.mark.parametrize("page_no", ["abc", "0", "-1"])
def test_rejects_invalid_page_no(client, auth_header_super_user, url, page_no):
    """page_no is parsed on the same path and gets the same treatment."""
    result = client.get(f"{url}?page_no={page_no}", headers=auth_header_super_user)

    assert result.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


@pytest.mark.parametrize("url", LIST_ENDPOINTS)
def test_accepts_the_maximum_page_size(client, auth_header_super_user, url):
    """The cap itself is a valid request, so nothing legitimate is broken."""
    result = client.get(
        f"{url}?page_size={MAX_PAGE_SIZE}", headers=auth_header_super_user
    )

    assert result.status_code == HTTPStatus.OK


@pytest.mark.parametrize("url", LIST_ENDPOINTS)
def test_accepts_a_request_without_pagination_parameters(
    client, auth_header_super_user, url
):
    """Omitting the parameters keeps the existing default behaviour."""
    result = client.get(url, headers=auth_header_super_user)

    assert result.status_code == HTTPStatus.OK


def test_continuation_report_rejects_oversized_page_size(
    client, auth_header_super_user, created_case_file
):
    """The continuation report list validates through the schema rather than the parser."""
    result = client.get(
        f"/api/continuation-reports?case_file_id={created_case_file.id}"
        f"&page_size={MAX_PAGE_SIZE + 1}",
        headers=auth_header_super_user,
    )

    assert result.status_code in (
        HTTPStatus.UNPROCESSABLE_ENTITY,
        HTTPStatus.BAD_REQUEST,
    )


def _add_continuation_entry(case_file, text):
    """Insert a continuation report entry for the case file."""
    entry = ContinuationReportModel(
        case_file_id=case_file.id,
        text=text,
        rich_text=text,
        context_type=ContextEnum.CASE_FILE,
        context_id=case_file.id,
    )
    db.session.add(entry)
    db.session.commit()


def _list_continuation_entries(client, headers, case_file, **params):
    """GET the continuation report list for the case file."""
    query = urlencode({"case_file_id": case_file.id, "page_no": 1, "page_size": 10, **params})
    return client.get(f"/api/continuation-reports?{query}", headers=headers)


@pytest.mark.parametrize("search_text", [None, "wildcard"])
def test_continuation_report_page_past_the_end_is_empty_not_404(
    client, auth_header_super_user, created_case_file, search_text
):
    """A page past the last one returns an empty page, not a 404 (COMP-977)."""
    _add_continuation_entry(created_case_file, "wildcard entry")
    params = {"page_no": 99}
    if search_text:
        params["search_text"] = search_text

    result = _list_continuation_entries(
        client, auth_header_super_user, created_case_file, **params
    )

    assert result.status_code == HTTPStatus.OK
    assert result.json["items"] == []
    assert result.json["total"] >= 1


@pytest.mark.parametrize("search_text", ["x_y", "y%z"])
def test_continuation_report_search_treats_wildcards_literally(
    client, auth_header_super_user, created_case_file, search_text
):
    """`_` and `%` in the search match themselves, not any character (COMP-977)."""
    _add_continuation_entry(created_case_file, "wildcard x_y%z")
    _add_continuation_entry(created_case_file, "wildcard xay-z")

    result = _list_continuation_entries(
        client, auth_header_super_user, created_case_file, search_text=search_text
    )

    assert result.status_code == HTTPStatus.OK
    assert [item["text"] for item in result.json["items"]] == ["wildcard x_y%z"]


def test_continuation_report_search_matches_a_literal_backslash(
    client, auth_header_super_user, created_case_file
):
    """A backslash in the search matches itself instead of escaping the next character (COMP-977)."""
    _add_continuation_entry(created_case_file, "wildcard c:\\docs")

    result = _list_continuation_entries(
        client, auth_header_super_user, created_case_file, search_text="c:\\docs"
    )

    assert result.status_code == HTTPStatus.OK
    assert [item["text"] for item in result.json["items"]] == ["wildcard c:\\docs"]
