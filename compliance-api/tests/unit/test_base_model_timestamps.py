"""Timestamp defaults on BaseModel must be evaluated per insert, not at import."""

from compliance_api.models.base_model import BaseModel


def test_timestamp_defaults_are_callables():
    """A scalar default freezes every row's timestamp at process start."""
    for column in ("created_date", "updated_date"):
        default = getattr(BaseModel, column).default
        assert default.is_callable, f"{column} default must be a callable"
