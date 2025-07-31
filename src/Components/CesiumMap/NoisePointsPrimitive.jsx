import React, { useEffect, useRef } from "react";
import { PointPrimitiveCollection } from "resium";
import {
  Cartesian3,
  Transforms,
  Matrix4,
  Cartographic,
  Color
} from "cesium";

// 颜色映射表（噪音从低到高）
const NOISE_COLOR_SCALE = [
  { level: 0, color: Color.TRANSPARENT },
  { level: 10, color: Color.fromCssColorString("#00C0FF").withAlpha(0.25) },
  { level: 20, color: Color.fromCssColorString("#0080FF").withAlpha(0.4) },
  { level: 30, color: Color.fromCssColorString("#0040FF").withAlpha(0.5) },
  { level: 40, color: Color.fromCssColorString("#00FFFF").withAlpha(0.6) },
  { level: 50, color: Color.fromCssColorString("#00FF00").withAlpha(0.7) },
  { level: 60, color: Color.fromCssColorString("#FFFF00").withAlpha(0.8) },
  { level: 70, color: Color.fromCssColorString("#FFA500").withAlpha(0.9) },
  { level: 80, color: Color.fromCssColorString("#FF4500").withAlpha(1.0) },
  { level: 90, color: Color.fromCssColorString("#FF0000").withAlpha(1.0) }
];

/**
 * 根据噪音分贝值获取对应的颜色
 * @param {number} noise - 噪音分贝值 (dB)
 * @returns {Color} Cesium Color 对象
 */
function getColorForNoise(noise) {
  if (noise <= 0) return Color.TRANSPARENT;
  const clamped = Math.min(90, Math.max(0, noise));
  for (let i = NOISE_COLOR_SCALE.length - 1; i >= 0; i--) {
    if (clamped >= NOISE_COLOR_SCALE[i].level) {
      return NOISE_COLOR_SCALE[i].color;
    }
  }
  return Color.TRANSPARENT;
}

// 定义性能与视觉效果的常量
// 更新颜色阈值的最小变化（dB），源噪音变化超过此值才触发颜色更新
const NOISE_DELTA_THRESHOLD = 1;
// 实时贴地半径（米）。设为 0 表示关闭贴地功能。
// 开启此功能会消耗更多性能，因为它需要实时计算点在地形上的高度。
const CLAMP_RADIUS = 0; // m
// 贴地更新间隔（毫秒），如果开启贴地，这是更新操作的频率
const CLAMP_INTERVAL = 3000; // ms

/**
 * @component NoisePointsPrimitive
 * @description 一个高性能的飞机噪音可视化组件。
 *
 * 该组件使用 Cesium 的 PointPrimitiveCollection 来渲染飞机周围大量的噪音采样点。
 * 核心优化策略包括：
 * 1. **一次性创建**: 在组件初始化时，一次性创建所有点图元。这些点的位置是相对于集合中心的局部偏移量。
 * 2. **整体平移**: 在每一帧，不更新每个点的位置，而是只更新整个 PointPrimitiveCollection 的 `modelMatrix`，将其平移到飞机当前所在的地面位置。这极大地减少了 CPU 开销。
 * 3. **节流更新**: 噪音点的颜色更新是开销较大的操作。该组件通过两种方式进行节流：
 *    a. 时间节流：限制颜色更新的最高频率（例如每 200ms）。
 *    b. 幅值节流：只有当源噪音强度的变化超过一个阈值（`NOISE_DELTA_THRESHOLD`）时才更新颜色。
 * 4. **预计算颜色表**: 初始化时预先生成一个从整数分贝到颜色的查找表 (`COLOR_TABLE`)，避免在渲染循环中重复计算颜色。
 *
 * @param {object} props
 * @param {React.RefObject<object>} props.viewerRef - 对 Cesium Viewer 的引用。
 * @param {Cesium.PositionProperty} props.posProp - 飞机的位置属性，通常是 `SampledPositionProperty`。
 * @param {Cesium.JulianDate} props.flightStartTime - 飞行的起始时间。
 * @param {number} [props.sampleDist=20] - 噪音采样点的间距（米）。
 * @param {number} [props.noiseThreshold=50] - 噪音阈值（dB），低于此值的噪音点将不显示。
 * @param {function(): number} props.getSourceNoise - 一个返回当前飞机源噪音强度（dB）的回调函数。
 */
