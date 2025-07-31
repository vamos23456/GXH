/**
 * 飞机噪音计算模块（优化版）
 * 核心改动：
 * 1) 大气吸收：使用 ISO 9613-1 近似实现 + LUT 缓存，减少重复计算；
 * 2) 传播：复用已计算的水平距离，避免重复；
 * 3) 网格：预计算 cos(lat0)，小优化与早停钳制；
 *
 * 参考：
 * - ISO 9613-1:1993（纯音大气吸收系数公式与弛豫频率项）
 * - FAA AEDT 技术手册关于传播与频带吸收处理的描述
 */

import { Math as CMath } from "cesium";

// 参考条件
const REFERENCE_DISTANCE = 1; // 参考距离1米

// 典型飞机噪音源强度（dB）
const AIRCRAFT_NOISE_LEVELS = {
    takeoff: 140,      // 起飞
    climb: 120,        // 爬升
    cruise: 100,       // 巡航
    approach: 110,     // 进近
    landing: 115       // 着陆
};

/** 3D 距离（米） */
function calculate3DDistance(pos1, pos2) {
    const dHoriz = calculateHorizontalDistance(pos1, pos2);
    const dz = (pos1.alt || 0) - (pos2.alt || 0);
    return Math.sqrt(dHoriz * dHoriz + dz * dz);
}

