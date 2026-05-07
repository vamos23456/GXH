import os
import tempfile

from app.services.custom_routes import (
    delete_custom_route,
    load_custom_route_file,
    load_custom_route_manifest,
    save_custom_route,
)


def test_custom_route_crud_cycle() -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
        os.environ["CUSTOM_AIRPORTS_ROOT"] = temp_dir
        route = {
            "name": "TestCustom",
            "description": "test",
            "waypoints": [
                {"name": "A", "Lon": 113.26, "Lat": 23.13, "Alt": 1000},
                {"name": "B", "Lon": 113.27, "Lat": 23.15, "Alt": 1200},
            ],
        }

        save_result = save_custom_route(route, "CUSTOM")
        assert save_result["success"] is True
        assert save_result["fileName"].endswith(".csv")

        manifest = load_custom_route_manifest("CUSTOM")
        assert len(manifest) == 1
        file_name = manifest[0]["name"]

        waypoints = load_custom_route_file(file_name, "CUSTOM")
        assert len(waypoints) == 2
        assert "Lon" in waypoints[0]

        assert delete_custom_route(file_name, "CUSTOM") is True
        manifest_after = load_custom_route_manifest("CUSTOM")
        assert manifest_after == []

        os.environ.pop("CUSTOM_AIRPORTS_ROOT", None)

