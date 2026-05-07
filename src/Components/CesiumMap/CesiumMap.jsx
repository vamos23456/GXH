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
    HeadingPitchRange,
    Ion,
    JulianDate,
    IonResource,
    Matrix4
} from "cesium";
import {useDispatch, useSelector} from "react-redux";

import {clearTarget} from "@/store/cameraMovingSlice";
import {setFlightStartTime, setShouldMoveCamera, setFirstFly, setViewerReady} from "@/store/cesiumSlice";

import Route from "@/Components/CesiumMap/Route";
import RouteEditor from "@/Components/CesiumMap/RouteEditor";
import Flights from "@/Components/CesiumMap/Flights";
import InstrumentPanel from "@/Components/CesiumMap/InstrumentPanel";
import NoiseVisualization from "@/Components/CesiumMap/NoiseVisualization";

// 将contextOptions移到组件外，避免重新创建
const VIEWER_CONTEXT_OPTIONS = {
    requestWebgl2: true,
    allowTextureFilterAnisotropic: true
};

Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_TOKEN

export default function CesiumMap() {
    const dispatch = useDispatch();

    // Redux状态 - 使用选择器优化，减少重渲染
    const flightState = useSelector(state => ({
        shouldFly: state.flight.flightStart,
        flightSpeed: state.flight.flightSpeed,
        reset: state.flight.reset,
        routes: state.flight.routes,
        activeMode: state.flight.activeMode,
        noiseVisible: state.flight.noiseVisible,
        flights: state.flight.flights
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

    // 性能配置 - 添加默认值防止undefined
    const performanceConfig = useSelector(state => state.performance) || {
        enableShadows: false,
        enableFog: false, // 默认关闭雾效以提升性能
        enableLighting: false, // 默认关闭光照以提升性能
        reducedMotion: false,
        maximumScreenSpaceError: 32, // 增加误差容忍度以提升性能
        maximumMemoryUsage: 256 // 减少内存使用以提升性能
    };

    // 航线编辑器状态
    const [isRouteEditing, setIsRouteEditing] = useState(false);
    const [editingWaypoints, setEditingWaypoints] = useState([]);

    // 存储各航班实体引用
    const entityMapRef = useRef(new Map());
    const planeRef = useRef(null);
    const viewerRef = useRef(null);

    // 组件卸载时的清理
    useEffect(() => {
        return () => {
            const viewer = viewerRef.current?.cesiumElement;
            if (viewer && !viewer.isDestroyed()) {
                // 清理所有实体
                viewer.entities.removeAll();
                // 清理所有图元
                viewer.scene.primitives.removeAll();
            }
        };
    }, []);

    // 初始化飞行时间
    useEffect(() => {
        if (!cesiumState.flightStartTime) {
            dispatch(setFlightStartTime(JulianDate.now().toString()));
        }
    }, [dispatch, cesiumState.flightStartTime]);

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

    const trackedEntity = cameraState.trackedFlightName ? entityMapRef.current.get(cameraState.trackedFlightName) : undefined;
    const viewerTrackedEntity = trackedEntity && !cameraState.viewLocked ? trackedEntity : undefined;
    const lockInitializedRef = useRef(false);

    //生成地形 - 使用缓存避免重复创建
    const terrainProvider = useMemo(() => createWorldTerrainAsync(), []);

    // 当viewer准备好时，通知Redux并应用性能设置
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (viewer && !viewer.isDestroyed()) {
            dispatch(setViewerReady(true));

            // 应用性能设置
            viewer.shadows = performanceConfig.enableShadows;
            viewer.scene.fog.enabled = performanceConfig.enableFog;
            viewer.scene.globe.enableLighting = performanceConfig.enableLighting;

            // 设置抗锯齿
            viewer.scene.fxaa = true;
            viewer.scene.postProcessStages.fxaa.enabled = true;

            // 优化渲染 - 减少不必要的渲染
            viewer.scene.requestRenderMode = true;
            viewer.scene.maximumRenderTimeChange = Infinity;
            viewer.scene.debugShowFramesPerSecond = false; // 关闭FPS显示以提升性能

            // 降低分辨率以提升性能（可选）
            if (performanceConfig.reducedMotion) {
                viewer.resolutionScale = 0.8;
            } else {
                viewer.resolutionScale = 1.0;
            }

            // 优化相机控制器
            const controller = viewer.scene.screenSpaceCameraController;
            controller.enableCollisionDetection = true;
            controller.enableLook = true;
            controller.enablePan = true;
            controller.enableRotate = true;
            controller.enableTilt = true;
            controller.enableZoom = true;
            controller.inertiaZoom = 0.75;
            controller.zoomFactor = 0.25;
            controller.minimumZoomDistance = 20.0;
            controller.maximumZoomDistance = 300000.0;
        }
        return () => {
            dispatch(setViewerReady(false));
        };
    }, [performanceConfig, dispatch]);

    // 跟踪状态下应用稳定的相机控制，保证可环绕与可缩放
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || viewer.isDestroyed()) return;
        const controller = viewer.scene.screenSpaceCameraController;

        controller.enableLook = true;
        controller.enableRotate = true;
        controller.enableTilt = true;
        controller.enableZoom = true;
        controller.enablePan = !viewerTrackedEntity;
        controller.minimumZoomDistance = viewerTrackedEntity ? 20.0 : 1.0;
        controller.maximumZoomDistance = trackedEntity ? 300000.0 : 100000000.0;
        controller.inertiaZoom = 0.75;
        controller.zoomFactor = 0.25;
    }, [viewerTrackedEntity, trackedEntity]);

    // 强制 Cesium Viewer 跟踪选中的飞机实体（锁定模式除外）
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || viewer.isDestroyed()) return;

        viewer.trackedEntity = viewerTrackedEntity || undefined;
        if (viewerTrackedEntity) {
            viewerTrackedEntity.viewFrom = undefined;
        }

    }, [viewerTrackedEntity]);

    // 视角锁定：锁定目标为飞机，但允许用户自由环绕与缩放
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer || viewer.isDestroyed() || !trackedEntity || !cameraState.viewLocked) return;

        const MIN_RANGE = 30.0;
        const MAX_RANGE = 300000.0;
        const DEFAULT_LOCK_RANGE = 120.0;

        const onTick = () => {
            if (viewer.isDestroyed() || !trackedEntity.position) return;
            const time = viewer.clock.currentTime;
            const target = trackedEntity.position.getValue(time);
            if (!target) return;

            // lookAt 模式下要使用世界坐标，否则会误判为极小距离导致“吸到最小缩放”
            const currentRangeRaw = Cartesian3.distance(viewer.camera.positionWC, target);
            const currentRange = (!lockInitializedRef.current && currentRangeRaw > DEFAULT_LOCK_RANGE)
                ? DEFAULT_LOCK_RANGE
                : currentRangeRaw;
            const range = Math.min(MAX_RANGE, Math.max(MIN_RANGE, currentRange));
            const heading = viewer.camera.heading;
            const pitch = viewer.camera.pitch;
            viewer.camera.lookAt(target, new HeadingPitchRange(heading, pitch, range));
            lockInitializedRef.current = true;
        };

        viewer.clock.onTick.addEventListener(onTick);
        return () => {
            if (!viewer.isDestroyed()) {
                viewer.clock.onTick.removeEventListener(onTick);
                viewer.camera.lookAtTransform(Matrix4.IDENTITY);
            }
            lockInitializedRef.current = false;
        };
    }, [trackedEntity, cameraState.viewLocked]);

    // 将字符串转回JulianDate对象
    const flightStartTimeJulian = useMemo(() => {
        return cesiumState.flightStartTime ? JulianDate.fromIso8601(cesiumState.flightStartTime) : JulianDate.now();
    }, [cesiumState.flightStartTime]);

    // 根据 trackedEntity 获取其航线点数组，供 NoiseVisualization 使用
    const currentFlightRoute = useMemo(()=>{
        if(!cameraState.trackedFlightName) return null;
        const flight = flightState.flights.find(f=>f.name===cameraState.trackedFlightName);
        if(!flight) return null;
        const key = flight.route.endsWith('.csv') ? flight.route : `${flight.route}.csv`;
        return flightState.routes[key];
    },[cameraState.trackedFlightName, flightState.flights, flightState.routes]);

  return (
    <div style={{height: "100%"}}>
      <Viewer
          ref={viewerRef}
          timeline={true}
          animation={false}
          baseLayerPicker={false}
          homeButton={false}
          sceneModePicker={true}
          infoBox={false}
          navigationHelpButton={false}
          fullscreenButton={false}
          style={{width: "100%",height:"100%"}}
          trackedEntity={viewerTrackedEntity}
          terrainProvider={terrainProvider}
          // 性能优化选项
          orderIndependentTranslucency={false}
          contextOptions={VIEWER_CONTEXT_OPTIONS}
      >
          <Cesium3DTileset
              url={IonResource.fromAssetId(96188)}
              maximumScreenSpaceError={performanceConfig.maximumScreenSpaceError}
              maximumMemoryUsage={performanceConfig.maximumMemoryUsage}
              dynamicScreenSpaceError={false} // 关闭动态屏幕空间误差以提高性能
              skipLevelOfDetail={true}
              baseScreenSpaceError={2048} // 增加基础屏幕空间误差
              skipScreenSpaceErrorFactor={32} // 增加跳过因子
              skipLevels={2} // 增加跳过级别
              immediatelyLoadDesiredLevelOfDetail={false}
              loadSiblings={false}
              cullWithChildrenBounds={true}
              preferLeaves={true} // 优先加载叶子节点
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

          {/* 航线编辑器 */}
          <RouteEditor
              viewerRef={viewerRef}
              isEditing={flightState.activeMode === 'custom' && isRouteEditing}
              onEditingChange={setIsRouteEditing}
              onWaypointsChange={setEditingWaypoints}
              initialWaypoints={editingWaypoints}
          />

                                {/* 噪音可视化 - 优化版本 */}
           {flightState.noiseVisible && trackedEntity && (
               <NoiseVisualization
                   viewerRef={viewerRef}
                   posProp={trackedEntity.position}
                   shouldFly={flightState.shouldFly}
                   flightStartTime={flightStartTimeJulian}
                   getSourceNoise={() => 100} // 固定源噪音级别
               />
           )}
          <Clock
              startTime={flightStartTimeJulian}
              currentTime={flightStartTimeJulian}
              shouldAnimate={flightState.shouldFly}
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
