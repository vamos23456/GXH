import os
import tempfile

from app.services.flights import create_flight, delete_flight, list_flights


def test_flight_crud_cycle() -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
        os.environ["FLIGHTS_ROOT"] = temp_dir

        payload = {
            "name": "CZ234",
            "airport": "hkg",
            "route": "HKG_ABBEY_RNP_Z_RWY_07R_APPROACH",
            "startTime": "2026-02-15T12:00:00Z",
            "createdAt": "2026-02-15T11:00:00Z",
            "status": "active",
        }
        result = create_flight(payload)
        assert result["success"] is True
        assert result["fileName"] == "cz234.json"

        flights = list_flights()
        assert len(flights) == 1
        assert flights[0]["name"] == "CZ234"

        assert delete_flight("cz234.json") is True
        assert list_flights() == []

        os.environ.pop("FLIGHTS_ROOT", None)