export default function NoisePointsPrimitive({
  viewerRef,
  posProp,
  flightStartTime,
  sampleDist = 20,
  noiseThreshold = 50,
  getSourceNoise
}) {
  const collectionRef = useRef();
  // pointMetaRef 存储每个点相对于集合中心的元数据，包括：
  // {
  //   offset: Cartesian3,      // 局部坐标偏移
  //   attenuation: number,       // 从声源到该点的噪音衰减量 (dB)
  //   radius: number           // 该点距离中心的半径 (m)
  // }
  const pointMetaRef = useRef([]); // { offset, attenuation, radius }
  // primitivesRef 存储对 PointPrimitiveCollection 中每个点图元的直接引用
  const primitivesRef = useRef([]); // Cesium PointPrimitives
  // lastNoiseRef 记录上一次更新时的源噪音值，用于节流
  const lastNoiseRef = useRef(null);
  const lastClampTimeRef = useRef(0);
  // 颜色更新的时间间隔（ms）
  const COLOR_UPDATE_INTERVAL = 200; // ms
  // 预生成颜色查找表，将 0-120 的整数分贝值映射到具体颜色，提高运行时性能
  const COLOR_TABLE = Array.from({length: 121},(_,d)=>getColorForNoise(d));

  const lastColorUpdateRef = useRef(0);

  /* ---------- 初始化：生成所有点，仅执行一次 ---------- */
  useEffect(() => {
    const collection = collectionRef.current?.cesiumElement;
    const viewer = viewerRef.current?.cesiumElement;

    if (!collection || !viewer) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[NoisePointsPrimitive] init wait: collection or viewer not ready');
      }
      return;
    }

    if (pointMetaRef.current.length > 0) return; // already built

    if (process.env.NODE_ENV === 'development') {
      console.log('[NoisePointsPrimitive] building primitives');
    }

    // 1. 计算所有离散点的局部偏移量和对应的声学衰减
    const meta = [];
    // 从内到外，以同心圆方式生成采样点
    for (let r = sampleDist; r < 5000; r += sampleDist) {
      const circ = 2 * Math.PI * r;
      const nPts = Math.max(6, Math.ceil(circ / sampleDist));
      // 计算衰减，包括几何扩散衰减和大气吸收衰减
      const geometricAtt = 20 * Math.log10(Math.max(1, r));
      const atmosAtt = r * 0.005; // 简化的线性大气吸收模型
      const attenuation = geometricAtt + atmosAtt;

      for (let i = 0; i < nPts; i++) {
        const ang = (i / nPts) * 2 * Math.PI;
        // 计算每个点在 XY 平面上的局部偏移
        const offset = new Cartesian3(r * Math.cos(ang), r * Math.sin(ang), 0);
        meta.push({ offset, attenuation, radius: r });
      }
    }
    pointMetaRef.current = meta;

    // 2. 在 PointPrimitiveCollection 中一次性创建所有点图元
    // 这是一个高成本操作，但只在初始化时执行一次。
    meta.forEach((m) => {
      const prim = collection.add({
        position: m.offset.clone(), // 使用局部坐标
        pixelSize: m.radius <= CLAMP_RADIUS ? 4 : 3, // 靠近中心的点可以大一些
        color: Color.TRANSPARENT // 初始为透明
      });
      primitivesRef.current.push(prim);
    });

    // 清理函数：在组件卸载时移除所有点，重置状态
    return () => {
      collection.removeAll();
      pointMetaRef.current = [];
      primitivesRef.current = [];
    };
  }, [viewerRef.current?.cesiumElement, collectionRef.current?.cesiumElement]);

  /* ---------- 每帧更新：位置矩阵 & 颜色 & 贴地 ---------- */
  useEffect(() => {
    const viewer = viewerRef.current?.cesiumElement;
    const collection = collectionRef.current?.cesiumElement;
    if (!viewer || !collection || !posProp) return;

    const tickCb = (clock) => {
      const t = clock.currentTime || flightStartTime;
      const planePos = posProp.getValue(t);
      if (!planePos) return;

      /* --------- 更新 modelMatrix：平移点云 --------- */
      // 这是性能优化的关键：通过更新整个集合的 modelMatrix 来移动所有点，
      // 而不是逐个更新每个点的位置。我们将集合的中心点设置在飞机正下方的地面上。
      const carto = Cartographic.fromCartesian(planePos);
      const groundCart = Cartesian3.fromRadians(carto.longitude, carto.latitude, 0);
      collection.modelMatrix = Transforms.eastNorthUpToFixedFrame(
        groundCart,
        undefined,
        new Matrix4()
      );

      /* --------- 根据当前源噪音更新颜色（节流） --------- */
      const sourceNoise = getSourceNoise ? getSourceNoise() : 100;
      if (process.env.NODE_ENV === 'development' && Math.random() < 0.02) {
        console.log('[NoisePointsPrimitive] sourceNoise', sourceNoise, 'prims', primitivesRef.current.length);
      }
      const nowColor = Date.now();
      // 节流判断：时间间隔足够长，且噪音变化足够大
      if (
        (nowColor - lastColorUpdateRef.current > COLOR_UPDATE_INTERVAL) &&
        (lastNoiseRef.current === null ||
        Math.abs(sourceNoise - lastNoiseRef.current) >= NOISE_DELTA_THRESHOLD)
      ) {
        lastColorUpdateRef.current = nowColor;
        lastNoiseRef.current = sourceNoise;
        // 遍历所有点图元，更新其颜色
        primitivesRef.current.forEach((prim, idx) => {
          const att = pointMetaRef.current[idx].attenuation;
          const noise = sourceNoise - att;
          if (noise < noiseThreshold) {
            prim.color = Color.TRANSPARENT;
          } else {
            // 使用预计算的颜色表快速查找颜色
            const n = Math.max(0, Math.min(120, Math.floor(noise)));
            prim.color = COLOR_TABLE[n];
          }
        });
      }

      /* --------- 贴地（近距离）已禁用，若需开启将 CLAMP_RADIUS > 0 --------- */
      // 这是一个非常耗性能的操作，因为它需要调用 `clampToHeightMostDetailed`，
      // 会对地形数据进行采样。因此默认关闭，并进行节流控制。
      if (CLAMP_RADIUS > 0) {
        const now = Date.now();
        if (now - lastClampTimeRef.current > CLAMP_INTERVAL) {
          lastClampTimeRef.current = now;
          const nearWorldPos = [];
          const indexMap = [];
          pointMetaRef.current.forEach((m, idx) => {
            if (m.radius <= CLAMP_RADIUS) {
              const worldPos = Matrix4.multiplyByPoint(
                collection.modelMatrix,
                m.offset,
                new Cartesian3()
              );
              nearWorldPos.push(worldPos);
              indexMap.push(idx);
            }
          });
          if (nearWorldPos.length) {
            viewer.scene
              .clampToHeightMostDetailed(nearWorldPos)
              .then((clamped) => {
                if (!clamped) return;
                // 逆变换到 collection 局部坐标再写入，防止 modelMatrix 二次偏移
                const invMat = Matrix4.inverse(collection.modelMatrix, new Matrix4());
                clamped.forEach((p, i) => {
                  if (p) {
                    p.z += 2; // 抬高 2 m
                    const local = Matrix4.multiplyByPoint(invMat, p, new Cartesian3());
                    primitivesRef.current[indexMap[i]].position = local;
                  }
                });
              })
              .catch(() => {});
          }
        }
      }
    };

    viewer.clock.onTick.addEventListener(tickCb);
    return () => viewer.clock.onTick.removeEventListener(tickCb);
  }, [viewerRef, posProp, flightStartTime, sampleDist, noiseThreshold, getSourceNoise]);

  return <PointPrimitiveCollection ref={collectionRef} />;
} 