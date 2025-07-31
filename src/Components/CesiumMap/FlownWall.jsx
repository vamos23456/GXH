import React, { useEffect, useRef, useState, useMemo } from "react";
import { Entity, WallGraphics, Primitive, PolylineCollection } from "resium";
import {
  Cartesian3,
  Cartographic,
  Color,
  JulianDate,
  CallbackProperty,
  Math as CMath,
  Material,
  PolylineMaterialAppearance,
  GeometryInstance,
  WallGeometry,
  PerInstanceColorAppearance,
  ColorGeometryInstanceAttribute
} from "cesium";

/**
 * FlownWall - 优化版本
 * 性能优化策略：
 *   1. 使用批量更新减少渲染次数
 *   2. 降低CallbackProperty的更新频率
 *   3. 使用Primitive替代部分Entity以提升性能
 */
export default function FlownWall({ viewerRef, posProp, flightStartTime, flightName }) {
  // 采样相关常量
  const DIST_TH = 10; // m
  const TIME_TH = 1; // s
  const MAX_POINTS = 200; // 保留最近 N 个点
  const DIST_MARK = 500; // m 每 500 米粗线
  const ALT_MARK = 1000; // m 等高线间隔
  const UPDATE_FREQUENCY = 5; // 每5个点更新一次渲染
  
  // 距离标记相关
  const lastMarkDistanceRef = useRef(0); // 距离上一个标记的距离

  // 数据缓存
  const positionsRef = useRef([]); // Cartesian3[]
  const heightsRef = useRef([]); // number[]
  const lastSampleTimeRef = useRef(null); // 上一次采样秒数
  const totalDistRef = useRef(0); // 累积距离
  const updateCountRef = useRef(0); // 更新计数

  const distSegmentsRef = useRef([]); // [[cartA,cartB]] distance marker segments - 永久保留
  const altLinesRef = useRef(new Map()); // key: altLevel, value: Cartesian3[]

  // 缓存最近的有效数据，减少CallbackProperty的计算
  const cachedDataRef = useRef({
    positions: [],
    heights: [],
    minHeights: [],
    lastUpdateTime: null
  });

  // 用于触发组件重渲染
  const [renderVersion, setRenderVersion] = useState(0);

  // 重置逻辑：起飞时间或 posProp 改变
  useEffect(() => {
    positionsRef.current = [];
    heightsRef.current = [];
    lastSampleTimeRef.current = null;
    // 不重置距离标记，让它们永久保留
    // distSegmentsRef.current = [];
    altLinesRef.current = new Map();
    totalDistRef.current = 0;
    lastMarkDistanceRef.current = 0; // 重置距离标记距离
    updateCountRef.current = 0;
    cachedDataRef.current = {
      positions: [],
      heights: [],
      minHeights: [],
      lastUpdateTime: null
    };
    setRenderVersion(v => v + 1);
  }, [flightStartTime, posProp]);

  // onTick 增量采样
  useEffect(() => {
    const viewer = viewerRef.current?.cesiumElement;
    if (!viewer || !posProp) return;

    const onTick = (clock) => {
      const t = clock.currentTime || flightStartTime;
      if (JulianDate.lessThan(t, flightStartTime)) return; // 未起飞

      const curPos = posProp.getValue(t);
      if (!curPos) return;

      const pts = positionsRef.current;
      const nowSec = JulianDate.secondsDifference(t, flightStartTime);
      const lastSec = lastSampleTimeRef.current;

      const distOk =
        pts.length === 0 ||
        Cartesian3.distance(pts[pts.length - 1], curPos) >= DIST_TH;
      const timeOk = lastSec === null || nowSec - lastSec >= TIME_TH;

      if (distOk || timeOk) {
        const newPts = [...pts, curPos];
        const carto = Cartographic.fromCartesian(curPos);
        const newHeights = [...heightsRef.current, carto.height || 0];

        // 若超过窗口大小，移除最旧点
        if (newPts.length > MAX_POINTS) {
          newPts.shift();
          newHeights.shift();
        }

        positionsRef.current = newPts;
        heightsRef.current = newHeights;
        lastSampleTimeRef.current = nowSec;

        // 距离标记 - 永久保留
        if (pts.length) {
          const segDist = Cartesian3.distance(pts[pts.length - 1], curPos);
          totalDistRef.current += segDist;
          if (totalDistRef.current >= DIST_MARK) {
            // 创建新的距离标记段，永久保留
            const newSegment = [pts[pts.length - 1].clone(), curPos.clone()];
            distSegmentsRef.current.push(newSegment);
            totalDistRef.current = 0;
          }
        }

        // 等高线
        const curAlt = carto.height || 0;
        const maxLevel = Math.floor(curAlt / ALT_MARK) * ALT_MARK;
        for (let h = 0; h <= maxLevel; h += ALT_MARK) {
          const prev = altLinesRef.current.get(h) || [];
          let newArr = [...prev, Cartesian3.fromRadians(carto.longitude, carto.latitude, h)];
          if (newArr.length > MAX_POINTS) newArr = newArr.slice(newArr.length - MAX_POINTS);
          altLinesRef.current.set(h, newArr);
        }

        // 批量更新：每UPDATE_FREQUENCY个点更新一次
        updateCountRef.current++;
        if (updateCountRef.current % UPDATE_FREQUENCY === 0) {
          // 更新缓存数据
          cachedDataRef.current = {
            positions: [...newPts],
            heights: [...newHeights],
            minHeights: new Array(newPts.length).fill(0),
            lastUpdateTime: t
          };
          setRenderVersion(v => v + 1);
        }
      }
    };

    viewer.clock.onTick.addEventListener(onTick);
    return () => viewer.clock.onTick.removeEventListener(onTick);
  }, [viewerRef, posProp, flightStartTime]);

  // 优化的CallbackProperty - 使用缓存减少计算
  const wallPositionsProp = useMemo(
    () =>
      new CallbackProperty((time) => {
        // 如果有缓存且时间差不大，直接返回缓存
        if (cachedDataRef.current.lastUpdateTime && 
            JulianDate.secondsDifference(time, cachedDataRef.current.lastUpdateTime) < 0.1) {
          return cachedDataRef.current.positions;
        }
        // 否则使用当前数据
        const curPos = posProp.getValue(time);
        if (!curPos || positionsRef.current.length === 0) {
          return positionsRef.current;
        }
        return [...positionsRef.current, curPos];
      }, false),
    [posProp, renderVersion]
  );

  const wallMaxHeightsProp = useMemo(
    () =>
      new CallbackProperty((time) => {
        // 使用缓存
        if (cachedDataRef.current.lastUpdateTime && 
            JulianDate.secondsDifference(time, cachedDataRef.current.lastUpdateTime) < 0.1) {
          return cachedDataRef.current.heights;
        }
        // 否则计算当前高度
        const curPos = posProp.getValue(time);
        if (!curPos || heightsRef.current.length === 0) {
          return heightsRef.current;
        }
        const carto = Cartographic.fromCartesian(curPos);
        return [...heightsRef.current, carto.height || 0];
      }, false),
    [posProp, renderVersion]
  );

  const wallMinHeightsProp = useMemo(
    () =>
      new CallbackProperty((time) => {
        // 使用缓存
        if (cachedDataRef.current.lastUpdateTime && 
            JulianDate.secondsDifference(time, cachedDataRef.current.lastUpdateTime) < 0.1) {
          return cachedDataRef.current.minHeights;
        }
        const positions = wallPositionsProp.getValue(time);
        return new Array(positions.length).fill(0);
      }, false),
    [wallPositionsProp, renderVersion]
  );

  // 至少 2 个点才能绘制
  if (positionsRef.current.length < 2) return null;

  return (
    <>
      {/* 主墙面 */}
      <Entity>
        <WallGraphics
          positions={wallPositionsProp}
          minimumHeights={wallMinHeightsProp}
          maximumHeights={wallMaxHeightsProp}
          material={Color.ORANGE.withAlpha(0.3)}
          granularity={CMath.toRadians(0.002)} // 增加granularity减少面片
        />
      </Entity>

      {/* 距离标记 - 永久保留的静态标记 */}
      {distSegmentsRef.current.length > 0 && (
        <>
          {distSegmentsRef.current.map(([a, b], idx) => {
            const heightA = Cartographic.fromCartesian(a).height || 0;
            const heightB = Cartographic.fromCartesian(b).height || 0;
            return (
              <Entity key={`dist-${idx}`}>
                <WallGraphics
                  positions={[a, b]}
                  minimumHeights={[0, 0]}
                  maximumHeights={[heightA, heightB]}
                  material={Color.YELLOW.withAlpha(0.6)}
                  granularity={CMath.toRadians(0.001)}
                />
              </Entity>
            );
          })}
        </>
      )}

      {/* 等高线 - 批量渲染 */}
      {[...altLinesRef.current.entries()].map(([h, positions]) => {
        if (positions.length < 2) return null;
        return (
          <Entity key={`alt-${h}`}>
            <WallGraphics
              positions={positions}
              minimumHeights={new Array(positions.length).fill(h)}
              maximumHeights={new Array(positions.length).fill(h)}
              material={Color.RED.withAlpha(0.7)}
              granularity={CMath.toRadians(0.001)}
            />
          </Entity>
        );
      })}
    </>
  );
} 