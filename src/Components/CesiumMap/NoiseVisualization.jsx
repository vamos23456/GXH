import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { PointPrimitiveCollection } from "resium";
import {
    Cartesian3,
    Cartographic,
    Color,
    Math as CMath,
    JulianDate,
    Transforms,
    Matrix4
} from "cesium";
import { getAircraftNoise, getAircraftNoiseBatch } from "@/services/algorithmService";

function calculateHorizontalDistanceMeters(pos1, pos2) {
    const R = 6371008.8;
    const lat1 = CMath.toRadians(pos1.lat);
    const lat2 = CMath.toRadians(pos2.lat);
    const lon1 = CMath.toRadians(pos1.lon);
    const lon2 = CMath.toRadians(pos2.lon);
    const dLat = lat2 - lat1;
    const dLon = lon2 - lon1;
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function getFlightPhaseSourceNoise(altitude, verticalSpeed) {
    if (altitude < 500 && verticalSpeed > 5) return 140;
    if (altitude < 3000 && verticalSpeed > 2) return 120;
    if (altitude > 8000) return 100;
    if (verticalSpeed < -2) return 110;
    if (altitude < 500 && Math.abs(verticalSpeed) < 2) return 115;
    return 100;
}

// 颜色刻度（保持与原版一致）
const NOISE_COLOR_SCALE = [
    { level: 0, color: Color.TRANSPARENT },
    { level: 10, color: Color.fromCssColorString('#00C0FF').withAlpha(0.25) },
    { level: 15, color: Color.fromCssColorString('#00A0FF').withAlpha(0.3) },
    { level: 20, color: Color.fromCssColorString('#0080FF').withAlpha(0.4) },
    { level: 30, color: Color.fromCssColorString('#0040FF').withAlpha(0.5) },
    { level: 40, color: Color.fromCssColorString('#00FFFF').withAlpha(0.6) },
    { level: 45, color: Color.fromCssColorString('#00FF80').withAlpha(0.65) },
    { level: 50, color: Color.fromCssColorString('#00FF00').withAlpha(0.7) },
    { level: 55, color: Color.fromCssColorString('#80FF00').withAlpha(0.75) },
    { level: 60, color: Color.fromCssColorString('#FFFF00').withAlpha(0.8) },
    { level: 65, color: Color.fromCssColorString('#FFD700').withAlpha(0.85) },
    { level: 70, color: Color.fromCssColorString('#FFA500').withAlpha(0.9) },
    { level: 75, color: Color.fromCssColorString('#FF6347').withAlpha(0.95) },
    { level: 80, color: Color.fromCssColorString('#FF0000').withAlpha(1.0) },
    { level: 85, color: Color.fromCssColorString('#DC143C').withAlpha(1.0) },
    { level: 90, color: Color.fromCssColorString('#8B0000').withAlpha(1.0) },
    { level: 95, color: Color.fromCssColorString('#4B0000').withAlpha(1.0) },
];

const getColorForNoise = (noise) => {
    if (!Number.isFinite(noise) || noise <= 0) return Color.TRANSPARENT;
    const clamped = Math.max(0, Math.min(100, noise));
    for (let i = NOISE_COLOR_SCALE.length - 1; i >= 0; i--) {
        const cur = NOISE_COLOR_SCALE[i];
        if (clamped >= cur.level) return cur.color;
    }
    return NOISE_COLOR_SCALE[0].color;
};

/**
 * 优化的噪音可视化组件
 * 使用渐变颜色和性能优化
 */
export default function NoiseVisualization({
    viewerRef,
    posProp,
    shouldFly,
    flightStartTime,
    sampleDist = 80, // 增加采样距离以减少点数
    noiseThreshold = 15, // 提高阈值减少显示的点
    getSourceNoise,
    maxRadius = 1000, // 减小最大半径
    maxPoints = 200   // 减少最大点数
}) {
    // UI 状态（限频更新）
    const [currentPlanePos, setCurrentPlanePos] = useState(null);
    const [currentNoiseLevel, setCurrentNoiseLevel] = useState(0);
    const [flightPhase, setFlightPhase] = useState("idle");

    // 高频数据放 ref
    const speedRef = useRef(0);
    const verticalSpeedRef = useRef(0);
    const currentSourceNoiseRef = useRef(100);
    const lastUIUpdateRef = useRef(0);
    const prevSampleRef = useRef(null); // {time, pos}
    const collectionRef = useRef();
    const lastUpdateTimeRef = useRef(0);
    const lastPositionRef = useRef(null);
    const lastSourceNoiseRef = useRef(0);
    const animationFrameRef = useRef(null);
    const backendNoiseRef = useRef(null);
    const smoothedNoiseRef = useRef(0);
    const backendNoiseInflightRef = useRef(false);
    const lastBackendNoiseCallRef = useRef(0);
    const backendGridNoiseRef = useRef([]);
    const backendGridInflightRef = useRef(false);
    const lastBackendGridCallRef = useRef(0);

    const ringTemplate = useMemo(() => {
        const templates = [];
        let totalPoints = 0;
        for (let r = sampleDist; r < maxRadius && totalPoints < maxPoints; r += sampleDist) {
            const circ = 2 * Math.PI * r;
            const nPts = Math.max(4, Math.ceil(circ / (sampleDist * 3)));
            const maxPtsPerCircle = Math.min(nPts, Math.ceil((maxPoints - totalPoints) / 3));
            if (maxPtsPerCircle <= 0) break;
            const points = [];
            for (let i = 0; i < maxPtsPerCircle && totalPoints < maxPoints; i++) {
                const ang = (i / maxPtsPerCircle) * 2 * Math.PI;
                points.push({
                    x: r * Math.cos(ang),
                    y: r * Math.sin(ang),
                    pixelSize: Math.max(2, Math.min(6, 8 - r / 200)),
                });
                totalPoints++;
            }
            templates.push({ r, points });
        }
        return templates;
    }, [sampleDist, maxRadius, maxPoints]);

    const applyNoisePoints = useCallback((collection, points) => {
        if (!collection || collection.isDestroyed()) return;
        const existingLength = collection.length;
        const nextLength = points.length;

        for (let i = 0; i < nextLength; i++) {
            const p = points[i];
            if (i < existingLength) {
                const prim = collection.get(i);
                prim.show = true;
                prim.position = p.position;
                prim.pixelSize = p.pixelSize;
                prim.color = p.color;
            } else {
                collection.add({
                    show: true,
                    position: p.position,
                    pixelSize: p.pixelSize,
                    color: p.color
                });
            }
        }

        for (let i = nextLength; i < existingLength; i++) {
            const prim = collection.get(i);
            prim.show = false;
        }
    }, []);

    // 启用显式渲染（只做一次）
    useEffect(() => {
        const viewer = viewerRef?.current?.cesiumElement;
        if (!viewer) return;
        viewer.scene.requestRenderMode = true; // 只在必要时渲染
        // 时间驱动的变化（灯光/插值等）触发阈值：每 0.1s 至少一帧
        viewer.scene.maximumRenderTimeChange = 0.1;
    }, [viewerRef]);

    // 组件卸载时的清理
    useEffect(() => {
        return () => {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
            const collection = collectionRef.current?.cesiumElement;
            if (collection && !collection.isDestroyed()) {
                collection.removeAll();
            }
        };
    }, []);

    // 优化的噪音点生成函数
    const generateNoisePoints = useCallback((planePosition, sourceNoise) => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || viewer.isDestroyed()) return;

        const collection = collectionRef.current?.cesiumElement;
        if (!collection || collection.isDestroyed()) return;

        // 缓存当前位置和噪音
        lastPositionRef.current = planePosition.clone();
        lastSourceNoiseRef.current = sourceNoise;

        // ENU 转换矩阵
        const carto = Cartographic.fromCartesian(planePosition);
        const groundCart = Cartesian3.fromRadians(carto.longitude, carto.latitude, 0);
        const enuMat = Transforms.eastNorthUpToFixedFrame(groundCart, undefined, new Matrix4());

        let totalPoints = 0;
        const pointDrafts = [];
        const receiverPositions = [];

        for (const ring of ringTemplate) {
            for (const templatePoint of ring.points) {
                if (totalPoints >= maxPoints) break;
                const local = new Cartesian3(templatePoint.x, templatePoint.y, 0);
                const worldFlat = Matrix4.multiplyByPoint(enuMat, local, new Cartesian3());

                // 简化高度计算
                const carto = Cartographic.fromCartesian(worldFlat);
                const terrainH = viewer.scene.globe.getHeight(carto) || 0;
                carto.height = terrainH + 1;
                const world = Cartesian3.fromRadians(carto.longitude, carto.latitude, carto.height);

                pointDrafts.push({
                    position: world,
                    pixelSize: templatePoint.pixelSize
                });
                receiverPositions.push({
                    lon: CMath.toDegrees(carto.longitude),
                    lat: CMath.toDegrees(carto.latitude),
                    alt: 0
                });
                totalPoints++;
            }            
        }

        const pointCount = pointDrafts.length;
        const backendNoises = backendGridNoiseRef.current;
        const noises = [];
        for (let i = 0; i < pointCount; i++) {
            const p = pointDrafts[i];
            const backendNoise = backendNoises[i];
            if (Number.isFinite(backendNoise)) {
                noises.push(backendNoise);
                continue;
            }
            const cartoDraft = Cartographic.fromCartesian(p.position);
            const recv = {
                lon: CMath.toDegrees(cartoDraft.longitude),
                lat: CMath.toDegrees(cartoDraft.latitude),
                alt: 0
            };
            const planeCarto = Cartographic.fromCartesian(planePosition);
            const sourcePos = {
                lon: CMath.toDegrees(planeCarto.longitude),
                lat: CMath.toDegrees(planeCarto.latitude),
                alt: planeCarto.height || 0
            };
            const noise = sourceNoise - (20 * Math.log10(Math.max(1, calculateHorizontalDistanceMeters(sourcePos, recv))) + 2.0);
            noises.push(noise);
        }

        const points = [];
        for (let i = 0; i < pointCount; i++) {
            const noise = noises[i];
            if (noise < noiseThreshold) continue;
            points.push({
                position: pointDrafts[i].position,
                pixelSize: pointDrafts[i].pixelSize,
                color: getColorForNoise(noise)
            });
        }
        applyNoisePoints(collection, points);

        const now = Date.now();
        const shouldCallBatch =
            !backendGridInflightRef.current &&
            now - lastBackendGridCallRef.current >= 300 && // 从120ms增加到300ms
            receiverPositions.length > 0;
        if (shouldCallBatch) {
            const planeCarto = Cartographic.fromCartesian(planePosition);
            const sourcePos = {
                lon: CMath.toDegrees(planeCarto.longitude),
                lat: CMath.toDegrees(planeCarto.latitude),
                alt: planeCarto.height || 0
            };
            backendGridInflightRef.current = true;
            lastBackendGridCallRef.current = now;
            getAircraftNoiseBatch(
                sourceNoise,
                sourcePos,
                receiverPositions,
                { temperature: 15, humidity: 70, frequency: 1000 }
            )
                .then((result) => {
                    backendGridNoiseRef.current = result;
                })
                .catch((error) => {
                    console.error("Python noise batch failed:", error);
                })
                .finally(() => {
                    backendGridInflightRef.current = false;
                });
        }
    }, [viewerRef, noiseThreshold, maxPoints, applyNoisePoints, ringTemplate]);

    // —— Tick 仅在 shouldFly 时订阅 ——
    useEffect(() => {
        const viewer = viewerRef?.current?.cesiumElement;
        if (!viewer || !posProp) return;
        if (!shouldFly) return;

        const scratchCartesian = new Cartesian3();
        const scratchCarto = new Cartographic();
        const TICK_UI_INTERVAL = 100; // ms

        const updateNoiseLevel = (lonLatAlt) => {
            // 示例：根据阶段给一个源噪声
            const estSource = getFlightPhaseSourceNoise(lonLatAlt.alt, verticalSpeedRef.current);
            currentSourceNoiseRef.current = estSource;
            // 与地面参考点的传播（此处可替换为你应用的接收点）
            const recv = { lon: lonLatAlt.lon, lat: lonLatAlt.lat, alt: 0 };
            const options = { temperature: 15, humidity: 70, frequency: 1000 };

            const now = Date.now();
            const shouldCallBackend =
                !backendNoiseInflightRef.current && now - lastBackendNoiseCallRef.current >= 200; // 从100ms增加到200ms

            if (shouldCallBackend) {
                backendNoiseInflightRef.current = true;
                lastBackendNoiseCallRef.current = now;
                getAircraftNoise(estSource, lonLatAlt, recv, options)
                    .then((noise) => {
                        backendNoiseRef.current = noise;
                    })
                    .catch((error) => {
                        console.error("Python noise calc failed:", error);
                        backendNoiseRef.current = null;
                    })
                    .finally(() => {
                        backendNoiseInflightRef.current = false;
                    });
            }

            const targetNoise = Number.isFinite(backendNoiseRef.current)
                ? backendNoiseRef.current
                : (currentNoiseLevel || estSource);
            if (!Number.isFinite(smoothedNoiseRef.current) || smoothedNoiseRef.current <= 0) {
                smoothedNoiseRef.current = targetNoise;
            } else {
                smoothedNoiseRef.current = smoothedNoiseRef.current + (targetNoise - smoothedNoiseRef.current) * 0.18;
            }
            return smoothedNoiseRef.current;
        };

        const tickCallback = () => {
            const time = viewer.clock.currentTime;
            const cart = posProp.getValue(time, scratchCartesian);
            if (!cart) return;

            // 坐标转换（复用 scratch，避免分配）
            Cartographic.fromCartesian(cart, undefined, scratchCarto);
            const cur = {
                lon: CMath.toDegrees(scratchCarto.longitude),
                lat: CMath.toDegrees(scratchCarto.latitude),
                alt: scratchCarto.height || 0
            };

            // 速度估计
            const prev = prevSampleRef.current;
            if (prev) {
                const dt = JulianDate.secondsDifference(time, prev.time);
                if (dt > 0.01) {
                    const dH = calculateHorizontalDistanceMeters(prev.pos, cur);
                    speedRef.current = (dH / dt) * 3.6;               // km/h
                    verticalSpeedRef.current = (cur.alt - prev.pos.alt) / dt; // m/s
                }
            }
            prevSampleRef.current = { time, pos: cur };

            // 阶段估计
            let phase = "level";
            if (cur.alt < 500 && verticalSpeedRef.current > 5) phase = "takeoff";
            else if (cur.alt < 3000 && verticalSpeedRef.current > 2) phase = "climb";
            else if (cur.alt > 8000) phase = "cruise";
            else if (verticalSpeedRef.current < -2) phase = "approach";
            setFlightPhase(phase);

            // 计算噪声并限频更新 UI
            const L = updateNoiseLevel(cur);
            const now = Date.now();
            if (now - lastUIUpdateRef.current >= TICK_UI_INTERVAL) {
                lastUIUpdateRef.current = now;
                setCurrentPlanePos(cur);
                setCurrentNoiseLevel(L);
                viewer.scene.requestRender(); // 显式请求渲染
            }
        };

        viewer.clock.onTick.addEventListener(tickCallback);
        return () => viewer.clock.onTick.removeEventListener(tickCallback);
    }, [shouldFly, posProp, viewerRef]);

    // 使用 requestAnimationFrame 进行性能优化
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || !posProp || viewer.isDestroyed()) {
            return;
        }

        // 等待集合准备好
        const waitForCollection = () => {
            const collection = collectionRef.current?.cesiumElement;
            if (!collection || collection.isDestroyed()) {
                setTimeout(waitForCollection, 100);
                return;
            }

            startUpdateLoop();
        };

        const startUpdateLoop = () => {
            let lastUpdateTime = 0;
            const UPDATE_INTERVAL = 100; // ~10fps 刷新噪音图，进一步减少性能消耗

            const updateNoise = () => {
                const now = Date.now();
                if (now - lastUpdateTime < UPDATE_INTERVAL) {
                    animationFrameRef.current = requestAnimationFrame(updateNoise);
                    return;
                }
                lastUpdateTime = now;

                if (viewer.isDestroyed()) return;

                const currentTime = viewer.clock.currentTime || flightStartTime;
                const planePos = posProp.getValue(currentTime);
                if (!planePos) {
                    animationFrameRef.current = requestAnimationFrame(updateNoise);
                    return;
                }

                const sourceNoise = Number.isFinite(smoothedNoiseRef.current) && smoothedNoiseRef.current > 0
                    ? smoothedNoiseRef.current
                    : (getSourceNoise ? getSourceNoise() : 100);

                generateNoisePoints(planePos, sourceNoise);
                viewer.scene.requestRender();

                animationFrameRef.current = requestAnimationFrame(updateNoise);
            };

            // 开始更新循环
            updateNoise();
        };

        // 开始等待集合
        waitForCollection();

        return () => {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
        };
    }, [viewerRef, posProp, flightStartTime, getSourceNoise, generateNoisePoints]);

    // 信息面板样式
    const infoStyle = {
        position: "absolute",
        right: 20,
        bottom: 40,
        zIndex: 2000,
        background: "rgba(0,0,0,0.8)",
        color: "#fff",
        padding: "10px",
        fontFamily: "monospace",
        fontSize: "11px",
        borderRadius: "4px",
        border: "1px solid rgba(255,255,255,0.2)"
    };

    const phaseColors = {
        takeoff: "#ff3b30",
        climb: "#ffcc00",
        cruise: "#5ac8fa",
        approach: "#34c759",
        level: "#d1d1d6"
    };

    return (
        <>
            {/* 噪音点集合 */}
            <PointPrimitiveCollection ref={collectionRef} />

            {/* 飞行信息面板（限频刷新） */}
            {currentPlanePos && (
                <div style={infoStyle}>
                    <div style={{ marginBottom: '8px', fontSize: '14px', fontWeight: 'bold' }}>
                        噪音监测系统 {!shouldFly && <span style={{color: '#ffaa00', fontSize: '12px'}}>(已暂停)</span>}
                    </div>
                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '8px' }}>
                        <div>飞行阶段: <span style={{ color: phaseColors[flightPhase] }}>{flightPhase.toUpperCase()}</span></div>
                        <div>速度: {speedRef.current.toFixed(1)} km/h</div>
                        <div>垂直速率: {verticalSpeedRef.current.toFixed(2)} m/s</div>
                        <div>估计噪音: <span style={{ color: getColorForNoise(currentNoiseLevel).toCssColorString() }}>{currentNoiseLevel.toFixed(1)} dB</span></div>
                        <div>坐标: {currentPlanePos.lon.toFixed(5)}, {currentPlanePos.lat.toFixed(5)}, {Math.round(currentPlanePos.alt)} m</div>
                    </div>
                </div>
            )}
        </>
    );
}
