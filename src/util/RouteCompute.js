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
    LinearApproximation
} from "cesium";
import * as Cesium from "cesium";

export function toCarts(rawPoints = []) {
    const result = [];
    rawPoints.forEach((value) => {
        result.push(Cartesian3.fromDegrees(value.Lon, value.Lat, value.Alt || 0));
    });
    return result;
}

/**
 * 根据后端返回的轨迹样本构建 SampledPositionProperty（线性插值）
 * @param {Array<{t:number,lon:number,lat:number,alt:number}>} samples
 * @param {JulianDate} start
 * @returns {{posProp:SampledPositionProperty, stop:JulianDate|null}}
 */
export function buildRouteSamplesFromSerialized(samples = [], start) {
    const p = new SampledPositionProperty();
    if (!Array.isArray(samples) || !samples.length) {
        return { posProp: p, stop: null };
    }

    let stop = null;
    for (const sample of samples) {
        if (
            !Number.isFinite(sample?.t) ||
            !Number.isFinite(sample?.lon) ||
            !Number.isFinite(sample?.lat) ||
            !Number.isFinite(sample?.alt)
        ) {
            continue;
        }
        const time = JulianDate.addSeconds(start, sample.t, new JulianDate());
        const pos = Cartesian3.fromDegrees(sample.lon, sample.lat, sample.alt);
        p.addSample(time, pos);
        stop = time;
    }

    p.setInterpolationOptions({
        interpolationAlgorithm: LinearApproximation,
        interpolationDegree: 1
    });
    return { posProp: p, stop };
}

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

