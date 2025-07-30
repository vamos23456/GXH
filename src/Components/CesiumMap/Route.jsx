import {useSelector} from "react-redux";
import {Entity, PolylineGraphics, PointPrimitiveCollection} from "resium";
import {ArcType, Color, Cartesian3} from "cesium";
import React, {useEffect, useRef} from "react";
import {toCarts} from "@/util/RouteCompute";

export default function Route(){
    const routes = useSelector(state => state.flight.routes)
    const shouldDisplay = useSelector(state=>state.flight.displayRouteList)
    const routeShown = useSelector(state=>state.flight.showRoute);
    const viewerReady = useSelector(state=>state.cesium.viewerReady);
    
    // 使用Primitive集合来优化点的渲染
    const pointsCollectionRef = useRef(null);
    
    // 当路线数据改变时，更新点集合
    useEffect(() => {
        if (pointsCollectionRef.current?.cesiumElement && routeShown && shouldDisplay && shouldDisplay.length > 0) {
            const collection = pointsCollectionRef.current.cesiumElement;
            // 清除现有的点
            collection.removeAll();
            
            // 添加所有路线的点
            shouldDisplay.forEach(({ name }) => {
                if (routes[name] && Array.isArray(routes[name])) {
                    const carts = toCarts(routes[name]);
                    carts.forEach(pos => {
                        collection.add({
                            position: pos,
                            pixelSize: 3,
                            color: Color.RED,
                            outlineColor: Color.WHITE,
                            outlineWidth: 1
                        });
                    });
                }
            });
        }
    }, [routes, shouldDisplay, routeShown]);
    
    return (
        <>
            {/* 使用PointPrimitiveCollection优化点的渲染 */}
            {viewerReady && (
                <PointPrimitiveCollection ref={pointsCollectionRef} />
            )}
            
            {/* 保留折线的Entity渲染，因为折线数量较少 */}
            {
                routeShown && shouldDisplay &&(
                    shouldDisplay.map(({ name, key: rowKey }) => {
                        const carts = toCarts(routes[name]);
                        return (
                            <Entity key={`${name}-polyline`}>
                                <PolylineGraphics
                                    arcType={ArcType.NONE}
                                    positions={carts}
                                    width={3}
                                    material={Color.CYAN}
                                    followSurface={false}
                                />
                            </Entity>
                        )
                    })
                )
            }
        </>
    )
}