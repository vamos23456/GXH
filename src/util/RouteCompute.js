import {
    Cartesian3,
    Matrix3,
    Quaternion,
    SampledPositionProperty,
    JulianDate,
    Math as CesiumMath,
    Cartographic,
    HeadingPitchRoll,
    SampledProperty,
    EllipsoidGeodesic,
    Transforms, VelocityOrientationProperty,
} from "cesium";

/**
 * 根据路线点与速度生成 SampledPositionProperty （3 km 转弯圆弧版）
 * @param {Array<{Lon:number,Lat:number,Alt?:number}>} route
 * @param {JulianDate} start
 * @param {number} speedMps                      默认 250 m/s
 * @returns {{posProp:SampledPositionProperty, points:Array<Cartesian3>, stop:JulianDate}}
 */
export function buildRouteSamples(route, start, speedMps = 250) {
    const R = 3_000;          // 圆弧半径 (m)
    const ARC_SEGS = 36;      // 细分段数
    const posProp = new SampledPositionProperty();
    const points = [];
    const resPt = [];
    let tAccum = 0;

    // helper
    const toCart = ({ Lon, Lat, Alt = 0 }) =>
        Cartesian3.fromDegrees(Lon, Lat, Alt);
    /**
     * Append a Cartesian point and time stamp
     */
    function pushPoint(cart) {
        points.push(cart);
        posProp.addSample(
            JulianDate.addSeconds(start, tAccum, new JulianDate()),
            cart
        );
    }

    /**
     * Add straight‐line segment with timing
     */
    function addSegment(pA, pB) {
        const dist = Cartesian3.distance(pA, pB);           // :contentReference[oaicite:7]{index=7}
        if (dist === 0) return;
        tAccum += dist / speedMps;
        pushPoint(pB);
    }

    // ── walk through waypoints ───────────────────────────────────────────────
    let prev = toCart(route[0]);
    pushPoint(prev);


    for (let i = 1; i < route.length - 1; ++i) {

        const O = toCart(route[i]);          // pivot
        const next = toCart(route[i + 1]);

        // vectors OA, OB
        const a = Cartesian3.subtract(prev, O, new Cartesian3());
        const b = Cartesian3.subtract(next, O, new Cartesian3());
        const na = Cartesian3.magnitude(a);
        const nb = Cartesian3.magnitude(b);

        // reject zero‐length or collinear
        const cross = Cartesian3.cross(a, b, new Cartesian3());
        if (
            na === 0 ||
            nb === 0 ||
            Cartesian3.magnitude(cross) < 1e-8
        ) {
            addSegment(prev, O);       // keep the corner
            prev = O;
            continue;
        }

        // angle θ
        const theta = Math.acos(
            Cartesian3.dot(a, b) / (na * nb)
        );
        if (theta <= Math.PI / 2) {   // ⩽ 90° → no exterior arc
            addSegment(prev, O);
            prev = O;
            continue;
        }

        // min leg length test
        const minLeg = R / Math.tan(theta / 2);           // :contentReference[oaicite:8]{index=8}
        if (na < minLeg || nb < minLeg) {
            addSegment(prev, O);
            prev = O;
            continue;
        }

        // unit directions
        const a_u = Cartesian3.multiplyByScalar(a, 1 / na, new Cartesian3());
        const b_u = Cartesian3.multiplyByScalar(b, 1 / nb, new Cartesian3());

        // centre C
        const bis = Cartesian3.add(a_u, b_u, new Cartesian3());
        Cartesian3.normalize(bis, bis);
        const C = Cartesian3.add(
            O,
            Cartesian3.multiplyByScalar(bis, R / Math.sin(theta / 2), new Cartesian3()),
            new Cartesian3()
        );                                                   // :contentReference[oaicite:9]{index=9}

        // tangent points
        const TA = Cartesian3.add(
            O,
            Cartesian3.multiplyByScalar(a_u, minLeg, new Cartesian3()),
            new Cartesian3()
        );
        const TB = Cartesian3.add(
            O,
            Cartesian3.multiplyByScalar(b_u, minLeg, new Cartesian3()),
            new Cartesian3()
        );

        // ── build arc TA → TB ───────────────────────────────────────────────
        const v1 = Cartesian3.subtract(TA, C, new Cartesian3());
        const v2 = Cartesian3.subtract(TB, C, new Cartesian3());
        const angle = Math.acos(
            Cartesian3.dot(
                Cartesian3.normalize(v1, new Cartesian3()),
                Cartesian3.normalize(v2, new Cartesian3())
            )
        );
        const normal = Cartesian3.cross(v1, v2, new Cartesian3());
        Cartesian3.normalize(normal, normal);

        // replace straight leg prev→O with prev→TA, then arc, then TB→…
        addSegment(prev, TA);

        for (let s = 1; s < ARC_SEGS; ++s) {
            const frac = s / ARC_SEGS;
            const q = Quaternion.fromAxisAngle(normal, angle * frac);           // :contentReference[oaicite:10]{index=10}
            const rot = Matrix3.fromQuaternion(q);
            const p = Matrix3.multiplyByVector(rot, v1, new Cartesian3());
            const arcPt = Cartesian3.add(C, p, new Cartesian3());
            addSegment(points.at(-1), arcPt);     // time between successive arc pts
        }

        addSegment(points.at(-1), TB);
        prev = TB;
    }

    // last straight segment
    const last = toCart(route.at(-1));
    addSegment(prev, last);

    // interpolation for smoother VelocityOrientationProperty
    posProp.setInterpolationOptions({
        interpolationDegree: 2,
        interpolationAlgorithm: CesiumMath.LAGRANGE_POLYNOMIAL_APPROXIMATION
    });                                                       // :contentReference[oaicite:11]{index=11}


    for (let i = 0; i < route.length  ;++i){
        resPt.push(toCart(route[i]));
    }

    console.log(resPt);
    return {
        posProp,
        orientProp: new VelocityOrientationProperty(posProp),
        resPt,
        stop: JulianDate.addSeconds(start, tAccum, new JulianDate())   // :contentReference[oaicite:12]{index=12}
    };
}


