import React, { useState, useEffect, useRef, useMemo } from "react";
import NoisePointsPrimitive from "@/Components/CesiumMap/NoisePointsPrimitive";
import { 
    Cartesian3, 
    Cartographic, 
    Color, 
    Math as CMath, 
    JulianDate,
    CallbackProperty,
    Material,
    MaterialAppearance,
    GeometryInstance,
    EllipseGeometry,
    Primitive,
    PerInstanceColorAppearance,
    ColorGeometryInstanceAttribute,
    Entity,
    EllipseGraphics,
    ColorMaterialProperty
} from "cesium";
import {
    calculateAircraftNoise,
    generateNoiseGrid,
    getFlightPhaseNoise,
    calculateHorizontalDistance
} from "@/util/NoiseCalculation";

// 圆形噪音展示配置
const MAX_RADIUS = 3000; // 最大半径3km
const CIRCLE_COUNT = 0; // 禁用同心圆，改用离散采样点

// 噪音颜色映射（从低到高，更明显的颜色）
const NOISE_COLOR_SCALE = [
    { level: 0, color: Color.TRANSPARENT },
    { level: 10, color: Color.fromCssColorString('#00C0FF').withAlpha(0.25) }, // 很浅蓝
    { level: 15, color: Color.fromCssColorString('#00A0FF').withAlpha(0.3) },  // 极浅蓝
    { level: 20, color: Color.fromCssColorString('#0080FF').withAlpha(0.4) },  // 浅蓝
    { level: 30, color: Color.fromCssColorString('#0040FF').withAlpha(0.5) },  // 蓝色
    { level: 40, color: Color.fromCssColorString('#00FFFF').withAlpha(0.6) },  // 青色
    { level: 45, color: Color.fromCssColorString('#00FF80').withAlpha(0.65) }, // 青绿
    { level: 50, color: Color.fromCssColorString('#00FF00').withAlpha(0.7) },  // 绿色
    { level: 55, color: Color.fromCssColorString('#80FF00').withAlpha(0.75) }, // 黄绿
    { level: 60, color: Color.fromCssColorString('#FFFF00').withAlpha(0.8) },  // 黄色
    { level: 65, color: Color.fromCssColorString('#FFD700').withAlpha(0.85) }, // 金黄
    { level: 70, color: Color.fromCssColorString('#FFA500').withAlpha(0.9) },  // 橙色
    { level: 75, color: Color.fromCssColorString('#FF6347').withAlpha(0.95) }, // 橙红
    { level: 80, color: Color.fromCssColorString('#FF0000').withAlpha(1.0) },  // 红色
    { level: 85, color: Color.fromCssColorString('#DC143C').withAlpha(1.0) },  // 深红
    { level: 90, color: Color.fromCssColorString('#8B0000').withAlpha(1.0) },  // 暗红
    { level: 95, color: Color.fromCssColorString('#800080').withAlpha(1.0) },  // 紫色
    { level: 100, color: Color.fromCssColorString('#4B0034').withAlpha(1.0) }  // 深紫
];

