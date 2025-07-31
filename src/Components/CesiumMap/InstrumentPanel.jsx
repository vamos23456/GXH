import React, { useEffect, useRef, useState } from "react";
import { Cartographic, JulianDate, Cartesian3, HeadingPitchRoll, Math as CMath, Matrix3, Matrix4, Quaternion, Transforms } from "cesium";

export default function InstrumentPanel({ viewerRef, trackedEntity }) {
  const [info, setInfo] = useState({
    speed: 0, // km/h
    altitude: 0, // m
    heading: 0, // deg
    pitch: 0, // deg
    roll: 0, // deg
    cameraDistance: 0, // m
    zoomFactor: 1.0 // 当前缩放因子
  });

  const prevPosRef = useRef(null);
  const infoRef = useRef(info);

  useEffect(() => {
    const viewer = viewerRef.current?.cesiumElement;
    if (!viewer) return;

    function updateInfo(clock) {
      if (!trackedEntity || !trackedEntity.position) return;

      const time = clock.currentTime;
      const position = trackedEntity.position.getValue(time);
      if (!position) return;

      // Altitude
      const carto = Cartographic.fromCartesian(position);
      const altitude = carto.height || 0;

      // Heading / Pitch / Roll (相对于局部 ENU 坐标系)
      let heading = infoRef.current.heading,
        pitch = infoRef.current.pitch,
        roll = infoRef.current.roll;

      if (trackedEntity.orientation) {
        const orientation = trackedEntity.orientation.getValue(time);
        if (orientation) {
          // body->fixed rotation matrix
          const bodyRot = Matrix3.fromQuaternion(orientation, new Matrix3());

          // fixed->ENU rotation matrix at current position
          const enuTf = Transforms.eastNorthUpToFixedFrame(position);
          const enuRot = Matrix4.getMatrix3(enuTf, new Matrix3());

          // body -> ENU : R_local = enuRot^T * bodyRot
          const enuRotInv = Matrix3.transpose(enuRot, new Matrix3());
          const localRot = Matrix3.multiply(enuRotInv, bodyRot, new Matrix3());

          const localQuat = Quaternion.fromRotationMatrix(localRot);
          const hpr = HeadingPitchRoll.fromQuaternion(localQuat);

          let headingDegNew = CMath.toDegrees(hpr.heading);
          // 归一化到 0~360
          headingDegNew = (headingDegNew % 360 + 360) % 360;

          // 对 heading 做简单滤波，避免 359→0 跳变
          const diff = Math.abs(headingDegNew - infoRef.current.heading);
          if (diff > 180) {
            // 跨越 0°/360°，直接取新值
            heading = headingDegNew;
          } else {
            heading = 0.6 * infoRef.current.heading + 0.4 * headingDegNew;
          }

          const pitchDegNew = CMath.toDegrees(hpr.pitch);
          const rollDegNew = CMath.toDegrees(CMath.negativePiToPi(hpr.roll));

          // 低通滤波
          pitch = 0.7 * infoRef.current.pitch + 0.3 * pitchDegNew;
          roll = 0.7 * infoRef.current.roll + 0.3 * rollDegNew;
        }
      }

      // Speed: 取当前时刻与1秒前的位置差，避免抖动
      const pastTime = JulianDate.addSeconds(time, -1, new JulianDate());
      const pastPos = trackedEntity.position.getValue(pastTime);
      let speed = infoRef.current.speed;
      if (pastPos) {
        const dist = Cartesian3.distance(position, pastPos); // meters in 1s
        speed = dist * 3.6; // km/h
        // 简单一阶低通滤波，平滑读数
        speed = 0.7 * infoRef.current.speed + 0.3 * speed;
      }

      // Camera distance and zoom factor
      let cameraDistance = infoRef.current.cameraDistance;
      let zoomFactor = infoRef.current.zoomFactor;
      
      if (viewer && viewer.camera && position) {
        const cameraPosition = viewer.camera.position;
        cameraDistance = Cartesian3.distance(cameraPosition, position);
        
        // 获取当前缩放因子
        const controller = viewer.scene.screenSpaceCameraController;
        zoomFactor = controller.zoomFactor || 1.0;
      }

      const newInfo = { speed, altitude, heading, pitch, roll, cameraDistance, zoomFactor };
      infoRef.current = newInfo;
      setInfo(newInfo);
    }

    viewer.clock.onTick.addEventListener(updateInfo);
    return () => {
      viewer.clock.onTick.removeEventListener(updateInfo);
    };
  }, [viewerRef, trackedEntity]);

  // 根据角度返回方位
  const getCompass = (deg) => {
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "N"];
    const idx = Math.round(((deg % 360) + 360) % 360 / 45);
    return dirs[idx];
  };

  // 将航向度数映射到 0-90° + 方位 (E/S/W/N)
  const getHeadingText = (deg) => {
    const d = ((deg % 360) + 360) % 360;
    let val, dir;
    if (d < 90) {
      val = d;
      dir = "E";
    } else if (d < 180) {
      val = d - 90;
      dir = "S";
    } else if (d < 270) {
      val = d - 180;
      dir = "W";
    } else {
      val = d - 270;
      dir = "N";
    }
    return `${val.toFixed(0)}° ${dir}`;
  };

  // Display panel
  const panelStyle = {
    position: "absolute",
    right: 10,
    top: 10,
    zIndex: 2000,
    background: "rgba(0,0,0,0.6)",
    color: "#0f0",
    padding: "8px 12px",
    fontFamily: "monospace",
    fontSize: "12px",
    borderRadius: "4px",
    minWidth: "140px",
    pointerEvents: "none"
  };

  return (
    <div style={panelStyle}>
      <div>SPD: {info.speed.toFixed(1)} km/h</div>
      <div>ALT: {info.altitude.toFixed(0)} m</div>
      <div>HDG: {getHeadingText(info.heading)} ({getCompass(info.heading)})</div>
      <div>PCH: {info.pitch.toFixed(1)}°</div>
      <div>RLL: {info.roll.toFixed(1)}°</div>
      <div style={{borderTop: '1px solid rgba(0,255,0,0.3)', marginTop: '4px', paddingTop: '4px'}}>
        <div>CAM: {info.cameraDistance < 1000 ? 
          `${info.cameraDistance.toFixed(0)}m` : 
          `${(info.cameraDistance/1000).toFixed(1)}km`}</div>
        <div>ZOOM: {info.zoomFactor.toFixed(2)}x</div>
      </div>
    </div>
  );
} 