// ─────────────────────────────────────────────────────────────
// ① 独立函数：根据路径点生成“固定 15°”滚转的 SampledProperty<Quaternion>
/**
 * @param {Cartesian3[]} pts             路径采样点（ECEF）
 * @param {JulianDate}   start           第一点对应的时间
 * @param {number}       speedMps        估算空速 (m/s) – 用于计算采样时间间隔
 * @param {number}       bankDeg         固定滚转角，默认 15°
 * @param {number}       minDeltaDeg     航向差阈值，小于视作直飞
 * @returns {SampledProperty<Quaternion>}
 */
export function buildFixedBankOrientation(
    pts,
    start,
    speedMps = 250,
    bankDeg = 15,
    minDeltaDeg = 1
) {
    const orientProp = new VelocityOrientationProperty();
    if (pts.length < 2) return orientProp;

    const bankRad      = CesiumMath.toRadians(bankDeg);
    const minDeltaRad  = CesiumMath.toRadians(minDeltaDeg);
    let prevHd         = undefined;
    let cursorTime     = JulianDate.clone(start);

    // 逐段计算 heading / pitch / roll → quaternion
    for (let i = 0; i < pts.length - 1; ++i) {
        const pA   = pts[i];
        const pB   = pts[i + 1];

        // ---------- Heading (方位角) ----------
        const geo  = new EllipsoidGeodesic(
            Cartographic.fromCartesian(pA),
            Cartographic.fromCartesian(pB)
        );
        let hd = geo.startHeading;                     // (-π, π]

        // ---------- Pitch (俯仰角) ----------
        const horizDist = geo.surfaceDistance;         // 地表水平距离
        const vertDiff  = Cartesian3.magnitude(pB) - Cartesian3.magnitude(pA);
        const pitch     = Math.atan2(vertDiff, horizDist); // 上坡为正

        // ---------- Roll (滚转角) ----------
        let roll = 0;
        if (prevHd !== undefined) {
            const dH = CesiumMath.negativePiToPi(hd - prevHd);
            if (Math.abs(dH) >= minDeltaRad) {
                roll = dH > 0 ? +bankRad : -bankRad;   // 右转 / 左转
            }
        }
        prevHd = hd;

        // ---------- Quaternion ----------
        const quat = Transforms.headingPitchRollQuaternion(
            pA,
            new HeadingPitchRoll(hd, pitch, roll)
        );
        orientProp.addSample(cursorTime, quat);

        // ---------- 时间推进 ----------
        const segLen = Cartesian3.distance(pA, pB);
        cursorTime   = JulianDate.addSeconds(cursorTime, segLen / speedMps, new JulianDate());
    }

    // 为最后一点补一个无滚转样本，避免尾部倾斜
    const lastQuat = Transforms.headingPitchRollQuaternion(
        pts.at(-1),
        new HeadingPitchRoll(prevHd ?? 0, 0, 0)
    );
    orientProp.addSample(cursorTime, lastQuat);

    orientProp.setInterpolationOptions({
        interpolationDegree: 1,
        interpolationAlgorithm: CesiumMath.LAGRANGE_POLYNOMIAL_APPROXIMATION,
    });

    return orientProp;
}
// ─────────────────────────────────────────────────────────────
