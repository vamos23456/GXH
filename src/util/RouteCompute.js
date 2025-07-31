import {
    Cartesian3,
    HeadingPitchRoll,
    JulianDate,
    Math as CMath,
    Matrix3,
    Quaternion,
    SampledPositionProperty,
    VelocityOrientationProperty,
    CallbackProperty,
    HermitePolynomialApproximation,
    LinearApproximation,
    CompositePositionProperty,
    TimeInterval
} from "cesium";
import * as Cesium from "cesium";


export function toCarts(rawPoints=[]){
    const result = [];
    rawPoints.forEach((value,key)=>{
        result.push(Cartesian3.fromDegrees(value.Lon,value.Lat,value.Alt))
    })
    return result;
}

/**
 * 根据路线点与速度生成 SampledPositionProperty
 * - 直线段: LinearApproximation，严格贴合
 * - 圆弧段: Hermite + 切向速度，转弯顺滑不overshoot
 *
 * @param {Array<{Lon:number,Lat:number,Alt?:number}>} route
 * @param {JulianDate} start
 * @param {number} speedMps
 * @returns {{posProp:SampledPositionProperty, resPt:Cartesian3[], stop:JulianDate}}
 */
export function buildRouteSamples(route, start, speedMps = 250) {
    const R = 3000;
    const ARC_SEGS = 36;

    const toCart = ({ Lon, Lat, Alt = 0 }) => Cartesian3.fromDegrees(Lon, Lat, Alt);

    /** @type {{times:JulianDate[], poss:Cartesian3[], type:'line'|'arc'}[]} */
    const segments = [];
    let curTimes = [];
    let curPoss = [];
    let curType = "line";

    const resPt = [];
    let tAccum = 0;

    const newTime = (off) => JulianDate.addSeconds(start, off, new JulianDate());

    function push(tp, pos) {
        curTimes.push(tp);
        curPoss.push(pos);
    }
    function finalize(type) {
        if (curTimes.length > 1) segments.push({ times: curTimes, poss: curPoss, type });
        curTimes = [];
        curPoss = [];
        curType = type;
    }
    function addSample(type, tp, pos) {
        if (type !== curType && curTimes.length) finalize(curType);
        curType = type;
        push(tp, pos);
    }
    function addLeg(type, pA, pB, speed) {
        // 如果段类型变化，先采样起点，保证至少有两个样本
        if (type !== curType) {
            // tAccum 此时是上一段的结束时刻
            addSample(type, newTime(tAccum), pA);
        }
        const dist = Cartesian3.distance(pA, pB);
        if (dist === 0) return;
        tAccum += dist / speed;
        addSample(type, newTime(tAccum), pB);
    }

    // init
    let prev = toCart(route[0]);
    addSample("line", newTime(0), prev);
    resPt.push(prev);

    for (let i = 1; i < route.length - 1; i++) {
        const O = toCart(route[i]);
        const next = toCart(route[i + 1]);
        resPt.push(O);

        const a = Cartesian3.subtract(prev, O, new Cartesian3());
        const b = Cartesian3.subtract(next, O, new Cartesian3());
        const na = Cartesian3.magnitude(a);
        const nb = Cartesian3.magnitude(b);
        const cross = Cartesian3.cross(a, b, new Cartesian3());

        if (na === 0 || nb === 0 || Cartesian3.magnitude(cross) < 1e-8) {
            addLeg("line", prev, O, speedMps);
            prev = O;
            continue;
        }

        const theta = Math.acos(Cartesian3.dot(a, b) / (na * nb));
        if (theta <= Math.PI / 2) {
            addLeg("line", prev, O, speedMps);
            prev = O;
            continue;
        }

        const minLeg = R / Math.tan(theta / 2);
        if (na < minLeg || nb < minLeg) {
            addLeg("line", prev, O, speedMps);
            prev = O;
            continue;
        }

        // geometry for arc
        const a_u = Cartesian3.multiplyByScalar(a, 1 / na, new Cartesian3());
        const b_u = Cartesian3.multiplyByScalar(b, 1 / nb, new Cartesian3());
        const bis = Cartesian3.add(a_u, b_u, new Cartesian3());
        Cartesian3.normalize(bis, bis);

        const C = Cartesian3.add(
            O,
            Cartesian3.multiplyByScalar(bis, R / Math.sin(theta / 2), new Cartesian3()),
            new Cartesian3()
        );
        const TA = Cartesian3.add(O, Cartesian3.multiplyByScalar(a_u, minLeg, new Cartesian3()), new Cartesian3());
        const TB = Cartesian3.add(O, Cartesian3.multiplyByScalar(b_u, minLeg, new Cartesian3()), new Cartesian3());

        // prev -> TA (line)
        addLeg("line", prev, TA, speedMps);

        // Arc segment
        const v1 = Cartesian3.subtract(TA, C, new Cartesian3());
        const v2 = Cartesian3.subtract(TB, C, new Cartesian3());
        const angle = Math.acos(
            Cartesian3.dot(Cartesian3.normalize(v1, new Cartesian3()), Cartesian3.normalize(v2, new Cartesian3()))
        );
        const normal = Cartesian3.cross(v1, v2, new Cartesian3());
        Cartesian3.normalize(normal, normal);

        finalize("line");
        addSample("arc", newTime(tAccum), TA);

        for (let s = 1; s < ARC_SEGS; s++) {
            const frac = s / ARC_SEGS;
            const q = Quaternion.fromAxisAngle(normal, angle * frac);
            const rot = Matrix3.fromQuaternion(q);
            const p = Matrix3.multiplyByVector(rot, v1, new Cartesian3());
            const arcPt = Cartesian3.add(C, p, new Cartesian3());
            const dist = Cartesian3.distance(curPoss.at(-1), arcPt);
            tAccum += dist / speedMps;
            addSample("arc", newTime(tAccum), arcPt);
        }

        const distLast = Cartesian3.distance(curPoss.at(-1), TB);
        tAccum += distLast / speedMps;
        addSample("arc", newTime(tAccum), TB);
        finalize("arc");

        prev = TB;
    }

    // last leg
    const last = toCart(route.at(-1));
    resPt.push(last);
    addLeg("line", prev, last, speedMps);
    finalize(curType);

    // build composite
    const composite = new CompositePositionProperty();
    segments.forEach((seg) => {
        const prop = seg.type === "arc" ? buildHermiteWithVelocity(seg.times, seg.poss) : buildLinear(seg.times, seg.poss);
        composite.intervals.addInterval(
            new TimeInterval({
                start: seg.times[0],
                stop: seg.times.at(-1),
                data: prop
            })
        );
    });

    return {
        posProp: composite,
        resPt,
        stop: segments.at(-1).times.at(-1)
    };
}

