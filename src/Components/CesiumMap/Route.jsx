import {useSelector} from "react-redux";
import {Entity, PointGraphics, PolylineGraphics} from "resium";
import {ArcType, Color} from "cesium";
import React, {useEffect} from "react";
import {toCarts} from "@/util/RouteCompute";

export default function Route(){
    const routes = useSelector(state => state.flight.routes)
    const shouldDisplay = useSelector(state=>state.flight.displayRouteList)
    const routeShown = useSelector(state=>state.flight.showRoute);
    return (
        <>
            {
                routeShown && shouldDisplay &&(
                    shouldDisplay.map(({ name, key: rowKey }) => {
                        const carts = toCarts(routes[name]);
                        return (
                            <React.Fragment key={name}>
                            <Entity key={`${name}-polyline`}>
                            <PolylineGraphics
                                arcType={ArcType.NONE}
                                positions={carts}
                                width={3}
                                material={Color.CYAN}
                                followSurface={false}     // 不贴地，航路常用
                            />
                        </Entity>
                                {
                            carts.map((pos,i)=>{
                            return (<Entity key={`${name}-pt-${i}`} position={pos}>
                                <PointGraphics pixelSize={3} color={Color.RED} />
                            </Entity>)
                            })
                            }
                            </React.Fragment>
                        )
                    }
                    )
                )
            }
            </>
    )
}
