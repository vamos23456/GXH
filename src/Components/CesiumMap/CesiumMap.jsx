import React, {useEffect, useMemo, useRef, useState} from "react"
import {CameraFlyTo, Clock, Entity, ModelGraphics, PathGraphics, PointGraphics, PolylineGraphics, Viewer} from "resium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {
    Cartesian3,
    Color,
    Ion,
    JulianDate,
    TimeInterval,
    TimeIntervalCollection
} from "cesium";
import {useDispatch, useSelector} from "react-redux";
import {buildRouteSamples, makeVelocityWithBank} from "@/util/RouteCompute";
import {clearTarget} from "@/store/cameraMovingSlice";
import NoiseVisualization from "./NoiseVisualization";

Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_TOKEN

export default function CesiumMap() {
    const dispatch = useDispatch();
    const viewerRef = useRef(null);
    const planeRef = useRef(null);

    const [flightStartTime, setFlightStartTime] = useState(JulianDate.now());
    const [firstFly, setFirstFly] = useState(true);
    const [shouldMoveCamera, setShouldMoveCamera] = useState(false);

    const target = useSelector(state => state.camera.target);
    const shouldFly = useSelector(state => state.flight.flightStart);
    const flightSpeed = useSelector(state => state.flight.flightSpeed);
    const routeShown = useSelector(state => state.flight.showRoute);
    const reset = useSelector(state => state.flight.reset);
    const tracked = useSelector(state => state.camera.trackedPlane);
    const flightRoute = useSelector(state => state.flight.routePoints);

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

    const { posProp, resPt: points, stop: flightStopTime } = useMemo(() => {
        if (!Array.isArray(flightRoute) || flightRoute.length === 0) return {};
        setShouldMoveCamera(true);
        return buildRouteSamples(flightRoute, flightStartTime, 250);
    }, [flightRoute, flightStartTime]);

    const orientProp = useMemo(() => {
        if (!posProp) return undefined;
        return makeVelocityWithBank(posProp);
    }, [posProp]);

    const destination = useMemo(
        () =>
            target
                ? Cartesian3.fromDegrees(target.lon, target.lat, target.height)
                : null,
        [target?.lon, target?.lat, target?.height]
    );

    return (
        <div style={{height: "100%"}}>
            <Viewer
                ref={viewerRef}
                timeline={true}
                animation={false}
                baseLayerPicker={false}
                homeButton={false}
                sceneModePicker={true}
                geocoder={false}
                navigationHelpButton={false}
                fullscreenButton={false}
                style={{width: "100%", height: "100%"}}
                trackedEntity={tracked ? planeRef.current?.cesiumElement : undefined}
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

                {/* 噪音可视化组件 */}
                <NoiseVisualization
                    posProp={posProp}
                    flightRoute={flightRoute}
                    shouldFly={shouldFly}
                    flightStartTime={flightStartTime}
                    viewerRef={viewerRef}
                />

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