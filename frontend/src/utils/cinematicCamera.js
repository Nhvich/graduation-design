import * as Cesium from 'cesium';

export const DEFAULT_CINEMATIC_DISTANCE = 58;
export const MIN_CINEMATIC_DISTANCE = 26;
export const MAX_CINEMATIC_DISTANCE = 96;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(start, end, t) {
  return start + (end - start) * t;
}

export function wrapHeading(value) {
  if (!Number.isFinite(value)) return -90;

  let next = value % 360;
  if (next > 180) next -= 360;
  if (next <= -180) next += 360;
  return next;
}

export function shortestAngleDelta(from, to) {
  return wrapHeading(to - from);
}

function smoothstep01(t) {
  const next = clamp(t, 0, 1);
  return next * next * (3 - 2 * next);
}

function fract(value) {
  return value - Math.floor(value);
}

function hash1(value) {
  return fract(Math.sin(value * 127.1 + 311.7) * 43758.5453123);
}

function valueNoise1D(x, seed = 0) {
  const shifted = x + seed * 19.19;
  const base = Math.floor(shifted);
  const local = shifted - base;
  const eased = smoothstep01(local);
  const a = hash1(base + seed * 7.13);
  const b = hash1(base + 1 + seed * 13.37);
  return lerp(a, b, eased) * 2 - 1;
}

export function layeredNoise(time, options = {}) {
  const {
    seed = 0,
    frequency = 0.08,
    amplitude = 1,
  } = options;

  const base = valueNoise1D(time * frequency, seed);
  const detail = valueNoise1D(time * frequency * 2.17, seed + 17.3) * 0.35;
  return (base + detail) * amplitude;
}

export function breathingEnvelope(time, options = {}) {
  const {
    cycle = 7.4,
    pauseRatio = 0.16,
    floor = 0.18,
  } = options;

  const normalizedCycle = Math.max(3.5, cycle);
  const phase = ((time % normalizedCycle) + normalizedCycle) % normalizedCycle / normalizedCycle;
  const activeStart = pauseRatio * 0.5;
  const activeEnd = 1 - pauseRatio * 0.5;

  if (phase <= activeStart || phase >= activeEnd) {
    return 0;
  }

  const activePhase = (phase - activeStart) / Math.max(0.001, activeEnd - activeStart);
  const inhale = Math.sin(activePhase * Math.PI);
  return floor + (1 - floor) * Math.pow(inhale, 1.35);
}

export function springStep(current, target, velocity, dt, options = {}) {
  const {
    stiffness = 14,
    damping = 7.5,
    angle = false,
  } = options;

  const delta = angle ? shortestAngleDelta(current, target) : (target - current);
  const nextVelocity = (velocity + delta * stiffness * dt) * Math.exp(-damping * dt);
  const nextValue = angle
    ? wrapHeading(current + nextVelocity * dt)
    : current + nextVelocity * dt;

  return {
    value: nextValue,
    velocity: nextVelocity,
  };
}

export function computeHorizontalFov(fovV, aspectRatio = 16 / 9) {
  const vertical = Cesium.Math.toRadians(clamp(fovV, 20, 80));
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * Math.max(0.5, aspectRatio));
  return Cesium.Math.toDegrees(horizontal);
}

export function recommendedDistanceForFov(fovV) {
  return clamp(
    28 + clamp(Number(fovV) || 45, 20, 80) * 0.68,
    MIN_CINEMATIC_DISTANCE + 8,
    MAX_CINEMATIC_DISTANCE - 8
  );
}

export function solveOrbitOffset(distance, heading, pitch) {
  const safeDistance = clamp(distance, MIN_CINEMATIC_DISTANCE, MAX_CINEMATIC_DISTANCE);
  const downwardPitch = Cesium.Math.toRadians(clamp(-pitch, 5, 88));
  const horizontalRadius = Math.max(8, safeDistance * Math.cos(downwardPitch));
  const verticalOffset = Math.max(4, safeDistance * Math.sin(downwardPitch));
  const orbitHeading = Cesium.Math.toRadians(wrapHeading(heading + 180));

  return new Cesium.Cartesian3(
    Math.sin(orbitHeading) * horizontalRadius,
    Math.cos(orbitHeading) * horizontalRadius,
    verticalOffset
  );
}