// ---------- helpers ----------

function buildLinear(times, poss) {
    const p = new SampledPositionProperty();
    for (let i = 0; i < times.length; i++) p.addSample(times[i], poss[i]);
    p.setInterpolationOptions({
        interpolationAlgorithm: LinearApproximation,
        interpolationDegree: 1
    });
    return p;
}

function buildHermiteWithVelocity(times, poss) {
    const n = times.length;
    const vels = new Array(n);
    const sec = (t1, t2) => Cesium.JulianDate.secondsDifference(t2, t1);
    const nominal = estimateNominalSpeed(times, poss);
    const MAX_V_SCALE = 1.25;

    for (let i = 0; i < n; i++) {
        // raw speed magnitude
        let vRaw;
        if (i === 0) {
            const dt = sec(times[i], times[i + 1]);
            vRaw = Cartesian3.subtract(poss[i + 1], poss[i], new Cartesian3());
            Cartesian3.divideByScalar(vRaw, dt, vRaw);
        } else if (i === n - 1) {
            const dt = sec(times[i - 1], times[i]);
            vRaw = Cartesian3.subtract(poss[i], poss[i - 1], new Cartesian3());
            Cartesian3.divideByScalar(vRaw, dt, vRaw);
        } else {
            const dt = sec(times[i - 1], times[i + 1]);
            vRaw = Cartesian3.subtract(poss[i + 1], poss[i - 1], new Cartesian3());
            Cartesian3.divideByScalar(vRaw, dt, vRaw);
        }
        let mag = Math.min(Cartesian3.magnitude(vRaw), nominal * MAX_V_SCALE);

        // tangent direction
        const dirF =
            i === n - 1
                ? Cartesian3.subtract(poss[i], poss[i - 1], new Cartesian3())
                : Cartesian3.subtract(poss[i + 1], poss[i], new Cartesian3());
        const dirB =
            i === 0
                ? Cartesian3.subtract(poss[i + 1], poss[i], new Cartesian3())
                : Cartesian3.subtract(poss[i], poss[i - 1], new Cartesian3());
        Cartesian3.normalize(dirF, dirF);
        Cartesian3.normalize(dirB, dirB);
        const dirAvg = Cartesian3.add(dirF, dirB, new Cartesian3());
        if (Cartesian3.magnitude(dirAvg) < 1e-6) Cartesian3.clone(dirF, dirAvg);
        Cartesian3.normalize(dirAvg, dirAvg);

        vels[i] = Cartesian3.multiplyByScalar(dirAvg, mag, new Cartesian3());
    }

    smoothVelocities(vels);

    const p = new SampledPositionProperty();
    for (let i = 0; i < n; i++) p.addSample(times[i], poss[i], { velocity: vels[i] });
    p.setInterpolationOptions({
        interpolationAlgorithm: HermitePolynomialApproximation,
        interpolationDegree: 2
    });
    return p;
}

