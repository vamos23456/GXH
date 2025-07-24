import React, {useEffect, useMemo, useRef, useState} from "react"
import {CameraFlyTo, Clock, Entity, ModelGraphics, PathGraphics, PointGraphics, PolylineGraphics, Viewer, EllipseGraphics, LabelGraphics} from "resium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {
    Cartesian3,
    Cartographic,
    CallbackProperty,
    Color,
    Ion,
    JulianDate,
    TimeInterval,
    TimeIntervalCollection,
    VelocityOrientationProperty,
    Math as CMath,
    Cartesian2,
    LabelStyle,
    VerticalOrigin
} from "cesium";
import {useDispatch, useSelector} from "react-redux";
import {buildRouteSamples, makeVelocityWithBank} from "@/util/RouteCompute";
import {clearTarget} from "@/store/cameraMovingSlice";
import {showRoute} from "@/store/flightSlice";
import {
    calculateNoiseAtTarget,
    calculateRealisticPlaneNoise,
    generateNoiseContours,
    testNoiseCalculation,
 calculateHorizontalDistance
} from "@/util/NoiseCalculation";

Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_TOKEN
export default function CesiumMap() {
    const dispatch = useDispatch();

    const [flightStartTime,setFlightStartTime] = useState(JulianDate.now())
        const target=useSelector(state=>state.camera.target);
        const shouldFly = useSelector(state=>state.flight.flightStart);
        const flightSpeed = useSelector(state=>state.flight.flightSpeed);
        const routeShown = useSelector(state=>state.flight.showRoute);
        const reset = useSelector(state=>state.flight.reset);
        const [firstFly,setFirstFly] = useState(true);
        const [shouldMoveCamera, setShouldMoveCamera] = useState(false);
        useEffect(() => {
        if(shouldFly && firstFly){
            setFirstFly(false);
            console.log("should move camera is set to "+shouldMoveCamera);
            setShouldMoveCamera(true);
            dispatch(clearTarget());
        }
    }, [shouldFly]);
    useEffect(() => {
        if (target) {
            setShouldMoveCamera(true);
        }
    }, [target]);
    useEffect(() => {
        setFlightStartTime(JulianDate.now());
        setFirstFly(true);
    }, [reset]);
        const flightRoute = useSelector(state => state.flight.routePoints);

    const planeRef = useRef(null)
    const tracked = useSelector(state=>state.camera.trackedPlane);

    const { posProp ,resPt:points, stop: flightStopTime } = useMemo(() => {
        if (!Array.isArray(flightRoute) || flightRoute.length === 0) return {};
        setShouldMoveCamera(true);
        return buildRouteSamples(flightRoute, flightStartTime, 250);
    }, [flightRoute, flightStartTime]);

    const orientProp = useMemo(() => {
        if (!posProp) return undefined;
        return makeVelocityWithBank(posProp);   // ← 用上面这个
    }, [posProp]);

    const destination = useMemo(
        () =>
            target
                ? Cartesian3.fromDegrees(target.lon, target.lat, target.height)
                : null,
        [target?.lon, target?.lat, target?.height]
    );

    // 在组件内添加状态
    const [takeoffPosition, setTakeoffPosition] = useState(null);
    const [noiseContours, setNoiseContours] = useState([]);
    const [currentPlanePos, setCurrentPlanePos] = useState(null);
    const lastNoiseCalcPosRef = useRef(null);

    // 添加噪音可视化状态
    const [currentNoiseLevel, setCurrentNoiseLevel] = useState(0);
    const [noiseCircles, setNoiseCircles] = useState([]);

    // 设置起飞点（在路线加载时）
    useEffect(() => {
        if (flightRoute && flightRoute.length > 0) {
            const takeoff = {
                lon: flightRoute[0].Lon,
                lat: flightRoute[0].Lat,
                alt: flightRoute[0].Alt || 0
            };
            setTakeoffPosition(takeoff);
            console.log('起飞点设置:', takeoff);
            // 测试噪音计算
            testNoiseCalculation();
        }
    }, [flightRoute]);

    // 监听飞机位置变化并计算噪音
    useEffect(() => {
        if (!posProp || !takeoffPosition || !shouldFly) return;

        const interval = setInterval(() => {
            const currentTime = shouldFly? JulianDate.now():flightStartTime;
            const currentPos = posProp.getValue(currentTime);

            if (currentPos) {
                const cartographic = Cartographic.fromCartesian(currentPos);//转换地理坐标
                const currentPosLonLat = {
                    lon: CMath.toDegrees(cartographic.longitude),
                    lat: CMath.toDegrees(cartographic.latitude),
                    alt: cartographic.height
                };

                setCurrentPlanePos(currentPosLonLat);

                // 计算飞机当前位置相对于起飞点的噪音
                const currentNoise = calculateRealisticPlaneNoise(93.9, takeoffPosition, currentPosLonLat);
                console.log('当前位置:', currentPosLonLat, '噪音:', currentNoise.toFixed(2));
                setCurrentNoiseLevel(currentNoise);

                // 生成动态噪音圆环 - 只在飞机当前位置显示
                const circles = generateDynamicNoiseCircles(currentPosLonLat, takeoffPosition, currentNoise);
                setNoiseCircles(circles);

                // 每20米计算一次等值线 - 只在飞机当前位置显示
                if (!lastNoiseCalcPosRef.current ||
                    calculateHorizontalDistance(lastNoiseCalcPosRef.current, currentPosLonLat) >= 20) {

                    lastNoiseCalcPosRef.current = currentPosLonLat;
                    const contours = generateNoiseContours(currentPosLonLat, takeoffPosition, 93.9);
                    setNoiseContours(contours);
                }
            }
        }, 100);

        return () => clearInterval(interval);
    }, [posProp, takeoffPosition, shouldFly]);

    // 生成动态噪音圆环的函数
    const generateDynamicNoiseCircles = (planePos, takeoffPos, currentNoise) => {
        const circles = [];

        // 减少圆环数量但增加半径范围，实现更流畅的渐变
        const steps = 50; // 减少步数提高性能
        const maxRadius = 3000; // 增大范围到5公里

        for (let i = 0; i < steps; i++) {
            const radius = (maxRadius / steps) * (i + 1);

            // 计算该半径处的噪音强度
            const testPos = {
                lon: planePos.lon + (radius / 111000),
                lat: planePos.lat,
                alt: planePos.alt
            };

            const noiseAtRadius = calculateRealisticPlaneNoise(currentNoise, planePos, testPos);

            if (noiseAtRadius <= 0.1) continue; // 跳过极低噪音

            // 改进的颜色映射 - 基于噪音绝对值而非相对值
            const getColorFromNoise = (noise) => {
                if (noise >= 80) {
                    // 极高噪音：深红色
                    return { color: Color.fromCssColorString('#8B0000'), alpha: 0.8 };
                } else if (noise >= 70) {
                    // 高噪音：红色
                    return { color: Color.fromCssColorString('#FF0000'), alpha: 0.7 };
                } else if (noise >= 60) {
                    // 中高噪音：橙红色
                    return { color: Color.fromCssColorString('#FF2F00FF'), alpha: 0.6 };
                } else if (noise >= 50) {
                    // 中等噪音：橙色
                    return { color: Color.fromCssColorString('#FF5900FF'), alpha: 0.5 };
                } else if (noise >= 40) {
                    // 中低噪音：黄色
                    return { color: Color.fromCssColorString('#FF8800FF'), alpha: 0.4 };
                } else if (noise >= 30) {
                    // 低噪音：黄绿色
                    return { color: Color.fromCssColorString('#FFB62FFF'), alpha: 0.3 };
                } else if (noise >= 20) {
                    // 很低噪音：绿色
                    return { color: Color.fromCssColorString('#FFEA00FF'), alpha: 0.25 };
                } else if (noise >= 10) {
                    // 极低噪音：青绿色
                    return { color: Color.fromCssColorString('#D0FF00FF'), alpha: 0.2 };
                } else if (noise >= 5) {
                    // 很低噪音：青色
                    return { color: Color.fromCssColorString('#84FF00FF'), alpha: 0.18 };
                } else if (noise >= 2) {
                    // 微弱噪音：浅青色
                    return { color: Color.fromCssColorString('#AFEB87FF'), alpha: 0.15 };
                } else if (noise >= 1) {
                    // 极微弱噪音：淡蓝色
                    return { color: Color.fromCssColorString('#ADE6CCFF'), alpha: 0.12 };
                } else if (noise >= 0.5) {
                    // 几乎无噪音：浅蓝色
                    return { color: Color.fromCssColorString('#B0DEDEFF'), alpha: 0.1 };
                } else if (noise >= 0.1) {
                    // 极淡噪音：淡紫蓝色
                    return { color: Color.fromCssColorString('#C6FFFFFF'), alpha: 0.08 };
                } else if (noise >= 0.1) {
                    // 最低噪音：淡紫色
                    return { color: Color.fromCssColorString('#E6FAF0FF'), alpha: 0.05 };
                } else {
                    // 无噪音：几乎透明
                    return { color: Color.fromCssColorString('#F8F8FF'), alpha: 0.02 };
                }
            };

            const { color, alpha } = getColorFromNoise(noiseAtRadius);

            circles.push({
                radius: radius,
                color: color,
                alpha: alpha,
                noiseLevel: noiseAtRadius
            });
        }
        return circles;
    }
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
    return (
        <div style={{height: "100%"}}>
            <Viewer
                timeline={true}
                animation={false}
                baseLayerPicker={false}
                homeButton={false}
                sceneModePicker={true}
                geocoder={false}
                navigationHelpButton={false}
                fullscreenButton={false}
                style={{width: "100%",height:"100%"}}
                trackedEntity={tracked?planeRef.current?.cesiumElement:undefined}
            >
                {/* 航路点显示 */}
                {routeShown && points?.map((pos, i) => (
                    <Entity key={i} position={pos}>
                        <PointGraphics pixelSize={3} color={Color.RED} />
                    </Entity>
                ))}

                {/* 航路线显示 */}
                {points && routeShown && (
                    <Entity>
                        <PolylineGraphics
                            positions={points}
                            width={3}
                            material={Color.CYAN}
                            followSurface={false}
                        />
                    </Entity>
                )}

                {/* 飞机模型 */}
                {posProp && (
                    <Entity
                        id="plane"
                        ref={planeRef}
                        position={posProp}
                        availability={new TimeIntervalCollection([new TimeInterval({
                            start: flightStartTime,
                            stop: flightStopTime
                        })])}
                        orientation={orientProp}
                    >
                        <PathGraphics
                            width={3}
                            material={Color.ORANGE}
                            leadTime={0}
                            trailTime={Number.POSITIVE_INFINITY}
                        />

                        <ModelGraphics
                            uri={`${process.env.PUBLIC_URL || ""}/data/model/Cesium_Air.glb`}
                            clampAnimations={true}
                            scale={1}
                        />
                    </Entity>
                )}

                {/* 动态噪音圆环 - 移除中心圆，只显示渐变圆环 */}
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




                <Clock
                    startTime={flightStartTime}
                    currentTime={flightStartTime}
                    shouldAnimate={shouldFly}
                    stopTime={flightStopTime}
                    multiplier={flightSpeed}
                />
                
                {destination && shouldMoveCamera && (
                    <CameraFlyTo
                        destination={destination}
                        duration={1}
                        onComplete={() => {setShouldMoveCamera(false)}}
                    />
                )}
            </Viewer>
        </div>
    )
}