export function enuOffsetToCartesian(originCartesian, offsetCartesian) {
  const enuMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(originCartesian);
  return Cesium.Matrix4.multiplyByPoint(
    enuMatrix,
    offsetCartesian,
    new Cesium.Cartesian3()
  );
}

export function cartesianToDegrees(cartesian) {
  const cartographic = Cesium.Cartographic.fromCartesian(cartesian);

  if (!cartographic) {
    return {
      lon: 116.391,
      lat: 39.907,
      altitude: 120,
    };
  }

  return {
    lon: Cesium.Math.toDegrees(cartographic.longitude),
    lat: Cesium.Math.toDegrees(cartographic.latitude),
    altitude: cartographic.height,
  };
}

export function positionsNearlyEqual(a = {}, b = {}, options = {}) {
  const {
    lonLatEpsilon = 0.0000008,
    altitudeEpsilon = 0.4,
  } = options;

  return (
    Math.abs((Number(a.lon) || 0) - (Number(b.lon) || 0)) <= lonLatEpsilon &&
    Math.abs((Number(a.lat) || 0) - (Number(b.lat) || 0)) <= lonLatEpsilon &&
    Math.abs((Number(a.altitude) || 0) - (Number(b.altitude) || 0)) <= altitudeEpsilon
  );
}

export function getCameraPositionFromTargetView(target = {}, view = {}) {
  const targetLon = Number(target.lon);
  const targetLat = Number(target.lat);
  const targetAltitude = Number(target.altitude);

  if (![targetLon, targetLat, targetAltitude].every(Number.isFinite)) {
    return {
      lon: 116.391,
      lat: 39.907,
      altitude: 120,
    };
  }

  const heading = Number.isFinite(Number(view.heading)) ? Number(view.heading) : -90;
  const pitch = Number.isFinite(Number(view.pitch)) ? Number(view.pitch) : -45;
  const distance = clamp(
    Number.isFinite(Number(view.distance))
      ? Number(view.distance)
      : recommendedDistanceForFov(view.fovV),
    MIN_CINEMATIC_DISTANCE,
    MAX_CINEMATIC_DISTANCE
  );
  const targetCartesian = Cesium.Cartesian3.fromDegrees(targetLon, targetLat, targetAltitude);
  const offset = solveOrbitOffset(distance, heading, pitch);
  const cameraCartesian = enuOffsetToCartesian(targetCartesian, offset);

  return cartesianToDegrees(cameraCartesian);
}

export function getLookAtOrientation(cameraPose = {}, target = {}) {
  const cameraLon = Number(cameraPose.lon);
  const cameraLat = Number(cameraPose.lat);
  const cameraAltitude = Number(cameraPose.altitude);
  const targetLon = Number(target.lon);
  const targetLat = Number(target.lat);
  const targetAltitude = Number(target.altitude);

  if (![cameraLon, cameraLat, cameraAltitude, targetLon, targetLat, targetAltitude].every(Number.isFinite)) {
    return {
      heading: -90,
      pitch: -45,
      roll: 0,
      distance: DEFAULT_CINEMATIC_DISTANCE,
    };
  }

  const cameraCartesian = Cesium.Cartesian3.fromDegrees(cameraLon, cameraLat, cameraAltitude);
  const targetCartesian = Cesium.Cartesian3.fromDegrees(targetLon, targetLat, targetAltitude);
  const enuMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(cameraCartesian);
  const inverseEnu = Cesium.Matrix4.inverse(enuMatrix, new Cesium.Matrix4());
  const localTarget = Cesium.Matrix4.multiplyByPoint(
    inverseEnu,
    targetCartesian,
    new Cesium.Cartesian3()
  );
  const east = localTarget.x;
  const north = localTarget.y;
  const up = localTarget.z;
  const horizontal = Math.hypot(east, north);

  return {
    heading: wrapHeading(Cesium.Math.toDegrees(Math.atan2(east, north))),
    pitch: clamp(Cesium.Math.toDegrees(Math.atan2(up, Math.max(0.001, horizontal))), -90, 89),
    roll: 0,
    distance: Math.hypot(horizontal, up),
  };
}
