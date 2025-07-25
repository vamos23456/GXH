import {Entity, ModelGraphics, PathGraphics} from "resium";
import {Color} from "cesium";
import React, {useMemo} from "react";
import {buildRouteSamples, makeVelocityWithBank} from "@/util/RouteCompute";
import {useSelector} from "react-redux";


export default function Flights({flightStartTime, routes, flights=[]}){
    const flightRoute = useSelector(state => state.flight.routes);


    const { posProp ,resPt:points, stop: flightStopTime } = useMemo(() => {
        if (!Array.isArray(flightRoute) || flightRoute.length === 0) return {};
        setShouldMoveCamera(true);
        return buildRouteSamples(flightRoute, flightStartTime, 250);
    }, [flightRoute, flightStartTime]);

    //生成姿态数据
    const orientProp = useMemo(() => {
        if (!posProp) return undefined;
        return makeVelocityWithBank(posProp);   // ← 用上面这个
    }, [posProp]);

    function getPositionProp(route=""){

    }
    function getOrientationProp(route){

    }

    return(
        flights.map(each=>{
            return (
                <Entity
               // id=each.name
                position={getPositionProp(each.route)}
                orientation={orientProp}
            >
                <PathGraphics
                    width={3}
                    material={Color.ORANGE}
                    leadTime={0}
                    trailTime={Number.POSITIVE_INFINITY}
                />

                {/*<PointGraphics pixelSize={100} color={Color.RED} />*/}
                <ModelGraphics
                    //uri={`${process.env.PUBLIC_URL || ""}/data/model/Cesium_Air.glb`}
                    uri={model}
                    clampAnimations={true}
                    scale={0.05}
                >
                </ModelGraphics>
            </Entity>
            )
        })

    )
}
