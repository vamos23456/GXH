import { postJson } from "@/services/httpClient";

export async function getRouteStats(waypoints) {
    return await postJson("/api/route/stats", { waypoints });
}

export async function validateRouteData(route) {
    return await postJson("/api/route/validate", { route });
}

export async function getAircraftNoise(sourceNoise, sourcePos, receiverPos, options = {}) {
    const result = await postJson("/api/noise/calculate", {
        sourceNoise,
        sourcePos,
        receiverPos,
        options,
    });
    if (!Number.isFinite(result?.noise)) {
        throw new Error("Invalid noise response");
    }
    return result.noise;
}

export async function getAircraftNoiseBatch(sourceNoise, sourcePos, receiverPositions, options = {}) {
    const result = await postJson("/api/noise/calculate-batch", {
        sourceNoise,
        sourcePos,
        receiverPositions,
        options,
    });
    if (!Array.isArray(result?.noises)) {
        throw new Error("Invalid noise batch response");
    }
    return result.noises;
}

export async function getRouteComputedSamples(waypoints, speedMps = 250) {
    const result = await postJson("/api/route/compute", {
        waypoints,
        speedMps,
    });
    if (!Array.isArray(result?.samples)) {
        throw new Error("Invalid route compute response");
    }
    return result;
}