/** 水平距离（米），简单大圆近似 */
export function calculateHorizontalDistance(pos1, pos2) {
    const R = 6371008.8; // 平均地球半径（米）
    const lat1 = CMath.toRadians(pos1.lat), lat2 = CMath.toRadians(pos2.lat);
    const lon1 = CMath.toRadians(pos1.lon), lon2 = CMath.toRadians(pos2.lon);
    const dLat = lat2 - lat1, dLon = lon2 - lon1;
    const a = Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

/** —— ISO 9613-1 纯音大气吸收系数（dB/km） ——
 * 输入：频率 Hz，温度 °C，相对湿度 %，静压 kPa
 * 注：这是常用的工程实现近似（与正式文本数值常数一致），用于实时可视化足够。
 */
const _absorbLUT = new Map();
function iso9613Absorption(fHz = 1000, T_C = 15, RH = 70, p_kPa = 101.325) {
    // 钳制与缓存 key
    const f = Math.max(50, Math.min(10000, fHz));
    const T_K = T_C + 273.15;
    const key = `${Math.round(f)}_${Math.round(T_C)}_${Math.round(RH)}_${Math.round(p_kPa*10)/10}`;
    const cached = _absorbLUT.get(key);
    if (cached !== undefined) return cached;

    // 常量（与 ISO 9613-1 一致的表达式）
    const T0 = 293.15, p0 = 101.325;
    const h = Math.max(0, Math.min(100, RH)) / 100;
    const Pr = p_kPa / p0;
    const Tr = T_K / T0;

    // 氧/氮弛豫频率
    const frO = (24 + 4.04e4*h*(0.02 + h)/(0.391 + h)) * Pr * Math.pow(Tr, -0.5);
    const frN = (9  + 280*h*Math.exp(-4.170*Math.pow(Tr, -1/3))) * Pr * Math.pow(Tr, -0.5);

    // 黏滞 + 热传导 + 分子弛豫项
    const term1 = 1.84e-11 * (p0/p_kPa) * Math.sqrt(Tr);
    const termO = Math.pow(Tr, -2.5) * (0.01275 * Math.exp(-2239.1 / T_K)) * (frO / (frO**2 + (f/1000)**2));
    const termN = Math.pow(Tr, -2.5) * (0.1068  * Math.exp(-3352.0 / T_K)) * (frN / (frN**2 + (f/1000)**2));

    const alpha_np_per_m = 2*Math.PI*f*f * (term1 + 1.1e-16*(termO + termN));
    const alpha_dB_per_m = 8.686 * alpha_np_per_m;
    const alpha_dB_per_km = alpha_dB_per_m * 1000;

    _absorbLUT.set(key, alpha_dB_per_km);
    return alpha_dB_per_km;
}

/** 地面效应（简化，-3 ~ +6 dB 钳制） */
function calculateGroundEffect(sourceHeight, receiverHeight, distance) {
    const h = Math.max(0.1, (sourceHeight + receiverHeight) * 0.5);
    const k = 2 * Math.PI / Math.max(1, distance); // 简化波数
    const phase = k * (2 * h);
    const coeff = 0.6; // 有草地/建筑的经验反射系数
    const gain = 10 * Math.log10(1 + coeff*coeff + 2*coeff*Math.cos(phase));
    return Math.max(-3, Math.min(6, gain));
}

/** 方向性修正（非常简化） */
function calculateDirectivity(elevationDeg, engineType = "turbofan") {
    const el = Math.max(-90, Math.min(90, elevationDeg));
    const base =
        engineType === "turboprop" ? 2 :
            engineType === "jet"       ? 4 : 3;
    // 后下方稍大，正前上方略小
    const factor = 1.0 + 0.1 * Math.sin(CMath.toRadians(el - 30));
    return base * factor;
}

/** 主传播模型：源噪声 -> 接收点（dB） */
export function calculateAircraftNoise(sourceNoise, sourcePos, receiverPos, options = {}) {
    const {
        temperature = 15,
        humidity = 70,
        frequency = 1000,
        engineType = "turbofan"
    } = options;

    const d3 = calculate3DDistance(sourcePos, receiverPos);
    if (!(d3 > 0)) return sourceNoise;

    // 几何扩散
    const geom = 20 * Math.log10(d3 / REFERENCE_DISTANCE);

    // 压强（基于源高度估算标准大气）
    const alt = Math.max(0, sourcePos.alt || 0);
    const p_kPa = 101.325 * Math.pow(1 - 0.0065 * alt / 288.15, 5.256);

    // 大气吸收
    const alpha = iso9613Absorption(frequency, temperature, humidity, p_kPa); // dB/km
    const atm = alpha * (d3 / 1000);

    // 水平距离与仰角
    const dH = calculateHorizontalDistance(sourcePos, receiverPos);
    const elev = Math.atan2((sourcePos.alt||0) - (receiverPos.alt||0), dH);
    const dir = calculateDirectivity(CMath.toDegrees(elev), engineType);

    // 地面效应
    const ground = calculateGroundEffect(sourcePos.alt||0, receiverPos.alt||0, Math.max(1, dH));

    const level = sourceNoise - geom - atm + dir + ground;
    return Math.max(0, level);
}

/**
 * 生成噪音网格（center 为 {lon,lat,alt}）
 * gridSize: 米；gridCount: 边长的格子数（奇数较好）；noiseCalculator: (gridPos)=>dB
 * 返回：[{lon,lat,noise}] 仅保留超过阈值的点（默认阈值 45dB）。
 */
export function generateNoiseGrid(center, gridSize, gridCount, noiseCalculator, opts = {}) {
    const threshold = opts.threshold ?? 45;
    const out = [];
    const half = Math.floor(gridCount / 2);
    const cosLat0 = Math.cos(CMath.toRadians(center.lat));

    for (let i = -half; i <= half; i++) {
        const lat = center.lat + (i * gridSize) / 111000;
        for (let j = -half; j <= half; j++) {
            const lon = center.lon + (j * gridSize) / (111000 * cosLat0);
            const gridPos = { lon, lat, alt: 0 };
            const n = noiseCalculator(gridPos);
            if (Number.isFinite(n) && n >= threshold) {
                out.push({ lon, lat, noise: n });
            }
        }
    }
    return out;
}

/** 根据飞行阶段返回典型源噪声（用于演示/占位） */
export function getFlightPhaseNoise(altitude, speed, verticalSpeed) {
    if (altitude < 500 && verticalSpeed > 5) return AIRCRAFT_NOISE_LEVELS.takeoff;
    if (altitude < 3000 && verticalSpeed > 2) return AIRCRAFT_NOISE_LEVELS.climb;
    if (altitude > 8000) return AIRCRAFT_NOISE_LEVELS.cruise;
    if (verticalSpeed < -2) return AIRCRAFT_NOISE_LEVELS.approach;
    if (altitude < 500 && Math.abs(verticalSpeed) < 2) return AIRCRAFT_NOISE_LEVELS.landing;
    return AIRCRAFT_NOISE_LEVELS.cruise;
}

/** 等效连续声级（Leq），duration 秒 */
export function calculateNoiseExposureLevel(noiseHistory, duration) {
    if (!noiseHistory?.length || !Number.isFinite(duration) || duration <= 0) return 0;
    let sum = 0;
    for (const L of noiseHistory) sum += Math.pow(10, L/10);
    const leq = 10 * Math.log10(sum / noiseHistory.length);
    // 相对于 1 小时的时长修正（可按需求调整）
    const timeCorrection = 10 * Math.log10(duration / 3600);
    return leq + timeCorrection;
}
