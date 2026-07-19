export const KML_MIME_TYPE = 'application/vnd.google-earth.kml+xml';

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\u0000-\u001F]/g;

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function createKmlFilename(routeName) {
  const safeName = String(routeName || '航线')
    .trim()
    .replace(INVALID_FILENAME_CHARS, '_')
    .replace(/\.+$/g, '');

  return `${safeName || '航线'}.kml`;
}

export function buildRouteKml(route) {
  const waypoints = route.waypoints || [];
  const coordinates = waypoints
    .map((waypoint) => `${waypoint.lon},${waypoint.lat},${waypoint.altitude}`)
    .join(' ');

  const waypointPlacemarks = waypoints
    .map((waypoint, index) => `
    <Placemark>
      <name>航点 ${index + 1}</name>
      <description>经度: ${escapeXml(waypoint.lon)}&#10;纬度: ${escapeXml(waypoint.lat)}&#10;高度: ${escapeXml(waypoint.altitude)}m</description>
      <Point>
        <coordinates>${waypoint.lon},${waypoint.lat},${waypoint.altitude}</coordinates>
        <altitudeMode>absolute</altitudeMode>
      </Point>
    </Placemark>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(route.name)}</name>
    <description>航线包含 ${waypoints.length} 个航点</description>

    <Placemark>
      <name>${escapeXml(route.name)}</name>
      <description>航线轨迹</description>
      <Style>
        <LineStyle>
          <color>ff00d4ff</color>
          <width>4</width>
        </LineStyle>
      </Style>
      <LineString>
        <coordinates>${coordinates}</coordinates>
        <altitudeMode>absolute</altitudeMode>
      </LineString>
    </Placemark>
${waypointPlacemarks}
  </Document>
</kml>`;
}
