import {
    Cartesian3,
    JulianDate,
    SampledPositionProperty
} from "cesium";

/**
 * 根据路线点与速度生成 SampledPositionProperty
 * @param {Array<{Lon:number,Lat:number,Alt?:number}>} route  路线点数组
 * @param {JulianDate} start                                开始时间
 * @param {number} speedMps                                 速度 (米/秒)，默认 250
 * @returns {{posProp:SampledPositionProperty, points:Array<Cartesian3>, stop:JulianDate}}
 */
export function buildRouteSamples(route, start, speedMps = 250) {
    const posProp = new SampledPositionProperty();
    const points = [];
    let tAccum = 0;

    for (let i = 0; i < route.length; i++) {
        const { Lon, Lat, Alt = 0 } = route[i];
        const cart = Cartesian3.fromDegrees(Lon, Lat, Alt);
        points.push(cart);

        // 当前点采样
        posProp.addSample(
            JulianDate.addSeconds(start, tAccum, new JulianDate()),
            cart
        );

        // 计算“当前→下一点”所需时间
        if (i < route.length - 1) {
            const next = route[i + 1];
            const nextCart = Cartesian3.fromDegrees(
                next.Lon,
                next.Lat,
                next.Alt ?? 0
            );
            const dist = Cartesian3.distance(cart, nextCart);      // 直线距离，单位米 :contentReference[oaicite:0]{index=0}
            const dt = dist / speedMps;                            // 秒 = 距离 / 速度
            tAccum += dt;
        }
    }

    return {
        posProp,
        points,
        stop: JulianDate.addSeconds(start, tAccum, new JulianDate())
    };
}
