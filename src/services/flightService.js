import { deleteJson, getJson, postJson } from "@/services/httpClient";

export async function listFlights() {
    const result = await getJson("/api/flights");
    return Array.isArray(result?.flights) ? result.flights : [];
}

export async function createFlight(flight) {
    return await postJson("/api/flights", { flight });
}

export async function deleteFlight(fileName) {
    return await deleteJson(`/api/flights/${encodeURIComponent(fileName)}`);
}

