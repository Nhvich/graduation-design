const EARTH_RADIUS_METERS = 6371000;
const EDGE_PRESERVE_COUNT = 3;

function toRadians(value) {
  return (Number(value) || 0) * Math.PI / 180;
}

function roundValue(value, digits = 2) {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(digits));
}

function projectPoint(point, originLatRad) {
  const lonRad = toRadians(point?.lon);
  const latRad = toRadians(point?.lat);

  return {
    x: EARTH_RADIUS_METERS * lonRad * Math.cos(originLatRad),
    y: EARTH_RADIUS_METERS * latRad,
  };
}

function perpendicularDistance(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }

  const numerator = Math.abs(
    dy * point.x - dx * point.y + end.x * start.y - end.y * start.x
  );
  const denominator = Math.hypot(dx, dy);

  return denominator === 0 ? 0 : numerator / denominator;
}

function distanceBetweenPointsMeters(start, end) {
  const startLat = toRadians(start?.lat);
  const endLat = toRadians(end?.lat);
  const dLat = endLat - startLat;
  const dLon = toRadians((end?.lon || 0) - (start?.lon || 0));
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(startLat) * Math.cos(endLat) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
}

function computeTurnAngleDegrees(previousPoint, currentPoint, nextPoint, originLatRad) {
  const previous = projectPoint(previousPoint, originLatRad);
  const current = projectPoint(currentPoint, originLatRad);
  const next = projectPoint(nextPoint, originLatRad);
  const vectorA = {
    x: previous.x - current.x,
    y: previous.y - current.y,
  };
  const vectorB = {
    x: next.x - current.x,
    y: next.y - current.y,
  };
  const magnitudeA = Math.hypot(vectorA.x, vectorA.y);
  const magnitudeB = Math.hypot(vectorB.x, vectorB.y);

  if (magnitudeA < 1e-6 || magnitudeB < 1e-6) {
    return 180;
  }

  const cosine = (vectorA.x * vectorB.x + vectorA.y * vectorB.y) / (magnitudeA * magnitudeB);
  const normalizedCosine = Math.min(1, Math.max(-1, cosine));

  return Math.acos(normalizedCosine) * 180 / Math.PI;
}

function douglasPeuckerRecursive(projectedPoints, startIndex, endIndex, epsilon, keepSet) {
  if (endIndex <= startIndex + 1) {
    return;
  }

  let maxDistance = -1;
  let maxIndex = startIndex;

  for (let index = startIndex + 1; index < endIndex; index += 1) {
    const distance = perpendicularDistance(
      projectedPoints[index],
      projectedPoints[startIndex],
      projectedPoints[endIndex]
    );

    if (distance > maxDistance) {
      maxDistance = distance;
      maxIndex = index;
    }
  }

  if (maxDistance > epsilon) {
    keepSet.add(maxIndex);
    douglasPeuckerRecursive(projectedPoints, startIndex, maxIndex, epsilon, keepSet);
    douglasPeuckerRecursive(projectedPoints, maxIndex, endIndex, epsilon, keepSet);
  }
}

export function simplifyRouteDouglasPeucker(waypoints = [], toleranceMeters = 10) {
  if (!Array.isArray(waypoints) || waypoints.length <= 2) {
    return Array.isArray(waypoints) ? [...waypoints] : [];
  }

  const safeTolerance = Math.max(0.5, Number(toleranceMeters) || 10);
  const avgLatRad = waypoints.reduce((sum, point) => sum + toRadians(point?.lat), 0) / waypoints.length;
  const projectedPoints = waypoints.map((point) => projectPoint(point, avgLatRad));
  const keepSet = new Set();
  const preserveCount = Math.min(EDGE_PRESERVE_COUNT, waypoints.length - 1);

  for (let index = 0; index <= preserveCount; index += 1) {
    keepSet.add(index);
  }

  for (let index = waypoints.length - 1; index >= Math.max(0, waypoints.length - 1 - preserveCount); index -= 1) {
    keepSet.add(index);
  }

  douglasPeuckerRecursive(projectedPoints, 0, waypoints.length - 1, safeTolerance, keepSet);

  return Array.from(keepSet)
    .sort((left, right) => left - right)
    .map((index) => ({ ...waypoints[index] }));
}

