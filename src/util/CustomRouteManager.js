/**
 * 自定义航线管理器（Python API版）
 */

import { deleteJson, getJson, postJson } from "@/services/httpClient";
import { getRouteStats, validateRouteData } from "@/services/algorithmService";

export const CUSTOM_AIRPORT_CODE = "CUSTOM";

function encodeFileName(fileName) {
    return encodeURIComponent(fileName);
}

/**
 * 生成自定义航线文件名（仅用于展示）
 */
export function generateCustomRouteFileName(routeName, timestamp) {
    const cleanName = routeName.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, "_");
    const timeStr = timestamp || new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    return `CUSTOM_${cleanName}_${timeStr}.csv`;
}

export function convertWaypointsToCSV(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) {
        throw new Error("航路点数据无效");
    }
    const headers = ["Num", "Id", "Lat", "Lon", "Alt"];
    const csvRows = [headers.join(",")];
    waypoints.forEach((waypoint, index) => {
        const row = [
            index,
            waypoint.name || waypoint.Id || `航路点${index + 1}`,
            waypoint.Lat || waypoint.lat,
            waypoint.Lon || waypoint.lon,
            waypoint.Alt || waypoint.alt || 0
        ];
        csvRows.push(row.join(","));
    });
    return csvRows.join("\n");
}

export function downloadCSVFile(waypoints, fileName) {
    try {
        const csvContent = convertWaypointsToCSV(waypoints);
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);
            link.setAttribute("download", `${fileName}.csv`);
            link.style.visibility = "hidden";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
    } catch (error) {
        console.error("下载CSV文件失败:", error);
        throw error;
    }
}

export function parseCSVToWaypoints(csvContent) {
    const lines = csvContent.trim().split("\n");
    if (lines.length < 2) {
        throw new Error("CSV文件格式无效");
    }
    const headers = lines[0].split(",").map((h) => h.trim());
    const waypoints = [];
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",").map((v) => v.trim());
        if (values.length < headers.length) continue;

        const waypoint = {};
        headers.forEach((header, index) => {
            switch (header.toLowerCase()) {
                case "num":
                    waypoint.Num = parseInt(values[index]) || 0;
                    break;
                case "id":
                    waypoint.Id = values[index];
                    waypoint.name = values[index];
                    break;
                case "lat":
                    waypoint.Lat = parseFloat(values[index]);
                    break;
                case "lon":
                    waypoint.Lon = parseFloat(values[index]);
                    break;
                case "alt":
                    waypoint.Alt = parseFloat(values[index]) || 0;
                    break;
            }
        });
        if (!isNaN(waypoint.Lat) && !isNaN(waypoint.Lon)) {
            waypoints.push(waypoint);
        }
    }
    return waypoints;
}

export async function loadCustomRouteManifest() {
    const result = await getJson("/api/custom-routes?targetDirectory=CUSTOM");
    return Array.isArray(result?.routes) ? result.routes : [];
}

export async function saveCustomRouteManifest(manifest) {
    // 已由后端托管 manifest，前端不直接写。
    return Array.isArray(manifest);
}

export async function addRouteToManifest(routeInfo) {
    // 兼容旧接口，实际由 saveCustomRouteToFile 统一处理。
    return !!routeInfo;
}

export async function removeRouteFromManifest(fileName) {
    const result = await deleteJson(`/api/custom-routes/${encodeFileName(fileName)}?targetDirectory=CUSTOM`);
    return !!result?.success;
}

export async function saveCustomRouteToFile(route, targetDirectory = "CUSTOM") {
    const validation = await validateRouteData(route);
    if (!validation?.isValid) {
        throw new Error(`航线数据无效: ${(validation?.errors || []).join(", ")}`);
    }

    // 保持调用链一致，先触发后端规则口径计算
    await getRouteStats(route.waypoints);

    return await postJson("/api/custom-routes", {
        route,
        targetDirectory
    });
}

export async function loadCustomRouteFile(fileName) {
    const result = await getJson(`/api/custom-routes/${encodeFileName(fileName)}?targetDirectory=CUSTOM`);
    return Array.isArray(result?.waypoints) ? result.waypoints : [];
}

export async function deleteCustomRoute(fileName) {
    const result = await deleteJson(`/api/custom-routes/${encodeFileName(fileName)}?targetDirectory=CUSTOM`);
    return !!result?.success;
}

export async function getCustomRoutesStats() {
    return await getJson("/api/custom-routes-stats?targetDirectory=CUSTOM");
}

export default {
    generateCustomRouteFileName,
    convertWaypointsToCSV,
    parseCSVToWaypoints,
    downloadCSVFile,
    loadCustomRouteManifest,
    saveCustomRouteManifest,
    addRouteToManifest,
    removeRouteFromManifest,
    saveCustomRouteToFile,
    loadCustomRouteFile,
    deleteCustomRoute,
    getCustomRoutesStats,
    CUSTOM_AIRPORT_CODE
};

