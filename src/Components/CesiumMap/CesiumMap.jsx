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
import NoiseVisualization from "@/Components/CesiumMap/NoiseVisualization";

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
    const noiseVisible = useSelector(state=>state.flight.noiseVisible);
    const flights = useSelector(state=>state.flight.flights);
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

    // 根据距离动态调整滚轮缩放灵敏度
    useEffect(() => {
        const viewer = viewerRef.current?.cesiumElement;
        if (!viewer) return;

        const controller = viewer.scene.screenSpaceCameraController;

        // 计算基于距离的缩放因子
        const calculateZoomFactor = (distance) => {
            // 分段设置，提供更精细的控制
            if (distance < 10) {
                // 超近距离：0.02-0.05，极慢缩放
                return 0.02 + (distance / 10) * 0.03;
            } else if (distance < 50) {
                // 近距离：0.05-0.15
                return 0.05 + ((distance - 10) / 40) * 0.1;
            } else if (distance < 200) {
                // 中近距离：0.15-0.5
                return 0.15 + ((distance - 50) / 150) * 0.35;
            } else if (distance < 1000) {
                // 中距离：0.5-1.5
                return 0.5 + ((distance - 200) / 800) * 1.0;
            } else if (distance < 5000) {
                // 中远距离：1.5-3.0
                return 1.5 + ((distance - 1000) / 4000) * 1.5;
            } else {
                // 远距离：3.0-5.0，快速缩放
                const maxDistance = 50000;
                const clampedDistance = Math.min(distance, maxDistance);
                return 3.0 + ((clampedDistance - 5000) / 45000) * 2.0;
            }
        };

        // 清理函数数组，确保正确清理
        const cleanupFunctions = [];

        if (trackedEntity) {
            console.log('[缩放] 开始跟踪，初始化动态缩放');

            // 节流变量 - 移到外部作用域
            let lastUpdateTime = 0;
            const UPDATE_THROTTLE = 100; // 100ms节流

            // 实时距离监听器
            const updateZoomSettings = () => {
                const now = Date.now();
                if (now - lastUpdateTime < UPDATE_THROTTLE) return;
                lastUpdateTime = now;

                if (!trackedEntity.position) return;

                const currentTime = viewer.clock.currentTime;
                const entityPosition = trackedEntity.position.getValue(currentTime);
                if (!entityPosition) return;

                const cameraPosition = viewer.camera.position;
                const distance = Cartesian3.distance(cameraPosition, entityPosition);

                // 根据距离动态调整缩放因子
                const zoomFactor = calculateZoomFactor(distance);
                controller.zoomFactor = zoomFactor;

                // 根据距离计算惯性缩放
                let inertiaZoom;
                if (distance < 50) {
                    // 超近距离：极低惯性
                    inertiaZoom = 0.05;
                } else if (distance < 200) {
                    // 近距离：低惯性
                    inertiaZoom = 0.1 + ((distance - 50) / 150) * 0.2;
                } else if (distance < 1000) {
                    // 中距离：中等惯性
                    inertiaZoom = 0.3 + ((distance - 200) / 800) * 0.3;
                } else {
                    // 远距离：高惯性
                    inertiaZoom = Math.min(0.9, 0.6 + ((distance - 1000) / 10000) * 0.3);
                }
                controller.inertiaZoom = inertiaZoom;

                // 调试信息（可选，开发时可启用）
                if (process.env.NODE_ENV === 'development' && Math.random() < 0.02) {
                    console.log(`[相机缩放] 距离: ${distance.toFixed(0)}m, 缩放因子: ${zoomFactor.toFixed(3)}, 惯性: ${inertiaZoom.toFixed(3)}`);
                }
            };

            // 设置基本参数
            controller.minimumZoomDistance = 5;
            controller.maximumZoomDistance = 100000;

            // 立即执行一次
            updateZoomSettings();

            // 监听相机变化
            const cameraChangedListener = viewer.camera.changed.addEventListener(updateZoomSettings);
            cleanupFunctions.push(() => {
                viewer.camera.changed.removeEventListener(cameraChangedListener);
                console.log('[缩放] 移除相机变化监听器');
            });

            // 也监听时钟tick，确保跟踪时实时更新
            const tickListener = viewer.clock.onTick.addEventListener(updateZoomSettings);
            cleanupFunctions.push(() => {
                viewer.clock.onTick.removeEventListener(tickListener);
                console.log('[缩放] 移除时钟监听器');
            });

        } else {
            console.log('[缩放] 取消跟踪，恢复默认缩放设置');
            // 恢复默认值
            controller.zoomFactor = 3.0;
            controller.inertiaZoom = 0.9;
            controller.minimumZoomDistance = 1.0;
            controller.maximumZoomDistance = undefined;
        }

        // 返回清理函数
        return () => {
            cleanupFunctions.forEach(cleanup => cleanup());
        };

    }, [trackedEntity, viewerRef.current?.cesiumElement]);

    // 额外的effect确保跟踪实体变化时立即更新缩放设置
    useEffect(() => {
        if (trackedEntity) {
            const viewer = viewerRef.current?.cesiumElement;
            if (viewer) {
                const controller = viewer.scene.screenSpaceCameraController;
                console.log('[缩放] 跟踪实体变化，强制重新初始化缩放设置');

                // 强制重置一次以确保设置生效
                setTimeout(() => {
                    controller.minimumZoomDistance = 5;
                    controller.maximumZoomDistance = 100000;
                    console.log('[缩放] 延迟初始化完成');
                }, 100);
            }
        }
    }, [trackedEntity?.id, viewerRef.current?.cesiumElement]);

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

    // 根据 trackedEntity 获取其航线点数组，供 NoiseVisualization 使用
    const currentFlightRoute = useMemo(()=>{
        if(!trackedFlightName) return null;
        const flight = flights.find(f=>f.name===trackedFlightName);
        if(!flight) return null;
        const key = flight.route.endsWith('.csv') ? flight.route : `${flight.route}.csv`;
        return flightRoute[key];
    },[trackedFlightName, flights, flightRoute]);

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
              isEditing={flightState.activeMode === 'custom' && isRouteEditing}
              onEditingChange={setIsRouteEditing}
              onWaypointsChange={setEditingWaypoints}
              initialWaypoints={editingWaypoints}
          />

          {/* 噪音可视化 */}
          {noiseVisible && trackedEntity && (
              <NoiseVisualization
                  posProp={trackedEntity.position}
                  flightRoute={currentFlightRoute}
                  shouldFly={shouldFly}
                  flightStartTime={flightStartTimeJulian}
                  viewerRef={viewerRef}
              />
          )}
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
