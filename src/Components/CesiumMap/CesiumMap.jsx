import React, {useEffect, useMemo, useRef, useState} from "react"
import {CameraFlyTo, Clock, Entity, ModelGraphics, PathGraphics, PointGraphics, PolylineGraphics, Viewer} from "resium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {
    Cartesian3,
    Color,
    Ion,
    JulianDate,
    SampledPositionProperty,
    TimeInterval,
    TimeIntervalCollection,
    VelocityOrientationProperty
} from "cesium";
import {useDispatch, useSelector} from "react-redux";
import {buildRouteSamples} from "../../util/RouteCompute";
import {clearTarget} from "../../store/cameraMovingSlice";

Ion.defaultAccessToken = process.env.REACT_APP_CESIUM_TOKEN
export default function CesiumMap() {
    const dispatch = useDispatch();
    const timeStepInSeconds = 30;
    const flightStartTime = useRef(JulianDate.fromIso8601("2025-03-09T23:10:00Z")).current
        const target=useSelector(state=>state.camera.target);
        const flightStart = useSelector(state=>state.flight.flightStart);
        const flightSpeed = useSelector(state=>state.flight.flightSpeed);
    useEffect(() => {
        if(flightStart){
            dispatch(clearTarget());
        }
    }, [flightStart]);
        const flightRoute = useSelector(state => state.flight.routePoints);
    const planeRef = useRef(null)
    const tracked = useSelector(state=>state.camera.trackedPlane);
    const firstStart = useRef(false);

    const { posProp, points, stop: flightStopTime } = useMemo(() => {
        if (!Array.isArray(flightRoute) || flightRoute.length === 0) return {};
        return buildRouteSamples(flightRoute, flightStartTime, 250);
    }, [flightRoute, flightStartTime]);
    // const [routePositions, routeProperty] = useMemo(() => {
    //     if (!Array.isArray(flightRoute)) return [];
    //     const positionProperty = new SampledPositionProperty();
    //     const resultPositions = [];
    //     for(let i = 0; i < flightRoute.length; i ++){
    //         const dataPoint = flightRoute[i];
    //         const time = JulianDate.addSeconds(flightStartTime, i * timeStepInSeconds, new JulianDate());
    //         const position = Cartesian3.fromDegrees(dataPoint.Lon,dataPoint.Lat,dataPoint.Alt??0);
    //         positionProperty.addSample(time,position);
    //         resultPositions.push(position);
    //     }
    //     return [resultPositions,positionProperty];
    // }, [flightRoute]);


    // const planeEntity = new Entity({
    //     point:{
    //         pixelSize:20,
    //     },
    //     path: new Cesium.PathGraphics({width:3}),
    // })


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
          timeline={false}
          animation={false}
          //creditContainer={document.createElement("div")}
          baseLayerPicker={false}
          homeButton={false}
          sceneModePicker={false}
          geocoder={false}
          navigationHelpButton={false}
          fullscreenButton={false}
          style={{width: "100%",height:"100%"}}
          trackedEntity={tracked?planeRef.current?.cesiumElement:undefined}
      >

          {/*<Entity position={tokyoPos} name="Tokyo" description="Hello Tokyo">*/}
          {/*    <PointGraphics pixelSize={10}/>*/}
          {/*</Entity>*/}
          {points?.map((pos, i) => (
              <Entity key={i} position={pos}>
                  <PointGraphics pixelSize={3} color={Color.RED} />
              </Entity>
          ))}

          {/*{points && (*/}
          {/*    <Entity>*/}
          {/*        <PolylineGraphics*/}
          {/*            positions={points}*/}
          {/*            width={3}*/}
          {/*            material={Color.CYAN}*/}
          {/*            followSurface={false}     // 不贴地，航路常用*/}
          {/*        />*/}
          {/*    </Entity>*/}
          {/*)}*/}

          {posProp  &&(
              <Entity
                  id="plane"
                  ref={planeRef}
                  position={posProp}
                  availability={new TimeIntervalCollection([new TimeInterval({start:flightStartTime,stop:flightStopTime})])}
                  orientation={new VelocityOrientationProperty(posProp)}
              >
                  <PathGraphics width={3}>

                  </PathGraphics>
                  {/*<PointGraphics pixelSize={100} color={Color.RED} />*/}
                  <ModelGraphics
                  uri={`${process.env.PUBLIC_URL || ""}/data/model/Cesium_Air.glb`}
                  clampAnimations={true}
                  scale={100}
                  >

                  </ModelGraphics>
              </Entity>
          )}

          <Clock
              startTime={flightStartTime}
              currentTime={flightStartTime}
              shouldAnimate={flightStart}
              stopTime={flightStopTime}
              multiplier={flightSpeed}
          />
          {
              destination && (
                  <CameraFlyTo
                  destination={destination}
                  duration={1}
              />
              )
          }




      </Viewer>
    </div>
  )
}
