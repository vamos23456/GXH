import {Entity, ModelGraphics, PathGraphics} from "resium";
import NoiseCirclesPrimitive from "@/Components/CesiumMap/NoiseCirclesPrimitive";
import FlownWall from "@/Components/CesiumMap/FlownWall";
import {Color} from "cesium";
import React, {useMemo} from "react";
import {buildRouteSamples, makeVelocityWithBank} from "@/util/RouteCompute";
import {useSelector} from "react-redux";

export default function Flights({flightStartTime, planeRef, viewerRef, registerEntity=()=>{}}){
    const routes = useSelector(state=>state.flight.routes);
    const flights = useSelector(state=>state.flight.flights);
    const noiseVisible = useSelector(state=>state.flight.noiseVisible);
    const wallVisible = useSelector(state=>state.flight.wallVisible);

    // 对每个航班 memoize 其路径数据
    const flightProps = useMemo(()=>{
        const result = {};
        flights.forEach(f=>{
            const routeKey = f.route.endsWith('.csv') ? f.route : `${f.route}.csv`;
            const routePoints = routes[routeKey];
            console.log('[flightProps] flight', f.name, 'routeKey', routeKey, 'points', routePoints?.length);
            if(routePoints && routePoints.length){
                const {posProp, stop} = buildRouteSamples(routePoints, flightStartTime, 250);
                const orientProp = makeVelocityWithBank(posProp);
                result[f.name] = {posProp, orientProp};
            }
        });
        return result;
    },[flights, routes, flightStartTime]);

    const viewerReady = !!viewerRef.current?.cesiumElement;
    //console.log('[Flights] viewerReady', viewerReady, 'noiseVisible', noiseVisible, 'flights', flights.map(f=>f.name));

    if(!flights.length) return null;

    return (
        <>
            {flights.map((f,idx)=>{
                const props = flightProps[f.name];
                if(!props){
                    console.warn('[Flights] skip', f.name, 'no props');
                    return null;
                }
                const routeKey = f.route.endsWith('.csv') ? f.route : `${f.route}.csv`;
                return (
                    <React.Fragment key={f.name}>
                    <Entity
                        id={f.name}
                        ref={el=>{
                            if(idx===0) planeRef.current = el?.cesiumElement;
                            registerEntity(f.name, el?.cesiumElement);
                        }}
                        position={props.posProp}
                        orientation={props.orientProp}
                    >
                        <PathGraphics
                            width={3}
                            material={Color.ORANGE}
                            leadTime={0}
                            trailTime={Number.POSITIVE_INFINITY}
                        />

                        <ModelGraphics
                            uri={`${process.env.PUBLIC_URL || ""}/data/model/Cesium_Air.glb`}
                            clampAnimations={true}
                            scale={0.05}
                        />
                    </Entity>
                    {/* {noiseVisible && viewerReady && (
                    <NoiseCirclesPrimitive
                        viewerRef={viewerRef}
                        posProp={props.posProp}
                        flightStartTime={flightStartTime}
                    />)} */}
                    {/* 已飞航迹墙 */}
                    {viewerReady && wallVisible && (
                        <FlownWall
                            viewerRef={viewerRef}
                            posProp={props.posProp}
                            flightStartTime={flightStartTime}
                            flightName={f.name}
                        />
                    )}
                    </React.Fragment>
                )
            })}
        </>
    )
}
