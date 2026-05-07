"""Algorithm quality thresholds and performance budgets."""

from __future__ import annotations


ALGORITHM_BUDGETS = {
    "consistencyThresholds": {
        "noiseBatchVsSingleAbsDb": 1e-6,
        "routeComputeDeterministic": True,
    },
    "performanceBudgets": {
        "routeComputeP95Ms": 120,
        "noiseBatch100PointsP95Ms": 80,
        "noiseSingleP95Ms": 20,
    },
}

