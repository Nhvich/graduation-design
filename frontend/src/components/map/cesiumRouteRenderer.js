/**
 * Cesium 航线和路径渲染模块
 * 负责航线的绘制、更新、清除等功能
 */

import * as Cesium from 'cesium';

const FRUSTUM_PRIMARY_COLOR = Cesium.Color.fromCssColorString('#4fe3ff');
const FRUSTUM_ACCENT_COLOR = Cesium.Color.fromCssColorString('#00b7ff');
const FRUSTUM_AXIS_COLOR = Cesium.Color.fromCssColorString('#79eaff');
const FRUSTUM_FILL_COLOR = Cesium.Color.fromCssColorString('#1ac6ff');
const FRUSTUM_SIDE_COLORS = [
  Cesium.Color.fromCssColorString('#47dfff').withAlpha(0.2),
  Cesium.Color.fromCssColorString('#2dc8ff').withAlpha(0.13),
  Cesium.Color.fromCssColorString('#11b6ff').withAlpha(0.1),
  Cesium.Color.fromCssColorString('#7cecff').withAlpha(0.16),
];
const ENDPOINT_FRUSTUM_RIB_COUNT = 4;
const TAKEOFF_REFERENCE_COLOR = Cesium.Color.fromCssColorString('#ffd166');
const TAKEOFF_REFERENCE_OUTLINE = Cesium.Color.fromCssColorString('#ff9f1c');
const TAKEOFF_TRANSITION_COLOR = Cesium.Color.fromCssColorString('#19f0c1');
const MOTION_PATH_COLOR = Cesium.Color.fromCssColorString('#ffb703');
const MOTION_DRONE_COLOR = Cesium.Color.fromCssColorString('#fb8500');
export const ROUTE_LINE_COLOR_CSS = '#ffd400';
export const ROUTE_LINE_WIDTH = 4;
export const ROUTE_LINE_ALPHA = 0.7;
export const ROUTE_ARROW_PIXEL_SIZE = 18;
export const ROUTE_ARROW_ALPHA = 0.7;
export const TAKEOFF_ROUTE_LINE_COLOR_CSS = '#b7f7c3';
const ROUTE_ARROW_FRACTION = 0.68;
const ROUTE_DIRECTION_ARROW_SVG = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 10 10"><path fill="#ffffff" d="M0.8 1.4L9.2 5L0.8 8.6L3.1 5z"/></svg>'
)}`;
const GROUND_MARKER_PIN_SVG = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="44" viewBox="0 0 32 44"><path fill="#ffffff" d="M16 0C7.163 0 0 7.163 0 16c0 11.045 16 28 16 28s16-16.955 16-28C32 7.163 24.837 0 16 0zm0 22.4a6.4 6.4 0 1 1 0-12.8a6.4 6.4 0 0 1 0 12.8z"/></svg>'
)}`;
const GROUND_MARKER_BASE_RING_SVG = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="22" viewBox="0 0 56 22"><ellipse cx="28" cy="11" rx="21" ry="7.5" fill="none" stroke="#ffffff" stroke-width="5"/><ellipse cx="28" cy="11" rx="14" ry="5" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.8"/></svg>'
)}`;

function readFiniteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readPositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readWaypointAltitude(waypoint) {
  return readFiniteNumber(waypoint?.altitude, 100);
}

function hasFiniteWaypointPosition(waypoint) {
  return Number.isFinite(Number(waypoint?.lon)) && Number.isFinite(Number(waypoint?.lat));
}

export function buildRouteStyle(style = {}) {
  return {
    waypointSize: readPositiveNumber(style.waypointSize, 12),
    lineWidth: readPositiveNumber(style.lineWidth, ROUTE_LINE_WIDTH),
    lineColor: typeof style.lineColor === 'string' && style.lineColor.trim()
      ? style.lineColor
      : ROUTE_LINE_COLOR_CSS,
    lineAlpha: readFiniteNumber(style.lineAlpha, ROUTE_LINE_ALPHA),
    arrowPixelSize: readPositiveNumber(style.arrowPixelSize, ROUTE_ARROW_PIXEL_SIZE),
    arrowAlpha: readFiniteNumber(style.arrowAlpha, ROUTE_ARROW_ALPHA),
  };
}

export function buildTakeoffRouteStyle(style = {}) {
  const routeStyle = buildRouteStyle(style);

  return {
    ...routeStyle,
    lineColor: typeof style.lineColor === 'string' && style.lineColor.trim()
      ? style.lineColor
      : TAKEOFF_ROUTE_LINE_COLOR_CSS,
  };
}

export function buildGroundMarkerPinBillboardStyle({
  color,
  width = 30,
  height = 42,
}) {
  const resolvedColor = typeof color === 'string'
    ? Cesium.Color.fromCssColorString(color)
    : color;

  return {
    image: GROUND_MARKER_PIN_SVG,
    width: readPositiveNumber(width, 30),
    height: readPositiveNumber(height, 42),
    color: resolvedColor || Cesium.Color.WHITE,
    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
    horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
    heightReference: Cesium.HeightReference.NONE,
  };
}

export function buildGroundMarkerBaseRingBillboardStyle({
  color,
  width = 56,
  height = 22,
  alpha = 0.36,
}) {
  const resolvedColor = typeof color === 'string'
    ? Cesium.Color.fromCssColorString(color)
    : color;
  const baseColor = resolvedColor || Cesium.Color.WHITE;

  return {
    image: GROUND_MARKER_BASE_RING_SVG,
    width: readPositiveNumber(width, 56),
    height: readPositiveNumber(height, 22),
    color: baseColor.withAlpha(readFiniteNumber(alpha, 0.36)),
    verticalOrigin: Cesium.VerticalOrigin.CENTER,
    horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
    heightReference: Cesium.HeightReference.NONE,
  };
}

export function buildGroundStartPointStyle({
  pixelSize = 12,
  color,
  outlineColor = Cesium.Color.WHITE,
  outlineWidth = 2,
}) {
  const resolvedColor = typeof color === 'string'
    ? Cesium.Color.fromCssColorString(color)
    : color;
  const resolvedOutlineColor = typeof outlineColor === 'string'
    ? Cesium.Color.fromCssColorString(outlineColor)
    : outlineColor;

  return {
    pixelSize: readPositiveNumber(pixelSize, 12),
    color: resolvedColor || Cesium.Color.WHITE,
    outlineColor: resolvedOutlineColor || Cesium.Color.WHITE,
    outlineWidth: readPositiveNumber(outlineWidth, 2),
    heightReference: Cesium.HeightReference.NONE,
  };
}

function addGroundMarker(viewer, {
  name,
  position,
  color,
  pinWidth,
  pinHeight,
  ringWidth,
  ringHeight,
  ringAlpha = 0.36,
  markerScaleByDistance,
  ringScaleByDistance,
  label,
}) {
  const ringEntity = viewer.entities.add({
    name: `${name}-ground-ring`,
    position,
    billboard: buildGroundMarkerBaseRingBillboardStyle({
      color,
      width: ringWidth,
      height: ringHeight,
      alpha: ringAlpha,
      scaleByDistance: ringScaleByDistance || markerScaleByDistance,
    }),
  });

  const markerEntity = viewer.entities.add({
    name,
    position,
    billboard: buildGroundMarkerPinBillboardStyle({
      color,
      width: pinWidth,
      height: pinHeight,
      scaleByDistance: markerScaleByDistance,
    }),
    ...(label ? { label } : {}),
  });

  return { markerEntity, ringEntity };
}

function addGroundStartPoint(viewer, {
  name,
  position,
  color,
  pixelSize,
  label,
}) {
  return viewer.entities.add({
    name,
    position,
    point: buildGroundStartPointStyle({
      pixelSize,
      color,
    }),
    ...(label ? { label } : {}),
  });
}

function createRoutePositions(waypoints) {
  return waypoints.map((waypoint) =>
    Cesium.Cartesian3.fromDegrees(
      Number(waypoint.lon),
      Number(waypoint.lat),
      readWaypointAltitude(waypoint)
    )
  );
}

function addStyledRoutePolyline(viewer, waypoints, style, entityName) {
  if (!viewer || !Array.isArray(waypoints) || waypoints.length < 2) {
    return null;
  }

  return viewer.entities.add({
    name: entityName,
    polyline: {
      positions: createRoutePositions(waypoints),
      width: style.lineWidth,
      material: Cesium.Color.fromCssColorString(style.lineColor).withAlpha(style.lineAlpha),
      clampToGround: false,
    }
  });
}

function createRouteArrowSpec(startWaypoint, endWaypoint, name, style) {
  if (!hasFiniteWaypointPosition(startWaypoint) || !hasFiniteWaypointPosition(endWaypoint)) {
    return null;
  }

  const start = Cesium.Cartographic.fromDegrees(Number(startWaypoint.lon), Number(startWaypoint.lat));
  const end = Cesium.Cartographic.fromDegrees(Number(endWaypoint.lon), Number(endWaypoint.lat));
  const geodesic = new Cesium.EllipsoidGeodesic(start, end);

  if (!Number.isFinite(geodesic.surfaceDistance) || geodesic.surfaceDistance <= 0) {
    return null;
  }

  const arrowPoint = geodesic.interpolateUsingFraction(ROUTE_ARROW_FRACTION);
  const altitude = Cesium.Math.lerp(
    readWaypointAltitude(startWaypoint),
    readWaypointAltitude(endWaypoint),
    ROUTE_ARROW_FRACTION
  );

  return {
    name,
    lon: Cesium.Math.toDegrees(arrowPoint.longitude),
    lat: Cesium.Math.toDegrees(arrowPoint.latitude),
    altitude,
    rotation: Cesium.Math.PI_OVER_TWO - geodesic.startHeading,
    pixelSize: style.arrowPixelSize,
    colorCss: style.lineColor,
    alpha: style.arrowAlpha,
  };
}

export function buildRouteDirectionArrowSpecs(waypoints, style = {}, namePrefix = 'route-arrow') {
  const routeStyle = buildRouteStyle(style);

  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return [];
  }

  const arrowSpecs = [];

  for (let index = 0; index < waypoints.length - 1; index += 1) {
    const spec = createRouteArrowSpec(
      waypoints[index],
      waypoints[index + 1],
      `${namePrefix}-${arrowSpecs.length}`,
      routeStyle
    );

    if (spec) {
      arrowSpecs.push(spec);
    }
  }

  return arrowSpecs;
}

function addRouteDirectionArrows(viewer, waypoints, style = {}, namePrefix = 'route-arrow') {
  const arrowSpecs = buildRouteDirectionArrowSpecs(waypoints, style, namePrefix);

  arrowSpecs.forEach((spec) => {
    const position = Cesium.Cartesian3.fromDegrees(spec.lon, spec.lat, spec.altitude);

    viewer.entities.add({
      name: spec.name,
      position,
      billboard: {
        image: ROUTE_DIRECTION_ARROW_SVG,
        width: spec.pixelSize,
        height: spec.pixelSize,
        color: Cesium.Color.fromCssColorString(spec.colorCss).withAlpha(spec.alpha),
        rotation: spec.rotation,
        alignedAxis: Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(position, new Cesium.Cartesian3()),
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        heightReference: Cesium.HeightReference.NONE,
        scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.0, 1.5e7, 0.75),
      }
    });
  });
}

export function buildTakeoffReferencePathPoints(takeoffPoint, firstWaypoint = null) {
  const lon = Number(takeoffPoint?.lon);
  const lat = Number(takeoffPoint?.lat);
  const altitude = Number(takeoffPoint?.altitude);

  if (![lon, lat].every(Number.isFinite)) {
    return [];
  }

  const firstLon = Number(firstWaypoint?.lon);
  const firstLat = Number(firstWaypoint?.lat);
  const firstAltitude = Number(firstWaypoint?.altitude);

  if (![firstLon, firstLat].every(Number.isFinite)) {
    return [];
  }

  const safeAltitude = Number.isFinite(altitude) ? altitude : 0;
  const transitionAltitude = Number.isFinite(firstAltitude)
    ? Math.max(firstAltitude, safeAltitude + 20)
    : safeAltitude + 20;

  return [
    { lon, lat, altitude: safeAltitude },
    { lon, lat, altitude: transitionAltitude },
    { lon: firstLon, lat: firstLat, altitude: transitionAltitude },
  ];
}

function buildEndpointCameraFrustumGeometry(
  lon,
  lat,
  altitude,
  heading = 0,
  pitch = -90,
  roll = 0,
  fovH = 60,
  fovV = 45,
  range = 50
) {
  // 防御性校验：确保坐标值有效，避免 "origin has a NaN component" 错误
  if (!Number.isFinite(Number(lon)) || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(altitude))) {
    console.warn('⚠️ buildEndpointCameraFrustumGeometry: 坐标值无效', { lon, lat, altitude });
    return null;
  }

  const safeHeading = readFiniteNumber(heading, 0);
  const safePitch = readFiniteNumber(pitch, -90);
  const safeRoll = readFiniteNumber(roll, 0);
  const safeFovH = readPositiveNumber(fovH, 60);
  const safeFovV = readPositiveNumber(fovV, 45);
  const enhancedRange = Math.max(90, readPositiveNumber(range, 50));
  const cameraPosition = Cesium.Cartesian3.fromDegrees(lon, lat, altitude);
  const halfFovH = Cesium.Math.toRadians(safeFovH / 2);
  const halfFovV = Cesium.Math.toRadians(safeFovV / 2);

  // Match Cesium.Camera#setView: setView3D subtracts PI/2 before fromHeadingPitchRoll.
  const cameraHpr = new Cesium.HeadingPitchRoll(
    Cesium.Math.toRadians(safeHeading) - Cesium.Math.PI_OVER_TWO,
    Cesium.Math.toRadians(safePitch),
    Cesium.Math.toRadians(safeRoll)
  );
  const rotation = Cesium.Matrix3.fromQuaternion(
    Cesium.Quaternion.fromHeadingPitchRoll(cameraHpr),
    new Cesium.Matrix3()
  );
  const fwd = Cesium.Matrix3.getColumn(rotation, 0, new Cesium.Cartesian3());
  const camUp = Cesium.Matrix3.getColumn(rotation, 2, new Cesium.Cartesian3());
  const right = Cesium.Cartesian3.cross(fwd, camUp, new Cesium.Cartesian3());
  Cesium.Cartesian3.normalize(fwd, fwd);
  Cesium.Cartesian3.normalize(camUp, camUp);
  Cesium.Cartesian3.normalize(right, right);

  const halfWidth = Math.tan(halfFovH) * enhancedRange;
  const halfHeight = Math.tan(halfFovV) * enhancedRange;
  const f = Cesium.Cartesian3.multiplyByScalar(fwd, enhancedRange, new Cesium.Cartesian3());
  const r = Cesium.Cartesian3.multiplyByScalar(right, halfWidth, new Cesium.Cartesian3());
  const u = Cesium.Cartesian3.multiplyByScalar(camUp, halfHeight, new Cesium.Cartesian3());
  const localCorners = [
    Cesium.Cartesian3.add(f, Cesium.Cartesian3.subtract(u, r, new Cesium.Cartesian3()), new Cesium.Cartesian3()),
    Cesium.Cartesian3.add(f, Cesium.Cartesian3.add(r, u, new Cesium.Cartesian3()), new Cesium.Cartesian3()),
    Cesium.Cartesian3.add(f, Cesium.Cartesian3.subtract(r, u, new Cesium.Cartesian3()), new Cesium.Cartesian3()),
    Cesium.Cartesian3.subtract(f, Cesium.Cartesian3.add(r, u, new Cesium.Cartesian3()), new Cesium.Cartesian3()),
  ];
  const enuMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(cameraPosition);
  const corners = localCorners.map((local) =>
    Cesium.Matrix4.multiplyByPoint(enuMatrix, local, new Cesium.Cartesian3())
  );
  const farPlaneLoop = [...corners, corners[0]];
  const farCenter = Cesium.Cartesian3.midpoint(
    corners[0],
    corners[2],
    new Cesium.Cartesian3()
  );

  return {
    cameraPosition,
    corners,
    farPlaneLoop,
    farCenter,
    sidePolygons: [
      [cameraPosition, corners[0], corners[1]],
      [cameraPosition, corners[1], corners[2]],
      [cameraPosition, corners[2], corners[3]],
      [cameraPosition, corners[3], corners[0]],
    ],
  };
}

function getOrCreateEndpointCameraEntities(viewer) {
  if (viewer.__endpointCameraEntities) {
    return viewer.__endpointCameraEntities;
  }

  const ribGlowMaterial = new Cesium.PolylineGlowMaterialProperty({
    glowPower: 0.24,
    taperPower: 0.16,
    color: FRUSTUM_PRIMARY_COLOR.withAlpha(0.9),
  });
  const rimGlowMaterial = new Cesium.PolylineGlowMaterialProperty({
    glowPower: 0.28,
    taperPower: 0.08,
    color: FRUSTUM_ACCENT_COLOR.withAlpha(1),
  });
  const axisGlowMaterial = new Cesium.PolylineGlowMaterialProperty({
    glowPower: 0.18,
    taperPower: 0.3,
    color: FRUSTUM_AXIS_COLOR.withAlpha(0.96),
  });

  const droneEntity = viewer.entities.add({
    name: 'endpoint-drone',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    cylinder: {
      length: 3,
      topRadius: 2,
      bottomRadius: 2,
      material: Cesium.Color.fromCssColorString('#ff6b6b').withAlpha(0.8),
      outline: true,
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 1
    },
    label: {
      text: '📷 终点相机',
      font: 'bold 12px sans-serif',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.fromCssColorString('#ff6b6b'),
      outlineWidth: 2,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -25),
      heightReference: Cesium.HeightReference.NONE,
      scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
      translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0)
    }
  });

  const frustumEntity = viewer.entities.add({
    name: 'endpoint-camera-frustum',
    polyline: {
      positions: [],
      width: 7,
      material: rimGlowMaterial,
      clampToGround: false,
    }
  });

  const ribs = Array.from({ length: ENDPOINT_FRUSTUM_RIB_COUNT }, (_, index) =>
    viewer.entities.add({
      name: `endpoint-camera-frustum-rib-${index}`,
      polyline: {
        positions: [],
        width: 5.2,
        material: ribGlowMaterial,
        clampToGround: false,
      }
    })
  );

  const axis = viewer.entities.add({
    name: 'endpoint-camera-frustum-axis',
    polyline: {
      positions: [],
      width: 4.6,
      material: axisGlowMaterial,
      clampToGround: false,
    }
  });

  const face = viewer.entities.add({
    name: 'endpoint-camera-frustum-face',
    polygon: {
      hierarchy: new Cesium.PolygonHierarchy([]),
      material: FRUSTUM_FILL_COLOR.withAlpha(0.3),
      perPositionHeight: true,
      outline: false,
    }
  });

  const sides = Array.from({ length: ENDPOINT_FRUSTUM_RIB_COUNT }, (_, index) =>
    viewer.entities.add({
      name: `endpoint-camera-frustum-side-${index}`,
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy([]),
        material: FRUSTUM_SIDE_COLORS[index],
        perPositionHeight: true,
        outline: false,
      }
    })
  );

  const origin = viewer.entities.add({
    name: 'endpoint-camera-frustum-origin',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 15,
      color: FRUSTUM_ACCENT_COLOR.withAlpha(1),
      outlineColor: FRUSTUM_PRIMARY_COLOR.withAlpha(0.96),
      outlineWidth: 2,
    }
  });

  const originHalo = viewer.entities.add({
    name: 'endpoint-camera-frustum-origin-halo',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 24,
      color: FRUSTUM_ACCENT_COLOR.withAlpha(0.16),
      outlineColor: FRUSTUM_AXIS_COLOR.withAlpha(0.45),
      outlineWidth: 2,
    }
  });

  const corners = Array.from({ length: ENDPOINT_FRUSTUM_RIB_COUNT }, (_, index) =>
    viewer.entities.add({
      name: `endpoint-camera-frustum-corner-${index}`,
      position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
      point: {
        pixelSize: 10,
        color: FRUSTUM_ACCENT_COLOR.withAlpha(0.98),
        outlineColor: FRUSTUM_ACCENT_COLOR.withAlpha(0.98),
        outlineWidth: 1,
      }
    })
  );

  const focus = viewer.entities.add({
    name: 'endpoint-camera-frustum-focus',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 13,
      color: FRUSTUM_AXIS_COLOR.withAlpha(0.98),
      outlineColor: FRUSTUM_ACCENT_COLOR.withAlpha(1),
      outlineWidth: 2,
    }
  });

  const focusHalo = viewer.entities.add({
    name: 'endpoint-camera-frustum-focus-halo',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 24,
      color: FRUSTUM_ACCENT_COLOR.withAlpha(0.14),
      outlineColor: FRUSTUM_ACCENT_COLOR.withAlpha(0.38),
      outlineWidth: 1,
    }
  });

  viewer.__endpointCameraEntities = {
    droneEntity,
    frustumEntity,
    ribs,
    axis,
    face,
    sides,
    origin,
    originHalo,
    corners,
    focus,
    focusHalo,
  };

  return viewer.__endpointCameraEntities;
}

function getOrCreateCinematicMotionEntities(viewer) {
  viewer.entities.values
    .filter((entity) => entity.name === 'cinematic-motion-drone')
    .forEach((entity) => viewer.entities.remove(entity));

  if (viewer.__cinematicMotionEntities) {
    if (viewer.__cinematicMotionEntities.droneEntity) {
      viewer.entities.remove(viewer.__cinematicMotionEntities.droneEntity);
      delete viewer.__cinematicMotionEntities.droneEntity;
    }
    return viewer.__cinematicMotionEntities;
  }

  const trailEntity = viewer.entities.add({
    name: 'cinematic-motion-path',
    polyline: {
      positions: [],
      width: 5,
      material: new Cesium.PolylineGlowMaterialProperty({
        glowPower: 0.18,
        taperPower: 0.14,
        color: MOTION_PATH_COLOR.withAlpha(0.92),
      }),
      clampToGround: false,
    }
  });

  viewer.__cinematicMotionEntities = {
    trailEntity,
  };

  return viewer.__cinematicMotionEntities;
}

function syncEndpointCameraEntities(viewer, lon, lat, altitude, cameraConfig = {}) {
  const pitch = readFiniteNumber(cameraConfig.pitch, -90);
  const roll = readFiniteNumber(cameraConfig.roll, 0);
  const fovH = readPositiveNumber(cameraConfig.fovH, 60);
  const fovV = readPositiveNumber(cameraConfig.fovV, 45);
  const heading = readFiniteNumber(cameraConfig.heading, 0);
  const entities = getOrCreateEndpointCameraEntities(viewer);
  const geometry = buildEndpointCameraFrustumGeometry(
    lon,
    lat,
    altitude,
    heading,
    pitch,
    roll,
    fovH,
    fovV,
    cameraConfig.range
  );

  // 坐标无效时静默返回，避免 Cesium 报错
  if (!geometry) {
    return null;
  }

  // 优先使用 droneLon/droneLat/droneAltitude，否则使用视锥体原点位置（即终点位置）
  // 这确保无人机模型始终位于视锥体起点（终点航点位置）
  const droneLon = Number(cameraConfig.droneLon);
  const droneLat = Number(cameraConfig.droneLat);
  const droneAltitude = Number(cameraConfig.droneAltitude);
  const hasValidDronePosition = [droneLon, droneLat, droneAltitude].every(Number.isFinite);

  // 修复：无人机位置应始终与视锥体原点（终点航点）一致
  // 如果没有单独指定无人机位置，使用 geometry.cameraPosition（即 lon/lat/altitude 构建的终点位置）
  const dronePosition = hasValidDronePosition
    ? Cesium.Cartesian3.fromDegrees(droneLon, droneLat, droneAltitude)
    : geometry.cameraPosition;

  entities.droneEntity.position = dronePosition;
  // 无人机模型的朝向应与视锥体朝向一致
  entities.droneEntity.orientation = Cesium.Transforms.headingPitchRollQuaternion(
    dronePosition,
    new Cesium.HeadingPitchRoll(
      Cesium.Math.toRadians(heading),
      Cesium.Math.toRadians(pitch),
      Cesium.Math.toRadians(roll)
    )
  );
  entities.frustumEntity.polyline.positions = geometry.farPlaneLoop;
  entities.axis.polyline.positions = [geometry.cameraPosition, geometry.farCenter];
  entities.face.polygon.hierarchy = new Cesium.PolygonHierarchy(geometry.corners);
  entities.origin.position = geometry.cameraPosition;
  entities.originHalo.position = geometry.cameraPosition;
  entities.focus.position = geometry.farCenter;
  entities.focusHalo.position = geometry.farCenter;

  entities.ribs.forEach((entity, index) => {
    entity.polyline.positions = [geometry.cameraPosition, geometry.corners[index]];
  });

  entities.sides.forEach((entity, index) => {
    entity.polygon.hierarchy = new Cesium.PolygonHierarchy(geometry.sidePolygons[index]);
  });

  entities.corners.forEach((entity, index) => {
    entity.position = geometry.corners[index];
  });

  return {
    droneEntity: entities.droneEntity,
    frustumEntity: entities.frustumEntity,
  };
}

/**
 * 绘制航线
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Array} waypoints - 航点数组 [{lon, lat, altitude}, ...]
 * @param {Object} style - 样式配置 { waypointSize, lineWidth }
 * @returns {Object} 航线实体
 */
export function drawRoute(viewer, waypoints, style = {}) {
  console.log('🎨 drawRoute 被调用 (cesiumRouteRenderer.js)');
  console.log('   - viewer:', viewer ? '✅ 已初始化' : '❌ 未初始化');
  console.log('   - waypoints.length:', waypoints?.length);
  console.log('   - style 参数:', JSON.stringify(style));
  console.log('   - style.waypointSize:', style.waypointSize);
  console.log('   - style.lineWidth:', style.lineWidth);

  if (!viewer || !waypoints || waypoints.length < 2) {
    console.warn('❌ 无法绘制航线:', {
      hasViewer: !!viewer,
      hasWaypoints: !!waypoints,
      waypointsLength: waypoints?.length
    });
    return null;
  }

  // 应用样式配置
  const routeStyle = buildRouteStyle(style);
  const waypointSize = routeStyle.waypointSize;
  const lineWidth = routeStyle.lineWidth;

  console.log('✅ 开始绘制航线...');
  console.log(`   - 航点大小: ${waypointSize}px (来自 ${style.waypointSize ? '传入参数' : '默认值'})`);
  console.log(`   - 线条宽度: ${lineWidth}px (来自 ${style.lineWidth ? '传入参数' : '默认值'})`);

  // 清除之前的航线
  clearRoute(viewer);
  console.log('🗑️ 已清除之前的航线');

  // 创建航线位置数组
  const positions = waypoints.map((wp, index) => {
    const pos = Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat, wp.altitude || 100);
    console.log(`   航点 ${index + 1}: (${wp.lon}, ${wp.lat}, ${wp.altitude || 100})`);
    return pos;
  });

  console.log(`📍 创建了 ${positions.length} 个位置点`);

  // 绘制航线（简洁优雅的线条）
  const routeEntity = addStyledRoutePolyline(viewer, waypoints, routeStyle, 'route-line');

  console.log('✅ 航线已添加到地图');
  addRouteDirectionArrows(viewer, waypoints, routeStyle);

  // 只绘制起点和终点标记（极简模式）
  if (waypoints.length > 0) {
    // 起点
    addGroundStartPoint(viewer, {
      name: 'waypoint-start',
      position: Cesium.Cartesian3.fromDegrees(waypoints[0].lon, waypoints[0].lat, waypoints[0].altitude || 100),
      color: '#00ff88',
      pixelSize: 12,
      label: {
        text: '起点',
        font: 'bold 13px sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#00ff88'),
        outlineWidth: 2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        pixelOffset: new Cesium.Cartesian2(0, -18),
        heightReference: Cesium.HeightReference.NONE,
        scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
        translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0)
      },
    });
    
    // 终点 - 添加相机实体和视锥体
    if (waypoints.length > 1) {
      const lastWp = waypoints[waypoints.length - 1];
      const lastPosition = Cesium.Cartesian3.fromDegrees(lastWp.lon, lastWp.lat, lastWp.altitude || 100);
      
      // 终点标记点
      addGroundMarker(viewer, {
        name: 'waypoint-end',
        position: lastPosition,
        color: '#ff6b6b',
        pinWidth: 28,
        pinHeight: 38,
        ringWidth: 50,
        ringHeight: 20,
        markerScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.15, 1.5e7, 0.55),
        ringScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.0, 1.5e7, 0.45),
        label: {
          text: '终点',
          font: 'bold 13px sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#ff6b6b'),
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -34),
          heightReference: Cesium.HeightReference.NONE,
          scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
          translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0)
        },
      });

      // 在终点添加相机视锥体实体（仅当坐标有效时）
      if (lastWp != null && Number.isFinite(Number(lastWp.lon)) && Number.isFinite(Number(lastWp.lat))) {
        addEndpointCamera(viewer, lastWp.lon, lastWp.lat, lastWp.altitude || 100, style.cameraConfig);
      }
    }
  }

  console.log(`✅ 航点标记已添加: ${waypoints.length} 个`);
  console.log(`🎉 航线绘制完成！`);

  return routeEntity;
}

/**
 * 清除航线和航点
 * @param {Object} viewer - Cesium viewer 实例
 */
export function clearRoute(viewer) {
  if (!viewer) return;

  // 移除所有航线和航点实体
  const entities = viewer.entities.values;
  const toRemove = entities.filter(e =>
    e.name === 'route-line' || e.name?.startsWith('route-arrow-') || e.name?.startsWith('waypoint-') || 
    e.name === 'planned-path' || e.name?.startsWith('planned-waypoint-')
  );

  toRemove.forEach(e => viewer.entities.remove(e));
  clearTakeoffReference(viewer);
  clearEndpointCamera(viewer);
  clearAllPlanningMarkers(viewer);

  // 清除预览线
  clearPreviewLine(viewer);

  console.log('航线已清除');
}

export function drawTakeoffReference(viewer, takeoffPoint, firstWaypoint = null) {
  if (!viewer) return null;

  clearTakeoffReference(viewer);

  const lon = Number(takeoffPoint?.lon);
  const lat = Number(takeoffPoint?.lat);
  const altitude = Number(takeoffPoint?.altitude);

  if (![lon, lat].every(Number.isFinite)) {
    return null;
  }

  const safeAltitude = Number.isFinite(altitude) ? altitude : 0;
  const markerPosition = Cesium.Cartesian3.fromDegrees(lon, lat, safeAltitude);

  const { markerEntity: marker } = addGroundMarker(viewer, {
    name: 'takeoff-reference-marker',
    position: markerPosition,
    color: TAKEOFF_TRANSITION_COLOR,
    pinWidth: 30,
    pinHeight: 42,
    ringWidth: 54,
    ringHeight: 22,
    markerScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.18, 1.5e7, 0.48),
    ringScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.0, 1.5e7, 0.42),
    label: {
      text: '起飞点',
      font: 'bold 12px sans-serif',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.fromCssColorString('#0f7d68'),
      outlineWidth: 2,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -36),
      heightReference: Cesium.HeightReference.NONE,
      scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.15, 1.5e7, 0.35),
      translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0),
    },
  });

  const referencePathPoints = buildTakeoffReferencePathPoints(takeoffPoint, firstWaypoint);
  const takeoffRouteStyle = buildTakeoffRouteStyle();
  const routeLink = addStyledRoutePolyline(
    viewer,
    referencePathPoints,
    takeoffRouteStyle,
    'takeoff-reference-route'
  );

  if (routeLink) {
    addRouteDirectionArrows(
      viewer,
      referencePathPoints,
      takeoffRouteStyle,
      'takeoff-reference-arrow'
    );
  }

  viewer.scene.requestRender();
  return { marker, routeLink };
}

export function clearTakeoffReference(viewer) {
  if (!viewer) return;

  const toRemove = viewer.entities.values.filter((entity) =>
    entity.name === 'takeoff-reference-marker' ||
    entity.name === 'takeoff-reference-marker-ground-ring' ||
    entity.name === 'takeoff-reference-route' ||
    entity.name === 'takeoff-reference-link' ||
    entity.name === 'takeoff-reference-ascent' ||
    entity.name?.startsWith('takeoff-reference-arrow-')
  );
  toRemove.forEach((entity) => viewer.entities.remove(entity));
}

/**
 * 可视化规划路径（A*规划结果）
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Array} degreesArrayHeights - 扁平化的经纬高数组 [lon1, lat1, alt1, lon2, lat2, alt2, ...]
 * @param {Object} cameraConfig - 相机配置（可选）
 * @returns {Object} 路径实体
 */
export function visualizePlannedPath(viewer, degreesArrayHeights, cameraConfig) {
  console.log('🎨 可视化规划路径');
  
  if (!viewer || !degreesArrayHeights || degreesArrayHeights.length < 6) {
    console.warn('❌ 无法可视化路径:', {
      hasViewer: !!viewer,
      hasData: !!degreesArrayHeights,
      dataLength: degreesArrayHeights?.length
    });
    return null;
  }
  
  const pointCount = degreesArrayHeights.length / 3;
  console.log(`✅ 开始绘制规划路径 (${pointCount} 个点)...`);
  
  // 清除之前的规划路径
  const entities = viewer.entities.values;
  const toRemove = entities.filter(e =>
    e.name === 'planned-path' || e.name?.startsWith('planned-waypoint-')
  );
  toRemove.forEach(e => viewer.entities.remove(e));
  console.log('🗑️ 已清除之前的规划路径');
  
  // 创建位置数组
  const positions = Cesium.Cartesian3.fromDegreesArrayHeights(degreesArrayHeights);
  console.log(`📍 创建了 ${positions.length} 个位置点`);
  
  // 绘制规划路径（使用更宽的线条以显示平滑效果）
  const pathEntity = viewer.entities.add({
    name: 'planned-path',
    polyline: {
      positions: positions,
      width: 5, // 增加线条宽度，让平滑效果更明显
      material: new Cesium.PolylineGlowMaterialProperty({
        glowPower: 0.2,
        color: Cesium.Color.fromCssColorString('#ffaa00').withAlpha(0.95)
      }),
      clampToGround: false,
      arcType: Cesium.ArcType.NONE // 直接使用提供的点，不再进行测地线插值
    }
  });
  
  console.log('✅ 规划路径已添加到地图');
  
  // 只显示起点和终点标记（极简模式）
  if (positions.length > 0) {
    // 起点
    addGroundStartPoint(viewer, {
      name: 'planned-waypoint-start',
      position: positions[0],
      color: '#00ff88',
      pixelSize: 10,
      label: {
        text: '起点',
        font: 'bold 12px sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#00ff88'),
        outlineWidth: 2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        pixelOffset: new Cesium.Cartesian2(0, -16),
        heightReference: Cesium.HeightReference.NONE,
        scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
        translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0)
      },
    });
    
    // 终点 - 添加标记和相机视锥体
    const endCartographic = Cesium.Cartographic.fromCartesian(positions[positions.length - 1]);
    const endLon = Cesium.Math.toDegrees(endCartographic.longitude);
    const endLat = Cesium.Math.toDegrees(endCartographic.latitude);
    const endAlt = endCartographic.height;

    addGroundMarker(viewer, {
      name: 'planned-waypoint-end',
      position: positions[positions.length - 1],
      color: '#ff6b6b',
      pinWidth: 26,
      pinHeight: 36,
      ringWidth: 46,
      ringHeight: 18,
      markerScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.12, 1.5e7, 0.52),
      ringScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.0, 1.5e7, 0.42),
      label: {
        text: '终点',
        font: 'bold 12px sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#ff6b6b'),
        outlineWidth: 2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        pixelOffset: new Cesium.Cartesian2(0, -30),
        heightReference: Cesium.HeightReference.NONE,
        scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
        translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0)
      },
    });

    // 在规划路径终点添加相机实体（仅当坐标有效时）
    if (Number.isFinite(endLon) && Number.isFinite(endLat) && Number.isFinite(endAlt)) {
      addEndpointCamera(viewer, endLon, endLat, endAlt, cameraConfig);
    }
  }
  
  console.log(`✅ 规划路径标记已添加: 2 个（起点和终点）`);
  console.log(`✅ 路径总点数: ${positions.length} 个`);
  console.log('🎉 规划路径绘制完成！');
  
  // 触发渲染
  viewer.scene.requestRender();
  
  return pathEntity;
}

/**
 * 更新预览线（跟随鼠标移动）
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} previewLineEntity - 预览线实体引用
 * @param {Array} currentWaypoints - 当前航点数组
 * @param {Object} mousePosition - 鼠标位置 {lon, lat, alt}
 * @returns {Object} 新的预览线实体
 */
export function updatePreviewLine(viewer, previewLineEntity, currentWaypoints, mousePosition) {
  if (!viewer) return null;

  // 清除旧的预览线
  if (previewLineEntity) {
    viewer.entities.remove(previewLineEntity);
  }

  // 如果没有航点或鼠标位置，不绘制预览线
  if (!currentWaypoints || currentWaypoints.length === 0 || !mousePosition) {
    return null;
  }

  // 获取最后一个航点
  const lastWaypoint = currentWaypoints[currentWaypoints.length - 1];

  // 创建预览线位置
  const positions = [
    Cesium.Cartesian3.fromDegrees(lastWaypoint.lon, lastWaypoint.lat, lastWaypoint.altitude || 100),
    Cesium.Cartesian3.fromDegrees(mousePosition.lon, mousePosition.lat, mousePosition.alt || 100)
  ];

  // 创建预览线实体（极细的虚线）
  const newPreviewLineEntity = viewer.entities.add({
    name: 'preview-line',
    polyline: {
      positions: positions,
      width: 1.5,
      material: new Cesium.PolylineDashMaterialProperty({
        color: Cesium.Color.fromCssColorString(ROUTE_LINE_COLOR_CSS).withAlpha(ROUTE_LINE_ALPHA * 0.7),
        dashLength: 8.0
      }),
      clampToGround: false
    }
  });

  return newPreviewLineEntity;
}

/**
 * 清除预览线
 * @param {Object} viewer - Cesium viewer 实例
 * @param {Object} previewLineEntity - 预览线实体引用
 * @returns {null}
 */
export function clearPreviewLine(viewer, previewLineEntity) {
  if (previewLineEntity && viewer) {
    viewer.entities.remove(previewLineEntity);
    return null;
  }
  return previewLineEntity;
}

/**
 * 在终点添加相机实体（带视锥体可视化）
 * @param {Object} viewer - Cesium viewer 实例
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {number} altitude - 高度
 * @param {Object} cameraConfig - 相机配置 { mode, pitch, fovH, fovV }
 */
export function addEndpointCamera(viewer, lon, lat, altitude, cameraConfig = {}) {
  if (!viewer) return null;
  return syncEndpointCameraEntities(viewer, lon, lat, altitude, cameraConfig);
}

/**
 * 添加相机视锥体可视化
 * @param {Object} viewer - Cesium viewer 实例
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {number} altitude - 高度
 * @param {number} heading - 航向角（度）
 * @param {number} pitch - 俯仰角（度）
 * @param {number} fovH - 水平视场角（度）
 * @param {number} fovV - 垂直视场角（度）
 * @param {number} range - 视锥体长度（米）
 */
export function addCameraFrustum(viewer, lon, lat, altitude, heading = 0, pitch = -90, fovH = 60, fovV = 45, range = 50) {
  if (!viewer) return null;
  return syncEndpointCameraEntities(viewer, lon, lat, altitude, {
    heading,
    pitch,
    fovH,
    fovV,
    range,
  })?.frustumEntity || null;
}

/**
 * 实时更新终点相机视锥体（不改变位置，只更新角度和FOV）
 * @param {Object} viewer - Cesium viewer 实例
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {number} altitude - 高度
 * @param {Object} cameraConfig - 相机配置 { heading, pitch, fovH, fovV, range }
 */
export function updateEndpointCameraFrustum(viewer, lon, lat, altitude, cameraConfig = {}) {
  if (!viewer) return null;
  return syncEndpointCameraEntities(viewer, lon, lat, altitude, cameraConfig);
}

export function syncCinematicMotionPath(viewer, path = [], currentPose = null) {
  if (!viewer) return null;

  const entities = getOrCreateCinematicMotionEntities(viewer);
  const normalizedPath = Array.isArray(path)
    ? path.filter((point) => (
      Number.isFinite(Number(point?.lon)) &&
      Number.isFinite(Number(point?.lat)) &&
      Number.isFinite(Number(point?.altitude ?? point?.height))
    ))
    : [];

  const normalizePose = (pose) => {
    const lon = Number(pose?.lon);
    const lat = Number(pose?.lat);
    const altitude = Number(pose?.altitude ?? pose?.height);

    if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Number.isFinite(altitude)) {
      return null;
    }

    return {
      ...pose,
      lon,
      lat,
      altitude,
      heading: Number.isFinite(Number(pose?.heading)) ? Number(pose.heading) : undefined,
      pitch: Number.isFinite(Number(pose?.pitch)) ? Number(pose.pitch) : undefined,
      roll: Number.isFinite(Number(pose?.roll)) ? Number(pose.roll) : undefined,
    };
  };

  entities.trailEntity.show = normalizedPath.length >= 2;
  entities.trailEntity.polyline.positions = normalizedPath.map((point) =>
    Cesium.Cartesian3.fromDegrees(
      Number(point.lon),
      Number(point.lat),
      Number(point.altitude ?? point.height)
    )
  );

  if (entities.droneEntity) {
    viewer.entities.remove(entities.droneEntity);
    delete entities.droneEntity;
  }

  return entities;
}

export function clearCinematicMotionPath(viewer) {
  if (!viewer) return;

  const entities = viewer.__cinematicMotionEntities;
  if (entities) {
    Object.values(entities)
      .flat()
      .filter(Boolean)
      .forEach((entity) => viewer.entities.remove(entity));
    viewer.__cinematicMotionEntities = null;
    return;
  }

  const toRemove = viewer.entities.values.filter((entity) =>
    entity.name === 'cinematic-motion-path' ||
    entity.name === 'cinematic-motion-drone'
  );
  toRemove.forEach((entity) => viewer.entities.remove(entity));
}

/**
 * 清除终点相机实体
 * @param {Object} viewer - Cesium viewer 实例
 */
export function clearEndpointCamera(viewer) {
  if (!viewer) return;
  const entities = viewer.__endpointCameraEntities;

  if (entities) {
    Object.values(entities)
      .flat()
      .filter(Boolean)
      .forEach((entity) => viewer.entities.remove(entity));
    viewer.__endpointCameraEntities = null;
  } else {
    const toRemove = viewer.entities.values.filter((e) =>
      e.name === 'endpoint-drone' ||
      e.name === 'endpoint-camera-frustum' ||
      e.name?.startsWith('endpoint-camera-frustum-')
    );
    toRemove.forEach((entity) => viewer.entities.remove(entity));
  }

  console.log('📷 已清除终点相机实体');
}

/**
 * 获取终点相机视角参数
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {number} altitude - 高度
 * @param {Object} cameraConfig - 相机配置
 * @returns {Object} 视角参数
 */
export function getEndpointCameraView(lon, lat, altitude, cameraConfig = {}) {
  return {
    destination: { lon, lat, altitude },
    orientation: {
      heading: cameraConfig.heading || 0,
      pitch: cameraConfig.pitch || -90,
      roll: 0
    }
  };
}

// ==================== FPV 视锥体（无人机第一视角）====================

const FPV_FRUSTUM_PRIMARY_COLOR = Cesium.Color.fromCssColorString('#ff6b35');
const FPV_FRUSTUM_ACCENT_COLOR = Cesium.Color.fromCssColorString('#ff9f1c');
const FPV_FRUSTUM_AXIS_COLOR = Cesium.Color.fromCssColorString('#ffbe0b');
const FPV_FILL_COLOR = Cesium.Color.fromCssColorString('#ff6b35');
const FPV_SIDE_COLORS = [
  Cesium.Color.fromCssColorString('#ff8c42').withAlpha(0.2),
  Cesium.Color.fromCssColorString('#ff7b30').withAlpha(0.13),
  Cesium.Color.fromCssColorString('#ff6a1e').withAlpha(0.1),
  Cesium.Color.fromCssColorString('#ffa55c').withAlpha(0.16),
];
const FPV_FRUSTUM_RIB_COUNT = 4;

function getOrCreateFpvFrustumEntities(viewer) {
  if (viewer.__fpvFrustumEntities) {
    return viewer.__fpvFrustumEntities;
  }

  const ribGlowMaterial = new Cesium.PolylineGlowMaterialProperty({
    glowPower: 0.24,
    taperPower: 0.16,
    color: FPV_FRUSTUM_PRIMARY_COLOR.withAlpha(0.9),
  });
  const rimGlowMaterial = new Cesium.PolylineGlowMaterialProperty({
    glowPower: 0.28,
    taperPower: 0.08,
    color: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(1),
  });
  const axisGlowMaterial = new Cesium.PolylineGlowMaterialProperty({
    glowPower: 0.18,
    taperPower: 0.3,
    color: FPV_FRUSTUM_AXIS_COLOR.withAlpha(0.96),
  });

  // 无人机模型（与终点相机一致的圆柱体）
  const droneEntity = viewer.entities.add({
    name: 'fpv-drone',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    cylinder: {
      length: 3,
      topRadius: 2,
      bottomRadius: 2,
      material: Cesium.Color.fromCssColorString('#ff9f1c').withAlpha(0.8),
      outline: true,
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 1,
    },
    label: {
      text: '🚁 FPV',
      font: 'bold 12px sans-serif',
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.fromCssColorString('#ff9f1c'),
      outlineWidth: 2,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -25),
      heightReference: Cesium.HeightReference.NONE,
      scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
      translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0),
    },
  });

  // 远平面轮廓线
  const frustumEntity = viewer.entities.add({
    name: 'fpv-camera-frustum',
    polyline: {
      positions: [],
      width: 7,
      material: rimGlowMaterial,
      clampToGround: false,
    },
  });

  // 肋线（4条，从原点到远平面四角）
  const ribs = Array.from({ length: FPV_FRUSTUM_RIB_COUNT }, (_, index) =>
    viewer.entities.add({
      name: `fpv-camera-frustum-rib-${index}`,
      polyline: {
        positions: [],
        width: 5.2,
        material: ribGlowMaterial,
        clampToGround: false,
      },
    })
  );

  // 中心轴
  const axisEntity = viewer.entities.add({
    name: 'fpv-camera-frustum-axis',
    polyline: {
      positions: [],
      width: 4.6,
      material: axisGlowMaterial,
      clampToGround: false,
    },
  });

  // 远平面填充面
  const faceEntity = viewer.entities.add({
    name: 'fpv-camera-frustum-face',
    polygon: {
      hierarchy: new Cesium.PolygonHierarchy([]),
      material: FPV_FILL_COLOR.withAlpha(0.3),
      perPositionHeight: true,
      outline: false,
    },
  });

  // 侧面多边形（4个）
  const sides = Array.from({ length: FPV_FRUSTUM_RIB_COUNT }, (_, index) =>
    viewer.entities.add({
      name: `fpv-camera-frustum-side-${index}`,
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy([]),
        material: FPV_SIDE_COLORS[index],
        perPositionHeight: true,
        outline: false,
      },
    })
  );

  // 原点
  const originEntity = viewer.entities.add({
    name: 'fpv-camera-frustum-origin',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 15,
      color: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(1),
      outlineColor: FPV_FRUSTUM_PRIMARY_COLOR.withAlpha(0.96),
      outlineWidth: 2,
    },
  });

  // 原点光晕
  const originHaloEntity = viewer.entities.add({
    name: 'fpv-camera-frustum-origin-halo',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 24,
      color: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(0.16),
      outlineColor: FPV_FRUSTUM_AXIS_COLOR.withAlpha(0.45),
      outlineWidth: 2,
    },
  });

  // 远平面角点（4个）
  const corners = Array.from({ length: FPV_FRUSTUM_RIB_COUNT }, (_, index) =>
    viewer.entities.add({
      name: `fpv-camera-frustum-corner-${index}`,
      position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
      point: {
        pixelSize: 10,
        color: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(0.98),
        outlineColor: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(0.98),
        outlineWidth: 1,
      },
    })
  );

  // 焦点
  const focusEntity = viewer.entities.add({
    name: 'fpv-camera-frustum-focus',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 13,
      color: FPV_FRUSTUM_AXIS_COLOR.withAlpha(0.98),
      outlineColor: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(1),
      outlineWidth: 2,
    },
  });

  // 焦点光晕
  const focusHaloEntity = viewer.entities.add({
    name: 'fpv-camera-frustum-focus-halo',
    position: Cesium.Cartesian3.fromDegrees(0, 0, 0),
    point: {
      pixelSize: 24,
      color: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(0.14),
      outlineColor: FPV_FRUSTUM_ACCENT_COLOR.withAlpha(0.38),
      outlineWidth: 1,
    },
  });

  // 默认隐藏所有实体
  const allEntities = [
    droneEntity, frustumEntity, ...ribs, axisEntity, faceEntity,
    ...sides, originEntity, originHaloEntity, ...corners, focusEntity, focusHaloEntity,
  ];
  allEntities.forEach((e) => { e.show = false; });

  viewer.__fpvFrustumEntities = {
    droneEntity,
    frustumEntity,
    ribs,
    axisEntity,
    faceEntity,
    sides,
    originEntity,
    originHaloEntity,
    corners,
    focusEntity,
    focusHaloEntity,
    allEntities,
  };

  return viewer.__fpvFrustumEntities;
}

/**
 * 同步 FPV 视锥体实体数据（内部复用函数）
 */
function syncFpvFrustumEntities(entities, lon, lat, altitude, heading, pitch, roll, fovH, fovV, range) {
  if (!entities) return null;

  const geometry = buildEndpointCameraFrustumGeometry(
    lon, lat, altitude,
    heading, pitch, roll, fovH, fovV, range
  );

  if (!geometry) return null;

  // 更新无人机模型
  entities.droneEntity.position = geometry.cameraPosition;
  entities.droneEntity.orientation = Cesium.Transforms.headingPitchRollQuaternion(
    geometry.cameraPosition,
    new Cesium.HeadingPitchRoll(
      Cesium.Math.toRadians(heading),
      Cesium.Math.toRadians(pitch),
      Cesium.Math.toRadians(roll)
    )
  );

  // 更新远平面轮廓
  entities.frustumEntity.polyline.positions = geometry.farPlaneLoop;

  // 更新肋线
  entities.ribs.forEach((entity, index) => {
    entity.polyline.positions = [geometry.cameraPosition, geometry.corners[index]];
  });

  // 更新中心轴
  entities.axisEntity.polyline.positions = [geometry.cameraPosition, geometry.farCenter];

  // 更新远平面填充面
  entities.faceEntity.polygon.hierarchy = new Cesium.PolygonHierarchy(geometry.corners);

  // 更新侧面多边形
  entities.sides.forEach((entity, index) => {
    entity.polygon.hierarchy = new Cesium.PolygonHierarchy(geometry.sidePolygons[index]);
  });

  // 更新原点和光晕
  entities.originEntity.position = geometry.cameraPosition;
  entities.originHaloEntity.position = geometry.cameraPosition;

  // 更新角点
  entities.corners.forEach((entity, index) => {
    entity.position = geometry.corners[index];
  });

  // 更新焦点和光晕
  entities.focusEntity.position = geometry.farCenter;
  entities.focusHaloEntity.position = geometry.farCenter;

  return entities;
}

/**
 * 更新 FPV 视锥体（无人机第一视角模式）— 橙色，使用运动朝向
 * @param {Object} viewer - Cesium viewer
 * @param {number} lon - 无人机/终点经度
 * @param {number} lat - 无人机/终点纬度
 * @param {number} altitude - 无人机/终点高度
 * @param {Object} fpvConfig - { heading, pitch, roll, fovV, range }
 */
export function updateFpvFrustum(viewer, lon, lat, altitude, fpvConfig = {}) {
  if (!viewer) return null;

  if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Number.isFinite(altitude)) {
    return null;
  }

  const entities = getOrCreateFpvFrustumEntities(viewer);
  entities.allEntities.forEach((e) => { e.show = true; });

  // 使用传入的 heading/pitch 更新视锥体朝向
  const heading = readFiniteNumber(fpvConfig.heading, 0);
  const pitch = readFiniteNumber(fpvConfig.pitch, -40);
  const roll = readFiniteNumber(fpvConfig.roll, 0);
  const fovV = readPositiveNumber(fpvConfig.fovV, 38);
  const fovH = fovV * 1.6;
  const range = Math.max(60, readPositiveNumber(fpvConfig.range, 80));

  return syncFpvFrustumEntities(entities, lon, lat, altitude, heading, pitch, roll, fovH, fovV, range);
}

/**
 * 显示/隐藏 FPV 视锥体（橙色）
 */
export function setFpvFrustumVisibility(viewer, visible) {
  if (!viewer) return;
  const entities = viewer.__fpvFrustumEntities;
  if (!entities) return;
  entities.allEntities.forEach((e) => { e.show = visible; });
}

// ==================== 规划标记点（起点/终点） ====================

const PLANNING_MARKER_COLORS = {
  start: { fill: '#00ff88', outline: '#00cc6a', glow: '#00ff8844' },
  goal: { fill: '#ff6b6b', outline: '#cc5555', glow: '#ff6b6b44' },
};

/**
 * 在指定位置绘制规划标记点（起点/终点）
 * @param {Object} viewer - Cesium viewer
 * @param {'start'|'goal'} type - 标记类型
 * @param {number} lon - 经度
 * @param {number} lat - 纬度
 * @param {number} altitude - 高度
 * @returns {Object|null} 创建的实体集合
 */
export function drawPlanningMarker(viewer, type, lon, lat, altitude = 0) {
  if (!viewer) return null;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;

  const colors = PLANNING_MARKER_COLORS[type] || PLANNING_MARKER_COLORS.start;
  const label = type === 'start' ? '起点' : '终点';
  const entityName = `planning-marker-${type}`;
  const safeAltitude = Number.isFinite(altitude) ? altitude : 0;
  const position = Cesium.Cartesian3.fromDegrees(lon, lat, safeAltitude);

  // 清除旧标记
  clearPlanningMarker(viewer, type);

  const marker = type === 'start'
    ? addGroundStartPoint(viewer, {
        name: entityName,
        position,
        color: colors.fill,
        pixelSize: 14,
        label: {
          text: label,
          font: 'bold 14px sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString(colors.outline),
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -20),
          heightReference: Cesium.HeightReference.NONE,
          scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
          translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0),
        },
      })
    : addGroundMarker(viewer, {
        name: entityName,
        position,
        color: colors.fill,
        pinWidth: 32,
        pinHeight: 44,
        ringWidth: 58,
        ringHeight: 23,
        markerScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.18, 1.5e7, 0.5),
        ringScaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.0, 1.5e7, 0.42),
        label: {
          text: label,
          font: 'bold 14px sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString(colors.outline),
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -38),
          heightReference: Cesium.HeightReference.NONE,
          scaleByDistance: new Cesium.NearFarScalar(1.5e2, 1.2, 1.5e7, 0.4),
          translucencyByDistance: new Cesium.NearFarScalar(1.5e7, 1.0, 2.5e7, 0.0),
        },
      });

  viewer.scene.requestRender();
  return { marker };
}

/**
 * 清除指定类型的规划标记点
 * @param {Object} viewer - Cesium viewer
 * @param {'start'|'goal'} type - 标记类型
 */
export function clearPlanningMarker(viewer, type) {
  if (!viewer) return;
  const entityName = `planning-marker-${type}`;
  const toRemove = viewer.entities.values.filter((entity) =>
    entity.name === entityName || entity.name === `${entityName}-ground-ring`
  );
  toRemove.forEach((entity) => viewer.entities.remove(entity));
}

/**
 * 清除所有规划标记点
 * @param {Object} viewer - Cesium viewer
 */
export function clearAllPlanningMarkers(viewer) {
  if (!viewer) return;
  ['start', 'goal'].forEach((type) => clearPlanningMarker(viewer, type));
}

/**
 * 清除 FPV 视锥体
 */
export function clearFpvFrustum(viewer) {
  if (!viewer) return;

  const entities = viewer.__fpvFrustumEntities;
  if (entities) {
    entities.allEntities
      .filter(Boolean)
      .forEach((entity) => viewer.entities.remove(entity));
    viewer.__fpvFrustumEntities = null;
  } else {
    const toRemove = viewer.entities.values.filter((e) =>
      e.name === 'fpv-drone' ||
      e.name === 'fpv-camera-frustum' ||
      e.name?.startsWith('fpv-camera-frustum-')
    );
    toRemove.forEach((entity) => viewer.entities.remove(entity));
  }
}
