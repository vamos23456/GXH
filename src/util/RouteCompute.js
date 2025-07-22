import {
    Cartesian3,
    HeadingPitchRoll,
    JulianDate,
    Math as CMath,
    Matrix3,
    Quaternion,
    SampledPositionProperty,
    VelocityOrientationProperty,
    CallbackProperty, LagrangePolynomialApproximation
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
        interpolationAlgorithm: LagrangePolynomialApproximation
    });                                                       // :contentReference[oaicite:11]{index=11}


    for (let i = 0; i < route.length  ;++i){
        resPt.push(toCart(route[i]));
    }

    console.log(resPt);
    return {
        posProp,
        //orientProp: new VelocityOrientationProperty(posProp),
        resPt,
        stop: JulianDate.addSeconds(start, tAccum, new JulianDate())   // :contentReference[oaicite:12]{index=12}
    };
}


/**
 * velocity + 固定 15° 滚转
 * @param posProp SampledPositionProperty (已有)
 */
export function makeVelocityWithBank(posProp) {
    const velOrient   = new VelocityOrientationProperty(posProp);

    const scratchQuat = new Quaternion();
    const scratchAxis = new Cartesian3();
    const scratchHPR  = new HeadingPitchRoll();
    const scratchMat3 = new Matrix3();        // ← 临时旋转矩阵

    const MAX_BANK  = CMath.toRadians(50);
    const RATE_TH   = CMath.toRadians(0.2);   // 0.2 °/s 判定在转弯
    const SMOOTH_K  = 0.12;

    let prevTime, prevHeading = 0, prevBank = 0;

    return new CallbackProperty((time, result) => {

        // ① 基准姿态（机头沿速度向量）
        const qBase = velOrient.getValue(time, scratchQuat);
        if (!qBase) return result;

        // ② 当前航向，算转弯速率
        HeadingPitchRoll.fromQuaternion(qBase, scratchHPR);
        const heading = scratchHPR.heading;

        let targetBank = 0;
        if (prevTime) {
            const dt = JulianDate.secondsDifference(time, prevTime);
            const dH = CMath.negativePiToPi(heading - prevHeading);
            const rate = Math.abs(dH) / dt;      // rad/s

            if (rate > RATE_TH) {
                targetBank = dH > 0 ?  MAX_BANK : -MAX_BANK; // 右/左转
            }
        }

        // ③ 平滑插值 bank 角
        const bank = CMath.lerp(prevBank, targetBank, SMOOTH_K);

        prevTime    = time;
        prevHeading = heading;
        prevBank    = bank;

        if (Math.abs(bank) < 1e-6) {
            return Quaternion.clone(qBase, result || new Quaternion());
        }

        // ④ 机体前向轴 = qBase ⋅ (1,0,0)
        Matrix3.fromQuaternion(qBase, scratchMat3);                 // :contentReference[oaicite:0]{index=0}
        Matrix3.multiplyByVector(scratchMat3, Cartesian3.UNIT_X, scratchAxis); // :contentReference[oaicite:1]{index=1}
        Cartesian3.normalize(scratchAxis, scratchAxis);

        // ⑤ 在前向轴上加滚转，再叠乘
        const qBank = Quaternion.fromAxisAngle(scratchAxis, bank);
        return Quaternion.multiply(qBank, qBase, result || new Quaternion());

    }, false); // 每帧重算
}
