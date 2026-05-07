import { buildApiUrl, featureFlags } from "@/config/featureFlags";
import { ApiError } from "@/services/apiError";

function withTimeout(timeoutMs) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    return { controller, timeoutId };
}

function clearTimeoutSafe(timeoutId) {
    clearTimeout(timeoutId);
}

async function parseErrorDetail(response) {
    const text = await response.text();
    if (!text) return "";
    try {
        const parsed = JSON.parse(text);
        if (typeof parsed?.detail === "string") return parsed.detail;
    } catch (_) {
        // ignore json parse error
    }
    return text;
}

async function requestJson(path, method, body, timeoutMs) {
    const { controller, timeoutId } = withTimeout(timeoutMs);
    const url = buildApiUrl(path);
    try {
        const response = await fetch(url, {
            method,
            headers: body ? { "Content-Type": "application/json" } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            signal: controller.signal,
        });

        if (!response.ok) {
            const detail = await parseErrorDetail(response);
            throw new ApiError({
                message: `HTTP ${response.status}`,
                method,
                path,
                status: response.status,
                detail,
            });
        }
        return await response.json();
    } catch (error) {
        if (error?.name === "AbortError") {
            throw new ApiError({
                message: "Request timeout",
                method,
                path,
                status: 0,
                detail: "请求超时，请稍后重试",
            });
        }
        if (error instanceof ApiError) {
            throw error;
        }
        throw new ApiError({
            message: String(error?.message || "Network error"),
            method,
            path,
            status: 0,
            detail: "网络异常，请检查后端服务是否可用",
        });
    } finally {
        clearTimeoutSafe(timeoutId);
    }
}

export async function postJson(path, body, timeoutMs = featureFlags.pyApiTimeoutMs) {
    return requestJson(path, "POST", body, timeoutMs);
}

export async function getJson(path, timeoutMs = featureFlags.pyApiTimeoutMs) {
    return requestJson(path, "GET", null, timeoutMs);
}

export async function deleteJson(path, timeoutMs = featureFlags.pyApiTimeoutMs) {
    return requestJson(path, "DELETE", null, timeoutMs);
}
