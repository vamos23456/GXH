import React, { useState, useEffect, useRef } from "react";
import { Entity, EllipseGraphics, LabelGraphics, PolylineGraphics } from "resium";
import { 
    Cartesian3, 
    Cartographic, 
    Color, 
    Math as CMath, 
    Cartesian2, 
    LabelStyle, 
    VerticalOrigin 
} from "cesium";
import {
    calculateRealisticPlaneNoise,
    generateNoiseContours,
    calculateHorizontalDistance
} from "@/util/NoiseCalculation";

export default function NoiseVisualization({ 
    posProp, 
    flightRoute, 
    shouldFly, 
    flightStartTime, 
    viewerRef 
}) {
    const [takeoffPosition, setTakeoffPosition] = useState(null);
    const [noiseContours, setNoiseContours] = useState([]);
    const [currentPlanePos, setCurrentPlanePos] = useState(null);
    const [currentNoiseLevel, setCurrentNoiseLevel] = useState(0);
    const [noiseCircles, setNoiseCircles] = useState([]);
    const lastNoiseCalcPosRef = useRef(null);

    // 设置起飞点
    useEffect(() => {
        if (flightRoute && flightRoute.length > 0) {
            const takeoff = {
                lon: flightRoute[0].Lon,
                lat: flightRoute[0].Lat,
                alt: flightRoute[0].Alt || 0
            };
            setTakeoffPosition(takeoff);
            console.log('起飞点设置:', takeoff);
        }
    }, [flightRoute]);

    // 监听飞机位置变化并计算噪音
    useEffect(() => {
        if (!posProp || !takeoffPosition) return;
        
        let intervalId = null;
        
        if (shouldFly) {
            intervalId = setInterval(() => {
                const viewer = viewerRef.current?.cesiumElement;
                const currentTime = viewer?.clock?.currentTime || flightStartTime;
                const currentPos = posProp.getValue(currentTime);
                
                if (currentPos) {
                    const cartographic = Cartographic.fromCartesian(currentPos);
                    const currentPosLonLat = {
                        lon: CMath.toDegrees(cartographic.longitude),
                        lat: CMath.toDegrees(cartographic.latitude),
                        alt: cartographic.height
                    };

                    setCurrentPlanePos(currentPosLonLat);

                    // 计算飞机当前位置相对于起飞点的噪音
                    const currentNoise = calculateRealisticPlaneNoise(93.9, takeoffPosition, currentPosLonLat);
                    console.log('当前位置:', currentPosLonLat, '噪音:', currentNoise.toFixed(2), shouldFly);
                    setCurrentNoiseLevel(currentNoise);

                    // 生成动态噪音圆环
                    const circles = generateDynamicNoiseCircles(currentPosLonLat, takeoffPosition, currentNoise);
                    setNoiseCircles(circles);

                    // 每20米计算一次等值线
                    if (!lastNoiseCalcPosRef.current ||
                        calculateHorizontalDistance(lastNoiseCalcPosRef.current, currentPosLonLat) >= 20) {

                        lastNoiseCalcPosRef.current = currentPosLonLat;
                        const contours = generateNoiseContours(currentPosLonLat, takeoffPosition, 93.9);
                        setNoiseContours(contours);
                    }
                }
            }, 100);
        }
        
        return () => {
            if (intervalId) clearInterval(intervalId);
        };
    }, [posProp, takeoffPosition, shouldFly, flightStartTime, viewerRef]);

    // 生成动态噪音圆环的函数
    const generateDynamicNoiseCircles = (planePos, takeoffPos, currentNoise) => {
        const circles = [];
        const steps = 50;
        const maxRadius = 3000;

        for (let i = 0; i < steps; i++) {
            const radius = (maxRadius / steps) * (i + 1);

            const testPos = {
                lon: planePos.lon + (radius / 111000),
                lat: planePos.lat,
                alt: planePos.alt
            };

            const noiseAtRadius = calculateRealisticPlaneNoise(currentNoise, planePos, testPos);

            if (noiseAtRadius <= 0.1) continue;

            const { color, alpha } = getColorFromNoise(noiseAtRadius);

            circles.push({
                radius: radius,
                color: color,
                alpha: alpha,
                noiseLevel: noiseAtRadius
            });
        }
        return circles;
    };

    // 颜色映射函数
    const getColorFromNoise = (noise) => {
        if (noise >= 80) {
            return { color: Color.fromCssColorString('#8B0000'), alpha: 0.8 };
        } else if (noise >= 70) {
            return { color: Color.fromCssColorString('#FF0000'), alpha: 0.7 };
        } else if (noise >= 60) {
            return { color: Color.fromCssColorString('#FF2F00FF'), alpha: 0.6 };
        } else if (noise >= 50) {
            return { color: Color.fromCssColorString('#FF5900FF'), alpha: 0.5 };
        } else if (noise >= 40) {
            return { color: Color.fromCssColorString('#FF8800FF'), alpha: 0.4 };
        } else if (noise >= 30) {
            return { color: Color.fromCssColorString('#FFB62FFF'), alpha: 0.3 };
        } else if (noise >= 20) {
            return { color: Color.fromCssColorString('#FFEA00FF'), alpha: 0.25 };
        } else if (noise >= 10) {
            return { color: Color.fromCssColorString('#D0FF00FF'), alpha: 0.2 };
        } else if (noise >= 5) {
            return { color: Color.fromCssColorString('#84FF00FF'), alpha: 0.18 };
        } else if (noise >= 2) {
            return { color: Color.fromCssColorString('#AFEB87FF'), alpha: 0.15 };
        } else if (noise >= 1) {
            return { color: Color.fromCssColorString('#ADE6CCFF'), alpha: 0.12 };
        } else if (noise >= 0.5) {
            return { color: Color.fromCssColorString('#B0DEDEFF'), alpha: 0.1 };
        } else if (noise >= 0.1) {
            return { color: Color.fromCssColorString('#C6FFFFFF'), alpha: 0.08 };
        } else {
            return { color: Color.fromCssColorString('#F8F8FF'), alpha: 0.02 };
        }
    };

    return (
        <>
            {/* 噪音等值线 */}
            {noiseContours.map((contour, index) => (
                <Entity key={`contour-${contour.noiseLevel}-${index}`}>
                    <PolylineGraphics
                        positions={contour.points.map(p => Cartesian3.fromDegrees(p.lon, p.lat, 100))}
                        width={5}
                        material={Color.RED}
                        followSurface={false}
                    />
                </Entity>
            ))}

            {/* 动态噪音圆环 */}
            {posProp && noiseCircles.map((circle, index) => (
                <Entity key={`noise-circle-${index}`} position={posProp}>
                    <EllipseGraphics
                        semiMajorAxis={circle.radius}
                        semiMinorAxis={circle.radius}
                        material={circle.color.withAlpha(circle.alpha)}
                        outline={false}
                        height={0}
                        extrudedHeight={0}
                    />
                </Entity>
            ))}

            {/* 噪音级别文字显示 */}
            {currentPlanePos && currentNoiseLevel > 0 && (
                <Entity position={Cartesian3.fromDegrees(
                    currentPlanePos.lon, 
                    currentPlanePos.lat, 
                    currentPlanePos.alt + 200
                )}>
                    <LabelGraphics
                        text={`噪音: ${currentNoiseLevel.toFixed(1)}dB`}
                        font="16pt sans-serif"
                        fillColor={Color.YELLOW}
                        outlineColor={Color.BLACK}
                        outlineWidth={2}
                        style={LabelStyle.FILL_AND_OUTLINE}
                        verticalOrigin={VerticalOrigin.BOTTOM}
                        pixelOffset={new Cartesian2(0, -50)}
                    />
                </Entity>
            )}
        </>
    );
}