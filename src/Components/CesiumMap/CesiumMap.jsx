import React, {useEffect, useMemo, useRef, useState, useCallback} from "react"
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

    // Redux状态 - 使用选择器优化
    const flightState = useSelector(state => ({
        shouldFly: state.flight.flightStart,
        flightSpeed: state.flight.flightSpeed,
        reset: state.flight.reset,
        routes: state.flight.routes,
        activeMode: state.flight.activeMode
    }));

    const cameraState = useSelector(state => ({
        target: state.camera.target,
        trackedFlightName: state.camera.trackedFlightName,
        viewLocked: state.camera.viewLocked
    }));

    const cesiumState = useSelector(state => ({
        flightStartTime: state.cesium.flightStartTime,
        shouldMoveCamera: state.cesium.shouldMoveCamera,
        firstFly: state.cesium.firstFly
    }));

    // 初始化飞行时间
    useEffect(() => {
        if (!cesiumState.flightStartTime) {
            dispatch(setFlightStartTime(JulianDate.now().toString()));
        }
    }, [dispatch, cesiumState.flightStartTime]);

    // 航线编辑器状态
    const [isRouteEditing, setIsRouteEditing] = useState(false);
    const [editingWaypoints, setEditingWaypoints] = useState([]);

    //按钮控制是否可以飞行
    useEffect(() => {
        if(flightState.shouldFly && cesiumState.firstFly){
            dispatch(setFirstFly(false));
            dispatch(setShouldMoveCamera(true));
            dispatch(clearTarget());
        }
    }, [flightState.shouldFly, cesiumState.firstFly, dispatch]);

    //设置相机追踪的经纬度
    useEffect(() => {
        if (cameraState.target) {
            dispatch(setShouldMoveCamera(true));
        }
    }, [cameraState.target, dispatch]);
    
    const destination = useMemo(
        () =>
            cameraState.target
                ? Cartesian3.fromDegrees(cameraState.target.lon, cameraState.target.lat, cameraState.target.height)
                : null,
        [cameraState.target?.lon, cameraState.target?.lat, cameraState.target?.height]);

    //重置飞行
    useEffect(() => {
        dispatch(setFlightStartTime(JulianDate.now().toString()));
        dispatch(setFirstFly(true));
    }, [flightState.reset, dispatch]);

    // 存储各航班实体引用
    const entityMapRef = useRef(new Map());
    const planeRef = useRef(null);

    const trackedEntity = cameraState.trackedFlightName ? entityMapRef.current.get(cameraState.trackedFlightName) : undefined;

    //生成地形 - 使用缓存避免重复创建
    const terrainProvider = useMemo(() => createWorldTerrainAsync(), []);

    const viewerRef = useRef(null);

    // 当viewer准备好时，通知Redux
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (viewer) {
            dispatch(setViewerReady(true));
            
            // 设置抗锯齿
            viewer.scene.fxaa = true;
            viewer.scene.postProcessStages.fxaa.enabled = true;
            
            // 优化渲染
            viewer.scene.requestRenderMode = true;
            viewer.scene.maximumRenderTimeChange = Infinity;
        }
        return () => {
            dispatch(setViewerReady(false));
        };
    }, [viewerRef.current?.cesiumElement, dispatch]);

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
        if (trackedEntity && cameraState.viewLocked) {
            trackedEntity.viewFrom = new Cartesian3(-150.0, 0.0, 30.0);
        }

    }, [trackedEntity, cameraState.viewLocked]);

    // 视角锁定功能：利用 Cesium 内置 trackedEntity.viewFrom 实现“尾随”
    useEffect(() => {
        if (!trackedEntity) return;

        if (cameraState.viewLocked) {
            // 设置相机相对于飞机本体坐标系的偏移：后方 150m，稍高 30m
            trackedEntity.viewFrom = new Cartesian3(-150.0, 0.0, 30.0);
        } else {
            // 取消锁定，恢复默认
            trackedEntity.viewFrom = undefined;
        }

    }, [trackedEntity, cameraState.viewLocked]);

    // 将字符串转回JulianDate对象
    const flightStartTimeJulian = useMemo(() => {
        return cesiumState.flightStartTime ? JulianDate.fromIso8601(cesiumState.flightStartTime) : JulianDate.now();
    }, [cesiumState.flightStartTime]);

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
              maximumScreenSpaceError={16}
              maximumMemoryUsage={512}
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
              isEditing={flightState.activeMode === 'custom' && isRouteEditing}
              onEditingChange={setIsRouteEditing}
              onWaypointsChange={setEditingWaypoints}
              initialWaypoints={editingWaypoints}
          />

          <Clock
              startTime={flightStartTimeJulian}
              currentTime={flightStartTimeJulian}
              shouldAnimate={flightState.shouldFly}
              //stopTime={flightStopTime}
              multiplier={flightState.flightSpeed}
          />
          {
              destination && cesiumState.shouldMoveCamera && (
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
