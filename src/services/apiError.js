export class ApiError extends Error {
    constructor({ message, method, path, status = 0, detail = "" }) {
        super(message || "API request failed");
        this.name = "ApiError";
        this.method = method;
        this.path = path;
        this.status = status;
        this.detail = detail || "";
    }
}

export function getUserErrorMessage(error, fallback = "请求失败") {
    if (!error) return fallback;
    if (error instanceof ApiError) {
        if (error.detail) return error.detail;
        if (error.status) return `${fallback}（HTTP ${error.status}）`;
        return fallback;
    }
    if (typeof error.message === "string" && error.message.trim()) {
        return error.message;
    }
    return fallback;
}

