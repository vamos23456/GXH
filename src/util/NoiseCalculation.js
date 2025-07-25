/**
 * 基于实际数据的飞机噪音计算工具
 * 参考数据：起飞点(21.976932, 110.915682)噪音93.9dB，目标点(22.028822, 110.99609)噪音98.05dB
 */

import {Cartesian3, Transforms, Math as CesiumMath, Cartographic, Matrix4} from "cesium";

// 常量定义
const REFERENCE_SOURCE = { lat: 21.976932, lon: 110.915682, alt: 0 };
const FINAL_LENGHTH = 30000;
const FINAL_HEIGHT=1800;
const REFERENCE_SOURCE_NOISE = 93.9;
const REFERENCE_TARGET_NOISE = 0;
const DEFAULT_MAX_DISTANCE = 3000;
const DEFAULT_SEGMENTS = 72;
const NOISE_CIRCLE_STEPS = [500, 1000, 1500, 2000, 2500, 3000];

// 预计算衰减系数
const DECAY_COEFFICIENT = (() => {
    // 飞机在1800m高度、水平距离30公里时噪音为0
    // 使用3D距离：sqrt(30000^2 + 1800^2) ≈ 30054m
    const distance3D = Math.sqrt(FINAL_LENGHTH * FINAL_LENGHTH + FINAL_HEIGHT * FINAL_HEIGHT);
    // 线性衰减：0 = 93.9 - k * distance3D
    // k = 93.9 / distance3D
    const k = REFERENCE_SOURCE_NOISE / distance3D;
    console.log(`衰减系数: ${k.toFixed(8)}, 3D距离: ${distance3D.toFixed(2)}m`);
    return k;
})();

// 缓存对象，避免重复创建
const _scratchCartesian3_1 = new Cartesian3();
const _scratchCartesian3_2 = new Cartesian3();
const _scratchCartesian3_3 = new Cartesian3();
const _scratchCartographic = new Cartographic();

/**
 * 计算两点间3D距离
 */
function calculate3DDistance(pos1, pos2) {
    const cart1 = Cartesian3.fromDegrees(pos1.lon, pos1.lat, pos1.alt, undefined, _scratchCartesian3_1);
    const cart2 = Cartesian3.fromDegrees(pos2.lon, pos2.lat, pos2.alt, undefined, _scratchCartesian3_2);
    return Cartesian3.distance(cart1, cart2);
}

/**
 * 计算水平距离（忽略高度差）
 */
function calculateHorizontalDistance(pos1, pos2) {
    const cart1 = Cartesian3.fromDegrees(pos1.lon, pos1.lat, 0, undefined, _scratchCartesian3_1);
    const cart2 = Cartesian3.fromDegrees(pos2.lon, pos2.lat, 0, undefined, _scratchCartesian3_2);
    return Cartesian3.distance(cart1, cart2);
}

/**
 * 根据线性衰减模型计算飞机噪音强度
 * @param {number} sourceNoise - 源噪音强度(dB)
 * @param {Object} sourcePos - 源位置 {lon, lat, alt}
 * @param {Object} targetPos - 目标位置 {lon, lat, alt}
 * @returns {number} 目标位置的噪音强度(dB)
 */
export function calculateRealisticPlaneNoise(sourceNoise, sourcePos, targetPos) {
    // 参数验证
    if (!sourcePos || !targetPos || sourceNoise <= 0) {
        return 0;
    }
    
    const distance3D = calculate3DDistance(sourcePos, targetPos);
    
    // 线性衰减公式：noise = sourceNoise - k * distance
    const noise = sourceNoise - DECAY_COEFFICIENT * distance3D;
    
    // 确保噪音不为负值
    return Math.max(0, noise);
}

/**
 * 根据距离和角度计算位置（优化版）
 */