function smoothRouteForFlight(waypoints = [], toleranceMeters = 10) {
  if (!Array.isArray(waypoints) || waypoints.length <= 2) {
    return Array.isArray(waypoints) ? [...waypoints] : [];
  }

  const averageLatRad = waypoints.reduce((sum, point) => sum + toRadians(point?.lat), 0) / waypoints.length;
  const minSegmentLengthMeters = Math.max(6, toleranceMeters * 0.9);
  const maxPointDeviationMeters = Math.max(1.5, toleranceMeters * 0.55);
  const minTurnAngleDegrees = 165;
  let smoothedWaypoints = waypoints.map((point) => ({ ...point }));
  let hasChanges = true;

  while (hasChanges && smoothedWaypoints.length > 2) {
    hasChanges = false;
    const nextWaypoints = [smoothedWaypoints[0]];

    for (let index = 1; index < smoothedWaypoints.length - 1; index += 1) {
      const protectedLeadingPoint = index <= EDGE_PRESERVE_COUNT;
      const protectedTrailingPoint = index >= smoothedWaypoints.length - 1 - EDGE_PRESERVE_COUNT;

      if (protectedLeadingPoint || protectedTrailingPoint) {
        nextWaypoints.push(smoothedWaypoints[index]);
        continue;
      }

      const previousPoint = nextWaypoints[nextWaypoints.length - 1];
      const currentPoint = smoothedWaypoints[index];
      const nextPoint = smoothedWaypoints[index + 1];
      const previousProjected = projectPoint(previousPoint, averageLatRad);
      const currentProjected = projectPoint(currentPoint, averageLatRad);
      const nextProjected = projectPoint(nextPoint, averageLatRad);
      const previousDistance = distanceBetweenPointsMeters(previousPoint, currentPoint);
      const nextDistance = distanceBetweenPointsMeters(currentPoint, nextPoint);
      const deviationMeters = perpendicularDistance(
        currentProjected,
        previousProjected,
        nextProjected
      );
      const turnAngleDegrees = computeTurnAngleDegrees(
        previousPoint,
        currentPoint,
        nextPoint,
        averageLatRad
      );
      const isShortSegment = previousDistance < minSegmentLengthMeters || nextDistance < minSegmentLengthMeters;
      const isNearStraight = turnAngleDegrees >= minTurnAngleDegrees;

      if ((isShortSegment && deviationMeters <= maxPointDeviationMeters) || isNearStraight) {
        hasChanges = true;
        continue;
      }

      nextWaypoints.push(currentPoint);
    }

    nextWaypoints.push(smoothedWaypoints[smoothedWaypoints.length - 1]);
    smoothedWaypoints = nextWaypoints;
  }

  return smoothedWaypoints;
}

export function computeRouteLengthMeters(waypoints = []) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return 0;
  }

  let total = 0;

  for (let index = 1; index < waypoints.length; index += 1) {
    const prev = waypoints[index - 1];
    const next = waypoints[index];
    const dLat = toRadians((next?.lat || 0) - (prev?.lat || 0));
    const dLon = toRadians((next?.lon || 0) - (prev?.lon || 0));
    const prevLat = toRadians(prev?.lat);
    const nextLat = toRadians(next?.lat);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(prevLat) * Math.cos(nextLat) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    total += EARTH_RADIUS_METERS * c;
  }

  return total;
}

export function buildRouteSimplificationComparison(waypoints = [], toleranceMeters = 10) {
  const originalWaypoints = Array.isArray(waypoints) ? waypoints.map((point) => ({ ...point })) : [];
  const simplifiedWaypoints = smoothRouteForFlight(
    simplifyRouteDouglasPeucker(originalWaypoints, toleranceMeters),
    toleranceMeters
  );
  const originalCount = originalWaypoints.length;
  const simplifiedCount = simplifiedWaypoints.length;
  const removedCount = Math.max(0, originalCount - simplifiedCount);
  const reductionRate = originalCount > 0 ? (removedCount / originalCount) * 100 : 0;
  const originalDistanceMeters = computeRouteLengthMeters(originalWaypoints);
  const simplifiedDistanceMeters = computeRouteLengthMeters(simplifiedWaypoints);
  const distanceDeltaMeters = simplifiedDistanceMeters - originalDistanceMeters;
  const distanceDeltaRate = originalDistanceMeters > 0
    ? (distanceDeltaMeters / originalDistanceMeters) * 100
    : 0;

  return {
    toleranceMeters: roundValue(toleranceMeters, 1),
    originalWaypoints,
    simplifiedWaypoints,
    originalCount,
    simplifiedCount,
    removedCount,
    reductionRate: roundValue(reductionRate, 1),
    originalDistanceMeters: roundValue(originalDistanceMeters, 2),
    simplifiedDistanceMeters: roundValue(simplifiedDistanceMeters, 2),
    distanceDeltaMeters: roundValue(distanceDeltaMeters, 2),
    distanceDeltaRate: roundValue(distanceDeltaRate, 2),
    hasReduction: simplifiedCount < originalCount,
  };
}
