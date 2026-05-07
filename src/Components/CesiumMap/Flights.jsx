import {Entity, ModelGraphics, PathGraphics} from "resium";
import FlownWall from "@/Components/CesiumMap/FlownWall";
import {Color} from "cesium";
import React, {useEffect, useState, useRef} from "react";
import {
    buildRouteSamplesFromSerialized,
    makeVelocityWithBank
} from "@/util/RouteCompute";
import {useSelector} from "react-redux";
import {getRouteComputedSamples} from "@/services/algorithmService";

// 缓存计算结果
const routeCache = new Map();

export default function Flights({flightStartTime, planeRef, viewerRef, registerEntity=()=>{}}){
    const routes = useSelector(state=>state.flight.routes);
    const flights = useSelector(state=>state.flight.flights);
    const wallVisible = useSelector(state=>state.flight.wallVisible);

    const [flightProps, setFlightProps] = useState({});
    const processingRef = useRef(new Set());

    useEffect(() => {
        let cancelled = false;

        const buildAllFlightProps = async () => {
            const result = {};
            const promises = [];

            for (const flight of flights) {
                const routeKey = flight.route.endsWith('.csv') ? flight.route : `${flight.route}.csv`;
                const routePoints = routes[routeKey];
                if (!routePoints || !routePoints.length) continue;

                // 生成缓存键
                const cacheKey = `${routeKey}_${routePoints.length}_${routePoints[0].Lon}_${routePoints[0].Lat}`;
                
                // 检查缓存
                if (routeCache.has(cacheKey)) {
                    const cached = routeCache.get(cacheKey);
                    const posProp = buildRouteSamplesFromSerialized(cached, flightStartTime).posProp;
                    const orientProp = makeVelocityWithBank(posProp);
                    result[flight.name] = { posProp, orientProp };
                    continue;
                }

                // 避免重复处理
                if (processingRef.current.has(cacheKey)) continue;
                processingRef.current.add(cacheKey);

                const promise = getRouteComputedSamples(routePoints, 200) // 减少采样点数量
                    .then(computed => {
                        if (!computed?.samples?.length) {
                            console.error('[Flights] python route compute returned empty samples for', flight.name);
                            return null;
                        }
                        // 缓存计算结果
                        routeCache.set(cacheKey, computed.samples);
                        return computed.samples;
                    })
                    .catch(error => {
                        console.error('[Flights] python route compute failed for', flight.name, error);
                        return null;
                    })
                    .finally(() => {
                        processingRef.current.delete(cacheKey);
                    });

                promises.push(promise.then(samples => {
                    if (!samples || cancelled) return;
                    const posProp = buildRouteSamplesFromSerialized(samples, flightStartTime).posProp;
                    const orientProp = makeVelocityWithBank(posProp);
                    result[flight.name] = { posProp, orientProp };
                }));
            }

            // 等待所有计算完成
            await Promise.all(promises);

            if (!cancelled) {
                setFlightProps(result);
            }
        };

        buildAllFlightProps();
        return () => {
            cancelled = true;
            processingRef.current.clear();
        };
    }, [flights, routes, flightStartTime]);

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