function estimateNominalSpeed(times, positions) {
    let dist = 0,
        dt = 0;
    for (let i = 1; i < times.length; i++) {
        dist += Cartesian3.distance(positions[i - 1], positions[i]);
        dt += Cesium.JulianDate.secondsDifference(times[i], times[i - 1]);
    }
    return dist / dt;
}

function smoothVelocities(vs) {
    for (let i = 1; i < vs.length - 1; i++) {
        const a = vs[i - 1],
            b = vs[i],
            c = vs[i + 1];
        const tmp = new Cartesian3();
        Cartesian3.add(a, c, tmp);
        Cartesian3.add(tmp, b, tmp);
        Cartesian3.multiplyByScalar(tmp, 1 / 3, vs[i]);
    }
}

/* =======================  bank with velocity helper  ======================= */

/**
 * 给实体自动叠加“提前压弯 / 提前拉平”的滚转动画
 * @param {SampledPositionProperty} posProp
 * @returns {CallbackProperty}
 */
export function makeVelocityWithBank(posProp) {
    const velOrient = new VelocityOrientationProperty(posProp);

    const qScratch = new Quaternion();
    const hprScratch = new HeadingPitchRoll();
    const matScratch = new Matrix3();
    const axisScratch = new Cartesian3();

    const MAX_BANK = CMath.toRadians(25);
    const LOOK_DT = 3;
    const MAX_DELTA = CMath.toRadians(15);
    const DELTA_TH = CMath.toRadians(0.2);
    const SMOOTH_K = 0.3;

    let prevBank = 0;

    return new CallbackProperty((time, result) => {
        const qBase = velOrient.getValue(time, qScratch);
        if (!qBase) return result;

        HeadingPitchRoll.fromQuaternion(qBase, hprScratch);
        const headingNow = hprScratch.heading;

        const headingAt = (t) => {
            const q = velOrient.getValue(t, new Quaternion());
            if (!q) return headingNow;
            HeadingPitchRoll.fromQuaternion(q, hprScratch);
            return hprScratch.heading;
        };

        const headingFwd = headingAt(JulianDate.addSeconds(time, LOOK_DT, new JulianDate()));
        const headingBack = headingAt(JulianDate.addSeconds(time, -LOOK_DT, new JulianDate()));

        const dHf = CMath.negativePiToPi(headingFwd - headingNow);
        const dHb = CMath.negativePiToPi(headingNow - headingBack);

        let targetBank = 0;
        if (Math.abs(dHf) > DELTA_TH || Math.abs(dHb) > DELTA_TH) {
            const deltaAvg = 0.5 * (dHf + dHb);
            const deltaAbs = Math.abs(deltaAvg);
            if (deltaAbs > DELTA_TH) {
                const tNorm = Cesium.Math.clamp(deltaAbs / MAX_DELTA, 0, 1);
                const ease = 0.5 * (1 - Math.cos(Math.PI * tNorm));
                targetBank = Math.sign(deltaAvg) * MAX_BANK * ease;
            }
        }

        const bank = CMath.lerp(prevBank, targetBank, SMOOTH_K);
        prevBank = bank;

        if (Math.abs(bank) < 1e-6) return Quaternion.clone(qBase, result || new Quaternion());

        Matrix3.fromQuaternion(qBase, matScratch);
        Matrix3.multiplyByVector(matScratch, Cartesian3.UNIT_X, axisScratch);
        Cartesian3.normalize(axisScratch, axisScratch);

        const qBank = Quaternion.fromAxisAngle(axisScratch, bank);
        return Quaternion.multiply(qBank, qBase, result || new Quaternion());
    }, false);
}
