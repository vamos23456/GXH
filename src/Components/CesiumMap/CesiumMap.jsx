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
    IonResource,
    HeadingPitchRoll,
    Matrix3,
    Matrix4,
    Math as CMath
} from "cesium";
import {useDispatch, useSelector} from "react-redux";

import {clearTarget, setTrackedFlight} from "@/store/cameraMovingSlice";
import {setFlightStartTime, setShouldMoveCamera, setFirstFly, setViewerReady} from "@/store/cesiumSlice";

import Route from "@/Components/CesiumMap/Route";
import RouteEditor from "@/Components/CesiumMap/RouteEditor";
import Flights from "@/Components/CesiumMap/Flights";
import InstrumentPanel from "@/Components/CesiumMap/InstrumentPanel";

// 将contextOptions移到组件外，避免重新创建
const VIEWER_CONTEXT_OPTIONS = {
    requestWebgl2: true,
    allowTextureFilterAnisotropic: true
};

Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_TOKEN
export default function CesiumMap() {
    const dispatch = useDispatch();

    // Redux状态
    const shouldFly = useSelector(state=>state.flight.flightStart);
    const target = useSelector(state=>state.camera.target);
    const flightSpeed = useSelector(state=>state.flight.flightSpeed);
    const reset = useSelector(state=>state.flight.reset);
    const flightRoute = useSelector(state => state.flight.routes);
    const trackedFlightName = useSelector(state=>state.camera.trackedFlightName);
    const viewLocked = useSelector(state=>state.camera.viewLocked);
    
    // Cesium相关状态从Redux获取
    const flightStartTime = useSelector(state=>state.cesium.flightStartTime);
    const shouldMoveCamera = useSelector(state=>state.cesium.shouldMoveCamera);
    const firstFly = useSelector(state=>state.cesium.firstFly);
    
    // 性能配置
    const performanceConfig = useSelector(state=>state.performance);

    // 初始化飞行时间
    useEffect(() => {
        if (!flightStartTime) {
            dispatch(setFlightStartTime(JulianDate.now().toString()));
        }
    }, [dispatch, flightStartTime]);

    // 航线编辑器状态
    const [isRouteEditing, setIsRouteEditing] = useState(false);
    const [editingWaypoints, setEditingWaypoints] = useState([]);
    const activeMode = useSelector(state => state.flight.activeMode);

    //按钮控制是否可以飞行
    useEffect(() => {
        if(shouldFly && firstFly){
            dispatch(setFirstFly(false));
            dispatch(setShouldMoveCamera(true));
            dispatch(clearTarget());
        }
    }, [shouldFly, firstFly, dispatch]);

    //设置相机追踪的经纬度
    useEffect(() => {
        if (target) {
            dispatch(setShouldMoveCamera(true));
        }
    }, [target, dispatch]);
    
    const destination = useMemo(
        () =>
            target
                ? Cartesian3.fromDegrees(target.lon, target.lat, target.height)
                : null,
        [target?.lon, target?.lat, target?.height]);

    //重置飞行
    useEffect(() => {
        dispatch(setFlightStartTime(JulianDate.now().toString()));
        dispatch(setFirstFly(true));
    }, [reset, dispatch]);

    // 存储各航班实体引用
    const entityMapRef = useRef(new Map());
    const planeRef = useRef(null);

    const trackedEntity = trackedFlightName ? entityMapRef.current.get(trackedFlightName) : undefined;

    //生成地形
    const terrainProvider = useMemo(() => createWorldTerrainAsync(), []);

    const viewerRef = useRef(null);

    // 当viewer准备好时，通知Redux并应用性能设置
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (viewer) {
            dispatch(setViewerReady(true));
            
            // 应用性能设置
            viewer.shadows = performanceConfig.enableShadows;
            viewer.scene.fog.enabled = performanceConfig.enableFog;
            viewer.scene.globe.enableLighting = performanceConfig.enableLighting;
            
            // 设置抗锯齿
            viewer.scene.fxaa = true;
            viewer.scene.postProcessStages.fxaa.enabled = true;
            
            // 优化渲染
            viewer.scene.requestRenderMode = true;
            viewer.scene.maximumRenderTimeChange = Infinity;
            
            // 降低分辨率以提升性能（可选）
            if (performanceConfig.reducedMotion) {
                viewer.resolutionScale = 0.8;
            } else {
                viewer.resolutionScale = 1.0;
            }
        }
        return () => {
            dispatch(setViewerReady(false));
        };
    }, [viewerRef.current?.cesiumElement, performanceConfig, dispatch]);

    // 根据是否跟踪实体动态调整滚轮缩放灵敏度
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer) return;

        const controller = viewer.scene.screenSpaceCameraController;

        if (trackedEntity) {
            controller.zoomFactor = 0.1;          // 极低缩放速度，让滚轮更温和
            controller.inertiaZoom = 0.1;         // 几乎没有惯性，快速停下
            // 可根据需要限制最小/最大距离
            controller.minimumZoomDistance = 5;
        } else {
            // 恢复默认值
            controller.zoomFactor = 3.0;
            controller.inertiaZoom = 0.9;
            controller.minimumZoomDistance = 1.0;
        }

    }, [trackedEntity]);

    // 强制 Cesium Viewer 跟踪选中的飞机实体
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer) return;

        viewer.trackedEntity = trackedEntity || undefined;

        // 切换跟踪时，若已锁定视角，则重新应用 viewFrom
        if (trackedEntity && viewLocked) {
            trackedEntity.viewFrom = new Cartesian3(-150.0, 0.0, 30.0);
        }

    }, [trackedEntity, viewLocked]);

    // 视角锁定功能：利用 Cesium 内置 trackedEntity.viewFrom 实现“尾随”
    useEffect(() => {
        if (!trackedEntity) return;

        if (viewLocked) {
            // 设置相机相对于飞机本体坐标系的偏移：后方 150m，稍高 30m
            trackedEntity.viewFrom = new Cartesian3(-150.0, 0.0, 30.0);
        } else {
            // 取消锁定，恢复默认
            trackedEntity.viewFrom = undefined;
        }

    }, [trackedEntity, viewLocked]);

    // 将字符串转回JulianDate对象
    const flightStartTimeJulian = useMemo(() => {
        return flightStartTime ? JulianDate.fromIso8601(flightStartTime) : JulianDate.now();
    }, [flightStartTime]);

  return (
    <div style={{height: "100%"}}>
      <Viewer
          ref={viewerRef}
          timeline={true}
          animation={false}
          //creditContainer={document.createElement("div")}
          baseLayerPicker={false}
          homeButton={false}
          sceneModePicker={true}
          infoBox={false}
          //geocoder={false}
          navigationHelpButton={false}
          fullscreenButton={false}
          style={{width: "100%",height:"100%"}}
          trackedEntity={trackedEntity}
          terrainProvider={terrainProvider}
          // 性能优化选项
          orderIndependentTranslucency={false}
          contextOptions={VIEWER_CONTEXT_OPTIONS}
      >
          <Cesium3DTileset
              url={IonResource.fromAssetId(96188)}
              maximumScreenSpaceError={performanceConfig.maximumScreenSpaceError}
              maximumMemoryUsage={performanceConfig.maximumMemoryUsage}
              dynamicScreenSpaceError={true}
              dynamicScreenSpaceErrorDensity={0.00278}
              dynamicScreenSpaceErrorFactor={4.0}
              skipLevelOfDetail={true}
              baseScreenSpaceError={1024}
              skipScreenSpaceErrorFactor={16}
              skipLevels={1}
              immediatelyLoadDesiredLevelOfDetail={false}
              loadSiblings={false}
              cullWithChildrenBounds={true}
          />
          <Route/>
          <Flights 
              flightStartTime={flightStartTimeJulian} 
              planeRef={planeRef} 
              viewerRef={viewerRef} 
              registerEntity={(name, entity)=>{
                  if(entity){
                     entityMapRef.current.set(name, entity);
                  }else{
                     entityMapRef.current.delete(name);
                  }
              }} 
          />

          {/* 噪音可视化组件 */}
          {/*<NoiseVisualization*/}
          {/*    posProp={posProp}*/}
          {/*    flightRoute={flightRoute}*/}
          {/*    shouldFly={shouldFly}*/}
          {/*    flightStartTime={flightStartTime}*/}
          {/*    viewerRef={viewerRef}*/}
          {/*/>*/}
          {/* 航线编辑器 */}
          <RouteEditor
              viewerRef={viewerRef}
              isEditing={activeMode === 'custom' && isRouteEditing}
              onEditingChange={setIsRouteEditing}
              onWaypointsChange={setEditingWaypoints}
              initialWaypoints={editingWaypoints}
          />

          <Clock
              startTime={flightStartTimeJulian}
              currentTime={flightStartTimeJulian}
              shouldAnimate={shouldFly}
              //stopTime={flightStopTime}
              multiplier={flightSpeed}
          />
          {
              destination && shouldMoveCamera && (
                  <CameraFlyTo
                  destination={destination}
                  duration={1}
                  onComplete={()=>{dispatch(setShouldMoveCamera(false))}}
              />
              )
          }




      </Viewer>
      {/* 仪表盘 */}
      {trackedEntity && <InstrumentPanel viewerRef={viewerRef} trackedEntity={trackedEntity} />}
    </div>
  )
}
