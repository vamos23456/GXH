from app.services.noise import (
    calculate_aircraft_noise,
    calculate_horizontal_distance,
    calculate_noise_exposure_level,
    generate_noise_grid,
)


def test_horizontal_distance_positive() -> None:
    d = calculate_horizontal_distance(
        {"lon": 113.26, "lat": 23.13, "alt": 0},
        {"lon": 113.27, "lat": 23.13, "alt": 0},
    )
    assert d > 0


def test_aircraft_noise_decreases_with_distance() -> None:
    source = {"lon": 113.26, "lat": 23.13, "alt": 1500}
    near_receiver = {"lon": 113.261, "lat": 23.13, "alt": 0}
    far_receiver = {"lon": 113.30, "lat": 23.13, "alt": 0}

    near = calculate_aircraft_noise(110, source, near_receiver)
    far = calculate_aircraft_noise(110, source, far_receiver)
    assert near > far


def test_noise_exposure_returns_zero_for_invalid_duration() -> None:
    assert calculate_noise_exposure_level([80, 82, 79], 0) == 0


def test_generate_noise_grid_filters_threshold() -> None:
    center = {"lon": 113.26, "lat": 23.13, "alt": 0}

    def calc(_: dict) -> float:
        return 50.0

    points = generate_noise_grid(center, 100.0, 3, calc, threshold=45.0)
    assert len(points) == 9

