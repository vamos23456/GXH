import React, { useEffect, useRef } from "react";
import { PointPrimitiveCollection } from "resium";
import {
  Cartesian3,
  Transforms,
  Matrix4,
  Color,
  Cartographic
} from "cesium";

// 颜色映射表，噪音从低到高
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

/**
 * NoisePointsPrimitive
 * 在飞机周围渲染离散噪音采样点
 * props:
 *   viewerRef:  Cesium Viewer 的 ref
 *   posProp:    飞机位置的 SampledPositionProperty
 *   flightStartTime: JulianDate 起飞时间
 *   sampleDist: 采样间距 (米) 默认 20
 *   noiseThreshold: 噪音阈值 (dB) 默认 50
 *   getSourceNoise: ()=>number 返回当前源噪音级别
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
  const lastUpdateTimeRef = useRef(0); // 节流用

  // 按每帧更新采样点
  useEffect(() => {
    const viewer = viewerRef.current?.cesiumElement;
    if (!viewer || !posProp) return;

    const collection = collectionRef.current?.cesiumElement;
    if (!collection) return;

    const tickCb = (clock) => {
      // 100ms 节流，降低重建频率
      const now = Date.now();
      if (now - lastUpdateTimeRef.current < 100) return;
      lastUpdateTimeRef.current = now;

      const t = clock.currentTime || flightStartTime;
      const planePos = posProp.getValue(t);
      if (!planePos) return;

      const sourceNoise = getSourceNoise ? getSourceNoise() : 100;

      // 清空旧点
      collection.removeAll();

      // ENU 转换矩阵 —— 以地面(alt=0)为基准，保证贴地
      const carto = Cartographic.fromCartesian(planePos);
      const groundCart = Cartesian3.fromRadians(carto.longitude, carto.latitude, 0);
      const enuMat = Transforms.eastNorthUpToFixedFrame(groundCart, undefined, new Matrix4());

      for (let r = sampleDist; r < 5000; r += sampleDist) {
        // 计算噪音衰减
        const geometricAtt = 20 * Math.log10(Math.max(1, r));
        const atmosAtt = r * 0.005;
        const noise = sourceNoise - (geometricAtt + atmosAtt);
        if (noise < noiseThreshold) break;

        // 本圈需要的点数，保证相邻 ≤ sampleDist
        const circ = 2 * Math.PI * r;
        const nPts = Math.max(6, Math.ceil(circ / sampleDist));

        const color = getColorForNoise(noise);

        const CLAMP_RADIUS = 400; // 仅对近 400m 贴屋顶，远处仅贴地形
        const nearPositions = [];
        const nearRefs = [];

        const farPositions = [];
        const farRefs = [];

        for (let i = 0; i < nPts; i++) {
          const ang = (i / nPts) * 2 * Math.PI;
          const local = new Cartesian3(r * Math.cos(ang), r * Math.sin(ang), 0);
          const worldFlat = Matrix4.multiplyByPoint(enuMat, local, new Cartesian3());

          if (r <= CLAMP_RADIUS) {
            nearPositions.push(worldFlat);
            nearRefs.push(
              collection.add({
                position: worldFlat.clone(),
                pixelSize: 4,
                color: color
              })
            );
          } else {
            // 远处仅地形高度
            const carto = Cartographic.fromCartesian(worldFlat);
            const terrainH = viewer.scene.globe.getHeight(carto) || 0;
            carto.height = terrainH + 2;
            const world = Cartesian3.fromRadians(carto.longitude, carto.latitude, carto.height);
            farRefs.push(
              collection.add({
                position: world,
                pixelSize: 3,
                color: color
              })
            );
          }
        }

        // 异步贴合近处建筑
        if (nearPositions.length) {
          viewer.scene
            .clampToHeightMostDetailed(nearPositions)
            .then((clamped) => {
              if (!clamped) return;
              for (let k = 0; k < clamped.length; k++) {
                const p = clamped[k];
                if (p && nearRefs[k]) {
                  p.z += 2;
                  nearRefs[k].position = p;
                }
              }
            })
            .catch(() => {});
        }
      }
    };

    viewer.clock.onTick.addEventListener(tickCb);
    return () => viewer.clock.onTick.removeEventListener(tickCb);
  }, [viewerRef, posProp, flightStartTime, sampleDist, noiseThreshold, getSourceNoise]);

  return <PointPrimitiveCollection ref={collectionRef} />;
} 