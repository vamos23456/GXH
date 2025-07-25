import React, {useEffect, useMemo, useRef, useState} from "react"
import {
    CameraFlyTo,
    Cesium3DTileset,
    Clock,
    Viewer
} from "resium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {
    Cartesian3,
  createWorldTerrainAsync,
    Ion,
    JulianDate,
    IonResource
} from "cesium";
import {useDispatch, useSelector} from "react-redux";

import {clearTarget} from "@/store/cameraMovingSlice";
import NoiseVisualization from "@/Components/CesiumMap/NoiseVisualization";
import Route from "@/Components/CesiumMap/Route";



Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_TOKEN
export default function CesiumMap() {
    const dispatch = useDispatch();

    //设置整体时钟
    const [flightStartTime,setFlightStartTime] = useState(JulianDate.now())

    //按钮控制是否可以飞行
    const shouldFly = useSelector(state=>state.flight.flightStart);
    useEffect(() => {
        if(shouldFly && firstFly){
            setFirstFly(false);
            console.log("should move camera is set to "+shouldMoveCamera);
            setShouldMoveCamera(true);
            dispatch(clearTarget());
        }
    }, [useSelector(state=>state.flight.flightStart)]);

    //设置相机追踪的经纬度
    const target=useSelector(state=>state.camera.target);

    useEffect(() => {
        if (target) {
            setShouldMoveCamera(true);
        }
    }, [target]);
    const destination = useMemo(
        () =>
            target
                ? Cartesian3.fromDegrees(target.lon, target.lat, target.height)
                : null,
        [target?.lon, target?.lat, target?.height]);

    //按钮控制是否展示航迹
    //飞行速度设置

    const routeShown = useSelector(state=>state.flight.showRoute);
    const flightSpeed = useSelector(state=>state.flight.flightSpeed);

    //重置飞行
    const reset = useSelector(state=>state.flight.reset);
    useEffect(() => {
        setFlightStartTime(JulianDate.now());
        setFirstFly(true);
    }, [reset]);

    //相机是否可以移动
    const [shouldMoveCamera, setShouldMoveCamera] = useState(false);

    const [firstFly,setFirstFly] = useState(true);

    //飞机模型
    const [model,setModel] = useState(null);
    //加载飞机模型
    //IonResource.fromAssetId(3568386).then(result => setModel(result)).catch(e=>{console.log(e)});

    //飞行航路,为数组,每个为对象,字段为name和route
    const flightRoute = useSelector(state => state.flight.routes);

    //飞机的reference
    const planeRef = useRef(null);

    //是否追踪飞机
    const tracked = useSelector(state=>state.camera.trackedPlane);

    // //生成飞机航线供cesium调用
    // const { posProp ,resPt:points, stop: flightStopTime } = useMemo(() => {
    //     if (!Array.isArray(flightRoute) || flightRoute.length === 0) return {};
    //     setShouldMoveCamera(true);
    //     return buildRouteSamples(flightRoute, flightStartTime, 250);
    // }, [flightRoute, flightStartTime]);
    //
    // //生成姿态数据
    // const orientProp = useMemo(() => {
    //     if (!posProp) return undefined;
    //     return makeVelocityWithBank(posProp);   // ← 用上面这个
    // }, [posProp]);

    //生成地形
    const terrainProvider = useMemo(() => createWorldTerrainAsync(), []);


  return (
    <div style={{height: "100%"}}>
      <Viewer
          timeline={true}
          animation={false}
          //creditContainer={document.createElement("div")}
          baseLayerPicker={false}
          homeButton={false}
          sceneModePicker={true}
          //geocoder={false}
          navigationHelpButton={false}
          fullscreenButton={false}
          style={{width: "100%",height:"100%"}}
          trackedEntity={tracked?planeRef.current?.cesiumElement:undefined}
          terrainProvider={terrainProvider}
      >
          <Cesium3DTileset
              url={IonResource.fromAssetId(96188)}
              maximumScreenSpaceError={16}
              maximumMemoryUsage={512}
          />
          <Route/>

          {/*{posProp &&(*/}
          {/*    <Entity*/}
          {/*        id="plane"*/}
          {/*        ref={planeRef}*/}
          {/*        position={posProp}*/}
          {/*          orientation={orientProp}*/}
          {/*    >*/}
          {/*        <PathGraphics*/}
          {/*            width={3}*/}
          {/*            material={Color.ORANGE}*/}
          {/*            leadTime={0}*/}
          {/*            trailTime={Number.POSITIVE_INFINITY}*/}
          {/*        />*/}

          {/*        /!*<PointGraphics pixelSize={100} color={Color.RED} />*!/*/}
          {/*        <ModelGraphics*/}
          {/*        uri={`${process.env.PUBLIC_URL || ""}/data/model/Cesium_Air.glb`}*/}
          {/*            // uri={model}*/}
          {/*        clampAnimations={true}*/}
          {/*        scale={0.05}*/}
          {/*        >*/}
          {/*        </ModelGraphics>*/}
          {/*    </Entity>*/}
          {/*)}*/}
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
              //stopTime={flightStopTime}
              multiplier={flightSpeed}
          />
          {
              destination &&shouldMoveCamera&& (
                  <CameraFlyTo
                  destination={destination}
                  duration={1}
                  onComplete={()=>{setShouldMoveCamera(false)}}
              />
              )
          }




      </Viewer>
    </div>
  )
}