export default function NoiseVisualization({ 
    posProp, 
    flightRoute, 
    shouldFly, 
    flightStartTime, 
    viewerRef 
}) {
    const [currentPlanePos, setCurrentPlanePos] = useState(null);
    const [currentNoiseLevel, setCurrentNoiseLevel] = useState(0);
    const [flightPhase, setFlightPhase] = useState('ground');
    
    // 图元和参数引用
    const circleEntitiesRef = useRef([]); // 存储圆形实体
    const previousPositionRef = useRef(null);
    const speedRef = useRef(0);
    const verticalSpeedRef = useRef(0);
    const currentSourceNoiseRef = useRef(0); // 当前噪音级别
    
    // 清理函数
    const cleanupCircles = () => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer) return;
        
        circleEntitiesRef.current.forEach(entity => {
            viewer.entities.remove(entity);
        });
        circleEntitiesRef.current = [];
    };
    
    // 初始化圆形实体
    useEffect(() => {
        if (viewerRef.current?.cesiumElement && posProp) {
            initializeCircles();
        }
        
        return () => {
            cleanupCircles();
        };
    }, [posProp, viewerRef]);
    
    // 根据噪音级别获取颜色（优化的平滑插值）
    const getColorForNoise = (noise) => {
        if (noise <= 0) return Color.TRANSPARENT;
        
        // 确保在范围内
        const clampedNoise = Math.max(0, Math.min(100, noise));
        
        for (let i = NOISE_COLOR_SCALE.length - 1; i >= 0; i--) {
            if (clampedNoise >= NOISE_COLOR_SCALE[i].level) {
                if (i === NOISE_COLOR_SCALE.length - 1) {
                    // 直接返回最高级别的颜色
                    return NOISE_COLOR_SCALE[i].color;
                }
                // 在两个级别之间进行平滑插值
                const currentLevel = NOISE_COLOR_SCALE[i];
                const nextLevel = NOISE_COLOR_SCALE[i + 1];
                const ratio = (clampedNoise - currentLevel.level) / 
                             (nextLevel.level - currentLevel.level);
                
                // 使用平滑的插值曲线
                const smoothRatio = ratio * ratio * (3 - 2 * ratio); // 平滑步函数
                const interpolatedColor = Color.lerp(currentLevel.color, nextLevel.color, smoothRatio, new Color());
                
                // 直接返回插值颜色，保持原有透明度
                return interpolatedColor;
            }
        }
        return NOISE_COLOR_SCALE[0].color;
    };
    
    // 创建或更新圆形噪音实体
    const initializeCircles = () => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || !posProp) return;
        
        // 清理旧的实体
        cleanupCircles();
        
        // 创建同心圆实体
        for (let i = CIRCLE_COUNT; i > 0; i--) {
            const normalizedRadius = Math.sqrt(i / CIRCLE_COUNT);
            const radius = normalizedRadius * MAX_RADIUS;
            
            // 确保半径有效
            if (radius <= 0 || !isFinite(radius)) continue;
            
            // 创建动态位置属性
            const dynamicPosition = new CallbackProperty((time) => {
                try {
                    const pos = posProp.getValue(time);
                    if (!pos) return null;
                    const carto = Cartographic.fromCartesian(pos);
                    if (!carto || isNaN(carto.longitude) || isNaN(carto.latitude)) {
                        return null;
                    }
                    return Cartesian3.fromRadians(carto.longitude, carto.latitude, 0);
                } catch (error) {
                    console.warn('动态位置计算错误:', error);
                    return null;
                }
            }, false);
            
            // 预计算该半径的衰减值
            const geometricAttenuation = 20 * Math.log10(Math.max(1, radius)); // 避免log(0)
            const atmosphericAttenuation = radius * 0.005;
            const totalAttenuation = geometricAttenuation + atmosphericAttenuation;
            
            // 确保衰减值有效
            if (!isFinite(totalAttenuation)) continue;
            
            // 创建动态颜色材质属性
            const dynamicMaterial = new ColorMaterialProperty(
                new CallbackProperty((time) => {
                    try {
                        const sourceNoise = currentSourceNoiseRef.current || 100;
                        const noise = Math.max(0, sourceNoise - totalAttenuation);
                        
                        if (noise > 10 && !isNaN(noise) && isFinite(noise)) {
                            return getColorForNoise(noise);
                        }
                        return Color.TRANSPARENT;
                    } catch (error) {
                        console.warn('噪音颜色计算错误:', error);
                        return Color.TRANSPARENT;
                    }
                }, false)
            );
            
            // 创建圆形实体
            const entity = viewer.entities.add({
                position: dynamicPosition,
                ellipse: {
                    semiMajorAxis: radius,
                    semiMinorAxis: radius,
                    height: 0,
                    material: dynamicMaterial,
                    outline: false,
                    classificationType: undefined, // 确保在地形上正确渲染
                    distanceDisplayCondition: undefined // 无距离限制
                }
            });
            
            circleEntitiesRef.current.push(entity);
        }
    };
    
    // 更新噪音级别（位置由CallbackProperty自动更新）
    const updateNoiseLevel = (planePos) => {
        try {
            // 计算当前飞行阶段的噪音
            const sourceNoise = getFlightPhaseNoise(
                planePos.alt || 0,
                speedRef.current || 0,
                verticalSpeedRef.current || 0
            );
            
            // 确保噪音值有效
            if (!isNaN(sourceNoise) && isFinite(sourceNoise)) {
                currentSourceNoiseRef.current = sourceNoise;
                setCurrentNoiseLevel(sourceNoise);
            }
        } catch (error) {
            console.warn('噪音级别更新错误:', error);
        }
    };
    
    // 计算速度和垂直速度
    const updateFlightParameters = (currentPos, currentTime) => {
        if (previousPositionRef.current && previousPositionRef.current.time) {
            const dt = JulianDate.secondsDifference(currentTime, previousPositionRef.current.time);
            if (dt > 0) {
                // 水平速度
                const horizontalDist = calculateHorizontalDistance(
                    previousPositionRef.current.pos,
                    currentPos
                );
                speedRef.current = (horizontalDist / dt) * 3.6; // km/h
                
                // 垂直速度
                const altDiff = currentPos.alt - previousPositionRef.current.pos.alt;
                verticalSpeedRef.current = altDiff / dt; // m/s
            }
        }
        
        previousPositionRef.current = {
            pos: currentPos,
            time: currentTime
        };
    };
    
    // 监听飞机位置变化
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer) return;

        const tickCallback = (clock) => {
            // 只有在飞行时才更新，暂停时保持当前状态
            if (!shouldFly) return;
            
                const currentTime = clock.currentTime || flightStartTime;
                const currentPos = posProp.getValue(currentTime);
                
            if (!currentPos) return;

                const cartographic = Cartographic.fromCartesian(currentPos);
                const currentPosLonLat = {
                    lon: CMath.toDegrees(cartographic.longitude),
                    lat: CMath.toDegrees(cartographic.latitude),
                    alt: cartographic.height
                };

                setCurrentPlanePos(currentPosLonLat);
            updateFlightParameters(currentPosLonLat, currentTime);
            
            // 获取当前噪音级别
            const sourceNoise = getFlightPhaseNoise(
                currentPosLonLat.alt,
                speedRef.current,
                verticalSpeedRef.current
            );
            setCurrentNoiseLevel(sourceNoise);
            
            // 更新飞行阶段
            if (currentPosLonLat.alt < 100) {
                setFlightPhase('ground');
            } else if (verticalSpeedRef.current > 5) {
                setFlightPhase('takeoff');
            } else if (verticalSpeedRef.current > 2) {
                setFlightPhase('climb');
            } else if (currentPosLonLat.alt > 8000) {
                setFlightPhase('cruise');
            } else if (verticalSpeedRef.current < -2) {
                setFlightPhase('approach');
            } else {
                setFlightPhase('level');
            }
            
            // 更新噪音级别
            updateNoiseLevel(currentPosLonLat);
        };
        
            viewer.clock.onTick.addEventListener(tickCallback);
        
        return () => {
            viewer.clock.onTick.removeEventListener(tickCallback);
            // 只有在组件卸载时才清理，暂停时不清理
        };
    }, [posProp, shouldFly, flightStartTime, viewerRef]);
    
    // 单独处理重置时的清理
    useEffect(() => {
        // 当重置或切换跟踪实体时重新初始化
        if (viewerRef.current?.cesiumElement && posProp) {
            initializeCircles();
        }
    }, [posProp]);
    
    // 初始化噪音显示（基于起始位置）
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || !posProp) return;
        
        // 获取飞机初始位置
        const initialPos = posProp.getValue(flightStartTime);
        if (!initialPos) return;
        
        const cartographic = Cartographic.fromCartesian(initialPos);
        const initialPosLonLat = {
            lon: CMath.toDegrees(cartographic.longitude),
            lat: CMath.toDegrees(cartographic.latitude),
            alt: cartographic.height
        };
        
        // 设置初始状态
        setCurrentPlanePos(initialPosLonLat);
        setFlightPhase('ground');
        
        // 使用地面怠速噪音级别（比起飞低一些）
        const groundIdleNoise = 100; // dB，地面怠速状态
        setCurrentNoiseLevel(groundIdleNoise);
        
        // 设置初始噪音级别
        currentSourceNoiseRef.current = groundIdleNoise;
        
    }, [posProp, flightStartTime, viewerRef]);
    
    // 显示飞行信息的UI
    const infoStyle = {
        position: "absolute",
        left: 10,
        bottom: 10,
        zIndex: 2000,
        background: "rgba(0,0,0,0.8)",
        color: "#fff",
        padding: "10px 15px",
        fontFamily: "monospace",
        fontSize: "12px",
        borderRadius: "4px",
        minWidth: "200px",
        border: "1px solid rgba(255,255,255,0.2)"
    };
    
    const phaseColors = {
        ground: '#888',
        takeoff: '#FF4444',
        climb: '#FF8844',
        cruise: '#44FF44',
        approach: '#FFFF44',
        level: '#4444FF'
    };

    return (
        <>
            {/* 噪音离散采样点 */}
            <NoisePointsPrimitive
                viewerRef={viewerRef}
                posProp={posProp}
                flightStartTime={flightStartTime}
                sampleDist={20}
                noiseThreshold={25}
                getSourceNoise={() => currentSourceNoiseRef.current || 100}
            />

            {/* 飞行信息面板 */}
            {currentPlanePos && (
                <div style={infoStyle}>
                    <div style={{ marginBottom: '8px', fontSize: '14px', fontWeight: 'bold' }}>
                        噪音监测系统 {!shouldFly && <span style={{color: '#ffaa00', fontSize: '12px'}}>(已暂停)</span>}
                    </div>
                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '8px' }}>
                        <div>飞行阶段: <span style={{ color: phaseColors[flightPhase] }}>
                            {flightPhase.toUpperCase()}
                        </span> {!shouldFly && <span style={{color: '#ff6666', fontSize: '10px'}}>[暂停]</span>}</div>
                        <div>源噪音: {currentNoiseLevel.toFixed(1)} dB</div>
                        <div>范围: {Math.max(0, currentNoiseLevel - 80).toFixed(0)}-{currentNoiseLevel.toFixed(0)} dB</div>
                        <div>高度: {currentPlanePos.alt.toFixed(0)} m</div>
                        <div>速度: {speedRef.current.toFixed(0)} km/h</div>
                        <div>垂直速度: {verticalSpeedRef.current > 0 ? '+' : ''}{verticalSpeedRef.current.toFixed(1)} m/s</div>
                    </div>
                    <div style={{ 
                        marginTop: '8px', 
                        paddingTop: '8px',
                        borderTop: '1px solid rgba(255,255,255,0.2)',
                        fontSize: '10px',
                        color: '#aaa'
                    }}>
                        <div>半径: {MAX_RADIUS/1000}km ({CIRCLE_COUNT}层)</div>
                        {!shouldFly && (
                            <div style={{color: '#ffaa00', marginTop: '4px'}}>
                                ⏸ 显示最后噪音状态
                            </div>
                        )}
                    </div>
                </div>
            )}
            
            {/* 噪音级别图例 */}
            <div style={{
                position: "absolute",
                right: 10,
                bottom: 40,
                zIndex: 2000,
                background: "rgba(0,0,0,0.8)",
                color: "#fff",
                padding: "10px",
                fontFamily: "monospace",
                fontSize: "11px",
                borderRadius: "4px",
                border: "1px solid rgba(255,255,255,0.2)"
            }}>
                <div style={{ marginBottom: '5px', fontWeight: 'bold' }}>噪音级别 (dB)</div>
                {NOISE_COLOR_SCALE.slice(1).reverse().map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', margin: '2px 0' }}>
                        <div style={{
                            width: '20px',
                            height: '12px',
                            backgroundColor: item.color.toCssColorString(),
                            marginRight: '5px',
                            border: '1px solid #fff'
                        }}></div>
                        <span>≥ {item.level}</span>
                    </div>
                ))}
            </div>
        </>
    );
}