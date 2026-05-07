const toBool = (value, defaultValue = false) => {
    if (value === undefined) return defaultValue;
    return String(value).toLowerCase() === "true";
};

const toNumber = (value, defaultValue) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : defaultValue;
};

export const featureFlags = {
    usePythonBackend: toBool(import.meta.env.VITE_USE_PY_BACKEND, false),
    usePythonNoise: toBool(
        import.meta.env.VITE_USE_PY_NOISE,
        toBool(import.meta.env.VITE_USE_PY_BACKEND, false)
    ),
    pyApiBaseUrl: (import.meta.env.VITE_PY_API_BASE_URL || "").replace(/\/+$/, ""),
    pyApiTimeoutMs: toNumber(import.meta.env.VITE_PY_API_TIMEOUT_MS, 2500),
};

export function buildApiUrl(path) {
    if (!path.startsWith("/")) {
        throw new Error(`API path must start with '/': ${path}`);
    }
    return featureFlags.pyApiBaseUrl ? `${featureFlags.pyApiBaseUrl}${path}` : path;
}

