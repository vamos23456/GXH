import React, { useState, useEffect, useRef, useMemo } from "react";
import NoisePointsPrimitive from "@/Components/CesiumMap/NoisePointsPrimitive";
import {
    Cartesian3,
    Cartographic,
    Color,
    Math as CMath,
    JulianDate
} from "cesium";
import {
    calculateAircraftNoise,
    generateNoiseGrid,
    getFlightPhaseNoise,
    calculateHorizontalDistance
} from "@/util/NoiseCalculation";

/**
 * 优化点（与原版相比）：
 * 1) 显式渲染：开启 viewer.scene.requestRenderMode，仅在必要时 requestRender；
 * 2) Tick 订阅：只有 shouldFly 为 true 才订阅 onTick；
 * 3) 限频 UI：用 ref 承载高频变量，仅每 100ms setState 刷面板；
 * 4) 结果复用：posProp.getValue 复用 scratch 对象，避免频繁分配；
 * 5) 保留原有离散点可视化（NoisePointsPrimitive），减少每帧多实体更新；
 *
 * 参考：
 * - Cesium 显式渲染 (requestRenderMode / maximumRenderTimeChange)
 * - 大量 CallbackProperty 会拖慢帧率（改为低频批量更新/点集合）
 */

export default function NoiseVisualization({
                                               posProp,
                                               flightRoute,
                                               shouldFly,
                                               flightStartTime,
                                               viewerRef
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

    // 启用显式渲染（只做一次）
    useEffect(() => {
        const viewer = viewerRef?.current?.cesiumElement;
        if (!viewer) return;
        viewer.scene.requestRenderMode = true; // 只在必要时渲染
        // 时间驱动的变化（灯光/插值等）触发阈值：每 0.1s 至少一帧
        viewer.scene.maximumRenderTimeChange = 0.1;
    }, [viewerRef]);

    // 颜色刻度（保持与原版一致）
    const NOISE_COLOR_SCALE = useMemo(() => [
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
    ], []);

    const getColorForNoise = (noise) => {
        if (!Number.isFinite(noise) || noise <= 0) return Color.TRANSPARENT;
        const clamped = Math.max(0, Math.min(100, noise));
        for (let i = NOISE_COLOR_SCALE.length - 1; i >= 0; i--) {
            const cur = NOISE_COLOR_SCALE[i];
            if (clamped >= cur.level) return cur.color;
        }
        return NOISE_COLOR_SCALE[0].color;
    };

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
            const estSource = getFlightPhaseNoise(lonLatAlt.alt, speedRef.current, verticalSpeedRef.current);
            currentSourceNoiseRef.current = estSource;
            // 与地面参考点的传播（此处可替换为你应用的接收点）
            const recv = { lon: lonLatAlt.lon, lat: lonLatAlt.lat, alt: 0 };
            const L = calculateAircraftNoise(estSource, lonLatAlt, recv, { temperature: 15, humidity: 70, frequency: 1000 });
            return L;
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
                    const dH = calculateHorizontalDistance(prev.pos, cur);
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
            {/* 离散噪音采样点（内部应尽量批量更新 PointPrimitiveCollection） */}
            <NoisePointsPrimitive
                viewerRef={viewerRef}
                posProp={posProp}
                flightStartTime={flightStartTime}
                sampleDist={20}
                noiseThreshold={50}
                getSourceNoise={() => currentSourceNoiseRef.current || 100}
            />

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