function calculatePositionFromDistanceAndAngle(sourcePos, distance, angle, altitude = null) {
    const sourceCart = Cartesian3.fromDegrees(sourcePos.lon, sourcePos.lat, sourcePos.alt, undefined, _scratchCartesian3_1);
    const transform = Transforms.eastNorthUpToFixedFrame(sourceCart);
    
    const localOffset = Cartesian3.fromElements(
        distance * Math.cos(angle),
        distance * Math.sin(angle),
        (altitude !== null ? altitude - sourcePos.alt : 0),
        _scratchCartesian3_2
    );
    
    const worldOffset = Matrix4.multiplyByPointAsVector(transform, localOffset, _scratchCartesian3_3);
    const targetCart = Cartesian3.add(sourceCart, worldOffset, _scratchCartesian3_1);
    const cartographic = Cartographic.fromCartesian(targetCart, undefined, _scratchCartographic);
    
    return {
        lat: CesiumMath.toDegrees(cartographic.latitude),
        lon: CesiumMath.toDegrees(cartographic.longitude),
        alt: altitude !== null ? altitude : cartographic.height
    };
}

/**
 * 生成飞机当前位置的噪音圆数据（优化版）
 */
export function generateRealisticNoiseCircle(planePos, takeoffPos, takeoffNoise = REFERENCE_SOURCE_NOISE, segments = DEFAULT_SEGMENTS) {
    const noiseData = [];
    const planeCurrentNoise = calculateRealisticPlaneNoise(takeoffNoise, takeoffPos, planePos);
    
    if (planeCurrentNoise <= 0) return noiseData;
    
    const angleStep = CesiumMath.TWO_PI / segments;
    
    for (let i = 0; i < segments; i++) {
        const angle = i * angleStep;
        
        for (const radius of NOISE_CIRCLE_STEPS) {
            const pos = calculatePositionFromDistanceAndAngle(planePos, radius, angle, planePos.alt);
            // 移除maxDistance参数，让噪音自然衰减
            const noise = calculateRealisticPlaneNoise(planeCurrentNoise, planePos, pos);
            
            if (noise > 0) {
                noiseData.push({
                    position: pos,
                    noise: noise,
                    distance: radius
                });
            }
        }
    }
    
    return noiseData;
}

/**
 * 生成噪音等值线（优化版）
 */
export function generateNoiseContours(planePos, takeoffPos, takeoffNoise = REFERENCE_SOURCE_NOISE, noiseLevels = [80, 70, 60, 50, 40, 30, 20, 10]) {
    const contours = [];
    const planeCurrentNoise = calculateRealisticPlaneNoise(takeoffNoise, takeoffPos, planePos);
    
    if (planeCurrentNoise <= 0) return contours;
    
    const angleSteps = DEFAULT_SEGMENTS;
    const angleStep = CesiumMath.TWO_PI / angleSteps;
    
    noiseLevels.forEach(targetLevel => {
        if (targetLevel >= planeCurrentNoise) return;
        
        const contourPoints = [];
        
        for (let i = 0; i < angleSteps; i++) {
            const angle = i * angleStep;
            const foundDistance = findNoiseContourDistance(planePos, planeCurrentNoise, angle, targetLevel);
            
            if (foundDistance && foundDistance < DEFAULT_MAX_DISTANCE) {
                const pos = calculatePositionFromDistanceAndAngle(planePos, foundDistance, angle, planePos.alt);
                contourPoints.push(pos);
            }
        }
        
        if (contourPoints.length > 0) {
            contours.push({
                noiseLevel: targetLevel,
                points: contourPoints
            });
        }
    });
    
    return contours;
}

/**
 * 二分法查找等值线距离（优化版）
 */
function findNoiseContourDistance(planePos, planeCurrentNoise, angle, targetLevel) {
    let minDist = 0;
    let maxDist = 5000; // 增大搜索范围
    const tolerance = 0.5;
    const maxIterations = 20;
    
    for (let iter = 0; iter < maxIterations; iter++) {
        const testDist = (minDist + maxDist) / 2;
        const testPos = calculatePositionFromDistanceAndAngle(planePos, testDist, angle, planePos.alt);
        // 移除maxDistance限制
        const noise = calculateRealisticPlaneNoise(planeCurrentNoise, planePos, testPos);
        
        if (Math.abs(noise - targetLevel) < tolerance) {
            return testDist;
        }
        
        if (noise > targetLevel) {
            minDist = testDist;
        } else {
            maxDist = testDist;
        }
    }
    
    return null;
}



// 导出工具函数
export { calculateHorizontalDistance, calculate3DDistance };
