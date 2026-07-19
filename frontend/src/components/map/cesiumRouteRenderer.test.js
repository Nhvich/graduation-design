import * as Cesium from 'cesium';

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROUTE_ARROW_ALPHA,
  ROUTE_ARROW_PIXEL_SIZE,
  ROUTE_LINE_COLOR_CSS,
  ROUTE_LINE_ALPHA,
  ROUTE_LINE_WIDTH,
  TAKEOFF_ROUTE_LINE_COLOR_CSS,
  buildGroundMarkerBaseRingBillboardStyle,
  buildGroundMarkerPinBillboardStyle,
  buildGroundStartPointStyle,
  buildTakeoffReferencePathPoints,
  buildTakeoffRouteStyle,
  buildRouteDirectionArrowSpecs,
  buildRouteStyle,
} from './cesiumRouteRenderer.js';

test('buildRouteStyle keeps the route line yellow, semi-transparent, and within the requested width range', () => {
  assert.deepEqual(buildRouteStyle(), {
    waypointSize: 12,
    lineWidth: ROUTE_LINE_WIDTH,
    lineColor: ROUTE_LINE_COLOR_CSS,
    lineAlpha: ROUTE_LINE_ALPHA,
    arrowPixelSize: ROUTE_ARROW_PIXEL_SIZE,
    arrowAlpha: ROUTE_ARROW_ALPHA,
  });

  assert.equal(ROUTE_LINE_COLOR_CSS, '#ffd400');
  assert.equal(ROUTE_LINE_WIDTH, 4);
  assert.equal(ROUTE_LINE_ALPHA, 0.7);
  assert.equal(ROUTE_ARROW_PIXEL_SIZE, 18);
  assert.equal(ROUTE_ARROW_ALPHA, 0.7);
});

test('buildRouteDirectionArrowSpecs creates one same-color semi-transparent arrow for each route segment', () => {
  const waypoints = [
    { lon: 116.39, lat: 39.9, altitude: 120 },
    { lon: 116.4, lat: 39.9, altitude: 120 },
    { lon: 116.4, lat: 39.91, altitude: 140 },
  ];

  const specs = buildRouteDirectionArrowSpecs(waypoints);

  assert.equal(specs.length, 2);

  specs.forEach((spec, index) => {
    assert.equal(spec.name, `route-arrow-${index}`);
    assert.equal(spec.pixelSize, ROUTE_ARROW_PIXEL_SIZE);
    assert.equal(spec.colorCss, ROUTE_LINE_COLOR_CSS);
    assert.equal(spec.alpha, ROUTE_ARROW_ALPHA);
    assert.equal(Number.isFinite(spec.lon), true);
    assert.equal(Number.isFinite(spec.lat), true);
    assert.equal(Number.isFinite(spec.altitude), true);
    assert.equal(Number.isFinite(spec.rotation), true);
  });

  assert.ok(Math.abs(specs[0].lat - waypoints[0].lat) < 1e-6);
  assert.ok(specs[0].lon > waypoints[0].lon && specs[0].lon < waypoints[1].lon);
  assert.ok(Math.abs(specs[1].lon - waypoints[1].lon) < 1e-6);
  assert.ok(specs[1].lat > waypoints[1].lat && specs[1].lat < waypoints[2].lat);
});

test('buildTakeoffRouteStyle mirrors the main route style but uses a light-green line color', () => {
  assert.deepEqual(buildTakeoffRouteStyle(), {
    waypointSize: 12,
    lineWidth: ROUTE_LINE_WIDTH,
    lineColor: TAKEOFF_ROUTE_LINE_COLOR_CSS,
    lineAlpha: ROUTE_LINE_ALPHA,
    arrowPixelSize: ROUTE_ARROW_PIXEL_SIZE,
    arrowAlpha: ROUTE_ARROW_ALPHA,
  });

  assert.equal(TAKEOFF_ROUTE_LINE_COLOR_CSS, '#b7f7c3');
});

test('buildTakeoffReferencePathPoints creates an ascent bend before linking toward the first waypoint', () => {
  const points = buildTakeoffReferencePathPoints(
    { lon: 120.1, lat: 30.2, altitude: 60 },
    { lon: 120.3, lat: 30.4, altitude: 70 }
  );

  assert.deepEqual(points, [
    { lon: 120.1, lat: 30.2, altitude: 60 },
    { lon: 120.1, lat: 30.2, altitude: 80 },
    { lon: 120.3, lat: 30.4, altitude: 80 },
  ]);
});

test('buildGroundMarkerPinBillboardStyle creates a pin billboard anchored to the bottom point', () => {
  const scaleByDistance = new Cesium.NearFarScalar(1.5e2, 1.4, 1.5e7, 0.45);
  const markerStyle = buildGroundMarkerPinBillboardStyle({
    color: '#00ff88',
    width: 32,
    height: 44,
    scaleByDistance,
  });

  assert.equal(markerStyle.width, 32);
  assert.equal(markerStyle.height, 44);
  assert.equal(
    Cesium.Color.equals(markerStyle.color, Cesium.Color.fromCssColorString('#00ff88')),
    true
  );
  assert.equal(markerStyle.verticalOrigin, Cesium.VerticalOrigin.BOTTOM);
  assert.equal(markerStyle.horizontalOrigin, Cesium.HorizontalOrigin.CENTER);
  assert.equal(markerStyle.heightReference, Cesium.HeightReference.NONE);
  assert.equal(markerStyle.scaleByDistance, undefined);
});

test('buildGroundMarkerBaseRingBillboardStyle creates a soft circular base ring under the marker', () => {
  const scaleByDistance = new Cesium.NearFarScalar(1.5e2, 1.4, 1.5e7, 0.45);
  const ringStyle = buildGroundMarkerBaseRingBillboardStyle({
    color: '#00ff88',
    width: 56,
    height: 22,
    alpha: 0.36,
    scaleByDistance,
  });

  assert.equal(ringStyle.width, 56);
  assert.equal(ringStyle.height, 22);
  assert.equal(ringStyle.verticalOrigin, Cesium.VerticalOrigin.CENTER);
  assert.equal(ringStyle.horizontalOrigin, Cesium.HorizontalOrigin.CENTER);
  assert.equal(ringStyle.heightReference, Cesium.HeightReference.NONE);
  assert.equal(ringStyle.scaleByDistance, undefined);
  assert.equal(Math.round(ringStyle.color.alpha * 100), 36);
});

test('buildGroundStartPointStyle creates a fixed-size start point without billboard scaling', () => {
  const pointStyle = buildGroundStartPointStyle({
    pixelSize: 12,
    color: '#00ff88',
  });

  assert.equal(pointStyle.pixelSize, 12);
  assert.equal(
    Cesium.Color.equals(pointStyle.color, Cesium.Color.fromCssColorString('#00ff88')),
    true
  );
  assert.equal(
    Cesium.Color.equals(pointStyle.outlineColor, Cesium.Color.WHITE),
    true
  );
  assert.equal(pointStyle.outlineWidth, 2);
  assert.equal(pointStyle.heightReference, Cesium.HeightReference.NONE);
  assert.equal(pointStyle.scaleByDistance, undefined);
});
