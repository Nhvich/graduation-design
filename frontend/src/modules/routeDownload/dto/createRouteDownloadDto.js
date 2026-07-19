const TEMP_ROUTE_ID_PREFIX = 'route-';
const DEFAULT_ALTITUDE = 100;
const DEFAULT_ROUTE_NAME = '未命名航线';

function normalizeWaypoint(waypoint, index) {
  const lon = Number(waypoint?.lon);
  const lat = Number(waypoint?.lat);
  const altitude = Number(waypoint?.altitude);

  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return null;
  }

  return {
    id: waypoint?.id || `wp-${index + 1}`,
    lon,
    lat,
    altitude: Number.isFinite(altitude) ? altitude : DEFAULT_ALTITUDE,
  };
}

export function createRouteDownloadDto(route = {}) {
  const id = route?.id == null ? null : String(route.id);
  const name = typeof route?.name === 'string' && route.name.trim()
    ? route.name.trim()
    : DEFAULT_ROUTE_NAME;
  const filename = typeof route?.filename === 'string' && route.filename.trim()
    ? route.filename.trim()
    : null;
  const waypoints = Array.isArray(route?.waypoints)
    ? route.waypoints
      .map((waypoint, index) => normalizeWaypoint(waypoint, index))
      .filter(Boolean)
    : [];

  return {
    id,
    name,
    filename,
    waypoints,
    hasWaypoints: waypoints.length > 0,
    canDownloadStoredFile: Boolean(id && !id.startsWith(TEMP_ROUTE_ID_PREFIX) && filename),
  };
}
