"""In-memory API metrics collector."""

from __future__ import annotations

import threading
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple


class ApiMetrics:
    def __init__(self, latency_window: int = 500):
        self._lock = threading.Lock()
        self._requests_total: Dict[Tuple[str, str, int], int] = defaultdict(int)
        self._latency_ms_by_route: Dict[Tuple[str, str], Deque[float]] = defaultdict(
            lambda: deque(maxlen=latency_window)
        )

    def record(self, method: str, path: str, status_code: int, latency_ms: float) -> None:
        key = (method, path, int(status_code))
        route_key = (method, path)
        with self._lock:
            self._requests_total[key] += 1
            self._latency_ms_by_route[route_key].append(float(latency_ms))

    @staticmethod
    def _percentile(values, pct: float) -> float:
        if not values:
            return 0.0
        ordered = sorted(values)
        idx = int(round((len(ordered) - 1) * pct))
        idx = max(0, min(idx, len(ordered) - 1))
        return float(ordered[idx])

    def snapshot(self) -> Dict:
        with self._lock:
            requests_total = dict(self._requests_total)
            latencies = {k: list(v) for k, v in self._latency_ms_by_route.items()}

        routes = []
        for route_key, values in latencies.items():
            method, path = route_key
            if not values:
                continue
            routes.append(
                {
                    "method": method,
                    "path": path,
                    "count": len(values),
                    "avgMs": round(sum(values) / len(values), 2),
                    "p95Ms": round(self._percentile(values, 0.95), 2),
                    "maxMs": round(max(values), 2),
                }
            )

        totals = []
        for (method, path, status), count in requests_total.items():
            totals.append(
                {
                    "method": method,
                    "path": path,
                    "status": status,
                    "count": count,
                }
            )
        return {"requests": totals, "latencies": routes}


api_metrics = ApiMetrics()

