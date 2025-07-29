import {useEffect, useRef} from "react";
import {CircleOutlineGeometry, ColorGeometryInstanceAttribute, GeometryInstance, Matrix4, Cartesian3, Color, Primitive, PerInstanceColorAppearance, Transforms} from "cesium";
import {JulianDate, Cartographic, Math as CMath} from "cesium";

export default function NoiseCirclesPrimitive({viewerRef, posProp, flightStartTime, radii=[500,1000,1500,2000]}){
    const primitiveRef = useRef();

    // 建立 Primitive
    useEffect(()=>{
        const viewer = viewerRef.current?.cesiumElement;
        if(!viewer || !posProp) return;
        // 创建实例集合
        const instances = radii.map((r,idx)=>{
            const geom = new CircleOutlineGeometry({
                center: Cartesian3.fromDegrees(0, 0, 0), // 使用赤道上的有效地面点，实际位置由 modelMatrix 决定
                radius: r,
                height: 0
            });
            return new GeometryInstance({
                geometry: geom,
                attributes:{
                    color: ColorGeometryInstanceAttribute.fromColor(Color.fromCssColorString("#FFA500").withAlpha(0.3/(idx+1)))
                }
            });
        });
        const prim = new Primitive({
            geometryInstances: instances,
            appearance: new PerInstanceColorAppearance({flat:true}),
            asynchronous: false
        });
       // console.log('[NoisePrimitive] add primitive for radii', radii);
        primitiveRef.current = viewer.scene.primitives.add(prim);

        return ()=>{
            if(primitiveRef.current && !primitiveRef.current.isDestroyed()){
                viewer.scene.primitives.remove(primitiveRef.current);
            }
        };
    },[viewerRef,posProp]);

    // onTick 更新位置
    useEffect(()=>{
        const viewer = viewerRef.current?.cesiumElement;
        if(!viewer || !posProp) return;
        const cb = (clock)=>{
            const t = clock.currentTime || flightStartTime;
            const cart = posProp.getValue(t);
            if(!cart){
                console.warn('[NoisePrimitive] no cart at time', clock.currentTime.secondsOfDay);
                return;
            }
            // 使用 ENU 坐标系保证圆面始终与地面切平
            const mat = Transforms.eastNorthUpToFixedFrame(cart, undefined, new Matrix4());
            if(!primitiveRef.current.modelMatrix) console.log('[NoisePrimitive] first update modelMatrix');
            if(primitiveRef.current) primitiveRef.current.modelMatrix = mat;
        };
        viewer.clock.onTick.addEventListener(cb);
        return ()=> viewer.clock.onTick.removeEventListener(cb);
    },[viewerRef,posProp,flightStartTime]);

    return null;
}
