import React, {useEffect, useState} from "react"
import {CameraFlyTo, Viewer} from "resium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {Cartesian3} from "cesium";
import {useDispatch, useSelector} from "react-redux";
import {flyTo} from "../../store/cameraMovingSlice";

//Ion.defaultAccessToken = process.env.REACT_APP_CESIUM_TOKEN
export default function CesiumMap() {
    const target=useSelector(state=>state.camera.target);
    const dispatch = useDispatch();
    const [busy, setBusy] = useState(false);
    const [pending, setPending] = useState(null);       // 可选：排队

// ① 观测 target 变化
    useEffect(() => {
        if (!target) return;

        if (busy) {                    // 正在飞
            setPending(target);          // 先排队
        } else {
            setBusy(true);               // 标记“起飞中”
        }
    }, [target]);

// ② 飞行完成后，如果还有排队目标就继续
    const handleDone = () => {
        if (pending) {
            dispatch(flyTo(pending));  // 再触发下一次
            setPending(null);
        } else {
            setBusy(false);
        }
    };


  return (
    <div style={{height: "100%"}}>
      <Viewer
          timeline={false}
          animation={false}
          creditContainer={document.createElement("div")}
          baseLayerPicker={false}
          homeButton={false}
          sceneModePicker={false}
          geocoder={false}
          navigationHelpButton={false}
          fullscreenButton={false}
          style={{width: "100%",height:"100%"}}
      >
          <CameraFlyTo
              destination={Cartesian3.fromDegrees(target.lon,target.lat,target.height)}
              duration={1}
              onComplete={handleDone}
              onCancel={handleDone}
          ></CameraFlyTo>
      </Viewer>
    </div>
  )
}
