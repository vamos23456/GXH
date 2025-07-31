/**
 * 飞机噪音计算模块
 * 基于SAE-ARP-5534飞机噪音预测标准
 */

import { Math as CMath } from "cesium";

// 参考条件
const REFERENCE_DISTANCE = 1; // 参考距离1米
const REFERENCE_TEMPERATURE = 15; // 参考温度15°C
const REFERENCE_HUMIDITY = 70; // 相对湿度70%
const SOUND_SPEED_15C = 340.3; // 15°C时声速 m/s

// 典型飞机噪音源强度（dB）
const AIRCRAFT_NOISE_LEVELS = {
    takeoff: 140,      // 起飞时
    climb: 130,        // 爬升
    cruise: 120,       // 巡航
    approach: 125,     // 进近
    landing: 115       // 着陆
};

/**
 * 计算两点间的3D距离（米）
 */
function calculate3DDistance(pos1, pos2) {
    const R = 6371000; // 地球半径（米）
    const lat1 = CMath.toRadians(pos1.lat);
    const lat2 = CMath.toRadians(pos2.lat);
    const deltaLat = lat2 - lat1;
    const deltaLon = CMath.toRadians(pos2.lon - pos1.lon);
    
    const a = Math.sin(deltaLat/2) * Math.sin(deltaLat/2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(deltaLon/2) * Math.sin(deltaLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const horizontalDist = R * c;
    
    const verticalDist = Math.abs((pos2.alt || 0) - (pos1.alt || 0));
    return Math.sqrt(horizontalDist * horizontalDist + verticalDist * verticalDist);
}

/**
 * 计算水平距离（米）
 */
export function calculateHorizontalDistance(pos1, pos2) {
    const R = 6371000;
    const lat1 = CMath.toRadians(pos1.lat);
    const lat2 = CMath.toRadians(pos2.lat);
    const deltaLat = lat2 - lat1;
    const deltaLon = CMath.toRadians(pos2.lon - pos1.lon);
    
    const a = Math.sin(deltaLat/2) * Math.sin(deltaLat/2) +
              Math.cos(lat1) * Math.cos(lat2) *
              Math.sin(deltaLon/2) * Math.sin(deltaLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

/**
 * 计算大气吸收系数（dB/km）
 * 基于ISO 9613-1标准
 */
function calculateAtmosphericAbsorption(frequency = 1000, temperature = 15, humidity = 70, altitude = 0) {
    // 简化的大气吸收模型
    const pressure = 101.325 * Math.pow(1 - 0.0065 * altitude / 288.15, 5.256); // kPa
    
    // 频率相关的吸收系数（简化模型）
    const f = frequency / 1000; // 转换为kHz
    const alpha = 0.001 * Math.pow(f, 1.5) * (1 + 0.01 * (temperature - 15)) * (1 - 0.01 * (humidity - 70));
    
    return alpha; // dB/km
}

/**
 * 计算地面效应增益（dB）
 */
function calculateGroundEffect(sourceHeight, receiverHeight, distance) {
    // 简化的地面反射模型
    const directPath = Math.sqrt(distance * distance + Math.pow(sourceHeight - receiverHeight, 2));
    const reflectedPath = Math.sqrt(distance * distance + Math.pow(sourceHeight + receiverHeight, 2));
    
    // 相位差导致的干涉效应
    const pathDifference = reflectedPath - directPath;
    const wavelength = 0.34; // 1000Hz时的波长（米）
    const phaseDifference = (2 * Math.PI * pathDifference) / wavelength;
    
    // 地面反射系数（硬地面约0.9，软地面约0.3）
    const groundReflectionCoeff = 0.6; // 混合地面
    
    // 计算总声压级增益
    const gain = 10 * Math.log10(1 + groundReflectionCoeff * groundReflectionCoeff + 
                                 2 * groundReflectionCoeff * Math.cos(phaseDifference));
    
    return Math.max(-3, Math.min(6, gain)); // 限制在-3到+6dB之间
}

/**
 * 计算飞机噪音传播
 * @param {number} sourceNoise - 源噪音级别（dB）
 * @param {Object} sourcePos - 飞机位置 {lon, lat, alt}
 * @param {Object} receiverPos - 接收点位置 {lon, lat, alt}
 * @param {Object} options - 额外参数
 * @returns {number} 接收点噪音级别（dB）
 */
export function calculateAircraftNoise(sourceNoise, sourcePos, receiverPos, options = {}) {
    const {
        temperature = 15,
        humidity = 70,
        windSpeed = 0,
        windDirection = 0,
        frequency = 1000,
        engineType = 'turbofan' // turbofan, turboprop, jet
    } = options;
    
    // 计算距离
    const distance = calculate3DDistance(sourcePos, receiverPos);
    if (distance < REFERENCE_DISTANCE) return sourceNoise;
    
    // 1. 几何扩散衰减（球面扩散）
    const geometricAttenuation = 20 * Math.log10(distance / REFERENCE_DISTANCE);
    
    // 2. 大气吸收衰减
    const atmosphericAbsorption = calculateAtmosphericAbsorption(
        frequency, 
        temperature, 
        humidity, 
        sourcePos.alt
    );
    const atmosphericAttenuation = atmosphericAbsorption * (distance / 1000);
    
    // 3. 地面效应
    const groundEffect = calculateGroundEffect(
        sourcePos.alt || 0,
        receiverPos.alt || 0,
        calculateHorizontalDistance(sourcePos, receiverPos)
    );
    
    // 4. 指向性修正（飞机噪音的方向性）
    const horizontalDist = calculateHorizontalDistance(sourcePos, receiverPos);
    const elevationAngle = Math.atan2(sourcePos.alt - (receiverPos.alt || 0), horizontalDist);
    const directivityCorrection = calculateDirectivity(CMath.toDegrees(elevationAngle), engineType);
    
    // 5. 多普勒效应（简化）
    // 实际应用中需要考虑飞机速度矢量
    const dopplerShift = 0; // 暂时忽略
    
    // 总噪音级别
    const totalNoise = sourceNoise - geometricAttenuation - atmosphericAttenuation + 
                      groundEffect + directivityCorrection + dopplerShift;
    
    // 确保不会出现负值
    return Math.max(0, totalNoise);
}

/**
 * 计算飞机噪音指向性修正
 */
function calculateDirectivity(elevationAngle, engineType) {
    // 不同发动机类型的指向性模式
    const patterns = {
        turbofan: {
            forward: -5,  // 前方衰减
            side: 0,      // 侧面
            rear: 3       // 后方增强
        },
        turboprop: {
            forward: -3,
            side: 0,
            rear: 2
        },
        jet: {
            forward: -8,
            side: 0,
            rear: 5
        }
    };
    
    const pattern = patterns[engineType] || patterns.turbofan;
    
    // 根据仰角插值
    if (elevationAngle < -30) return pattern.forward;
    if (elevationAngle > 30) return pattern.rear;
    
    // 线性插值
    const ratio = (elevationAngle + 30) / 60;
    return pattern.forward + (pattern.rear - pattern.forward) * ratio;
}

/**
 * 生成噪音网格数据
 * @param {Object} centerPos - 中心位置
 * @param {number} gridSize - 网格大小（米）
 * @param {number} gridCount - 网格数量
 * @param {Function} noiseCalculator - 噪音计算函数
 * @returns {Array} 网格数据
 */
export function generateNoiseGrid(centerPos, gridSize, gridCount, noiseCalculator) {
    const grid = [];
    const halfGrid = Math.floor(gridCount / 2);
    
    for (let i = -halfGrid; i <= halfGrid; i++) {
        for (let j = -halfGrid; j <= halfGrid; j++) {
            // 计算网格点位置
            const offsetLat = (i * gridSize) / 111000; // 纬度偏移（度）
            const offsetLon = (j * gridSize) / (111000 * Math.cos(CMath.toRadians(centerPos.lat))); // 经度偏移
            
            const gridPos = {
                lon: centerPos.lon + offsetLon,
                lat: centerPos.lat + offsetLat,
                alt: 0 // 地面高度
            };
            
            const noise = noiseCalculator(gridPos);
            
            if (noise > 0) {
                grid.push({
                    position: gridPos,
                    noise: noise,
                    gridX: j + halfGrid,
                    gridY: i + halfGrid
                });
            }
        }
    }
    
    return grid;
}

/**
 * 根据飞行阶段获取典型噪音级别
 */
export function getFlightPhaseNoise(altitude, speed, verticalSpeed) {
    // 简单的飞行阶段判断
    if (altitude < 500 && verticalSpeed > 5) {
        return AIRCRAFT_NOISE_LEVELS.takeoff;
    } else if (altitude < 3000 && verticalSpeed > 2) {
        return AIRCRAFT_NOISE_LEVELS.climb;
    } else if (altitude > 8000) {
        return AIRCRAFT_NOISE_LEVELS.cruise;
    } else if (verticalSpeed < -2) {
        return AIRCRAFT_NOISE_LEVELS.approach;
    } else if (altitude < 500 && Math.abs(verticalSpeed) < 2) {
        return AIRCRAFT_NOISE_LEVELS.landing;
    }
    
    // 默认值
    return AIRCRAFT_NOISE_LEVELS.cruise;
}

/**
 * 计算噪音暴露等级（用于累积效应）
 */
export function calculateNoiseExposureLevel(noiseHistory, duration) {
    if (!noiseHistory || noiseHistory.length === 0) return 0;
    
    // 计算等效连续声级 (Leq)
    let sum = 0;
    noiseHistory.forEach(level => {
        sum += Math.pow(10, level / 10);
    });
    
    const leq = 10 * Math.log10(sum / noiseHistory.length);
    
    // 考虑暴露时间的影响
    const timeCorrection = 10 * Math.log10(duration / 3600); // 相对于1小时的修正
    
    return leq + timeCorrection;
}
