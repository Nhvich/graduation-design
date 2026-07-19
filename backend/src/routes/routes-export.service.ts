import { Injectable, Logger } from '@nestjs/common';
import AdmZip from 'adm-zip';
import { spawn } from 'child_process';
import * as fs from 'fs';
import { join } from 'path';
import { Route } from './entities/route.entity';

const KML_MIME_TYPE = 'application/vnd.google-earth.kml+xml';
const KMZ_MIME_TYPE = 'application/vnd.google-earth.kmz';
const WPML_MIME_TYPE = 'application/xml';
const INVALID_ROUTE_NAME_CHARS = /[<>:"/\\|?*._\u0000-\u001F]/g;
const DEFAULT_RELATIVE_HEIGHT_MARGIN = 50;
const MIN_SAFE_EXECUTE_HEIGHT = 50;
const MAX_TAKEOFF_TO_FIRST_WAYPOINT_DISTANCE_METERS = 5000;

type RouteWaypoint = {
  lon: number;
  lat: number;
  altitude: number;
  heading?: number;
  pitch?: number;
  roll?: number;
};

type RouteTakeoffPoint = {
  lon: number;
  lat: number;
  altitude: number;
  aglHeight?: number;
};

type ExportWaypoint = {
  waypoint_id: number;
  contour_id: number;
  prev_waypoint_id: number | null;
  next_waypoint_id: number | null;
  latitude: number;
  longitude: number;
  altitude: number;
  gsd: number;
  gimbal_pitch: number;
  direction: number;
  heading_mode?: string;
  is_contour_closed: boolean;
  globalShootHeight: number;
  AGLheight: number;
  relativeHeight: number;
};

@Injectable()
export class RoutesExportService {
  private readonly logger = new Logger(RoutesExportService.name);

  getTemplateKmlMimeType() {
    return KML_MIME_TYPE;
  }

  getWpmlMimeType() {
    return WPML_MIME_TYPE;
  }

  getKmzMimeType() {
    return KMZ_MIME_TYPE;
  }

  createTemplateKmlFilename(routeName: string) {
    return this.createDownloadFilename(routeName, '-template.kml');
  }

  createWpmlFilename(routeName: string) {
    return this.createDownloadFilename(routeName, '-waylines.wpml');
  }

  createKmzFilename(routeName: string) {
    return this.createDownloadFilename(routeName, '.kmz');
  }

  normalizeFlightSpeed(value: string | number | undefined, fallback = 7) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    return Math.min(20, Math.max(1, parsed));
  }

  async exportRouteToTemplateKml(route: Route, flightSpeed = 7): Promise<Buffer> {
    const taskName = this.sanitizeRouteName(route.name || '航线');
    const payload = this.buildGeneratorPayload(route, flightSpeed, 'template-kml');
    return this.runPythonGenerator(
      'generate_template_kml.py',
      `${taskName}-template-kml-input.json`,
      `${taskName}-template.kml`,
      payload,
      taskName,
    );
  }

  async exportRouteToWpml(route: Route, flightSpeed = 7): Promise<Buffer> {
    const taskName = this.sanitizeRouteName(route.name || '航线');
    const payload = this.buildGeneratorPayload(route, flightSpeed, 'wpml');
    return this.runPythonGenerator(
      'generate_waylines_wpml.py',
      `${taskName}-wpml-input.json`,
      `${taskName}-waylines.wpml`,
      payload,
      taskName,
    );
  }

  async exportRouteToKmz(route: Route, flightSpeed = 7): Promise<Buffer> {
    const taskName = this.sanitizeRouteName(route.name || '航线');
    const payload = this.buildGeneratorPayload(route, flightSpeed, 'kmz');
    const zip = new AdmZip();
    zip.addFile(
      'wpmz/template.kml',
      await this.runPythonGenerator(
        'generate_template_kml.py',
        `${taskName}-template-kml-input.json`,
        `${taskName}-template.kml`,
        payload,
        taskName,
      ),
    );
    zip.addFile(
      'wpmz/waylines.wpml',
      await this.runPythonGenerator(
        'generate_waylines_wpml.py',
        `${taskName}-wpml-input.json`,
        `${taskName}-waylines.wpml`,
        payload,
        taskName,
      ),
    );
    return zip.toBuffer();
  }

  private sanitizeRouteName(value: string | undefined) {
    const safeName = String(value || 'route')
      .trim()
      .replace(INVALID_ROUTE_NAME_CHARS, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/\.+$/g, '');

    return safeName || 'route';
  }

  normalizeDownloadFilename(filename: string | undefined, fallbackExtension = '.kml') {
    const rawName = String(filename || '').trim();
    const matchedExtension = rawName.match(/(\.[^.]+)$/);
    const extension = matchedExtension?.[1] || fallbackExtension;
    const basename = matchedExtension
      ? rawName.slice(0, -matchedExtension[1].length)
      : rawName;

    return `${this.sanitizeRouteName(basename || 'route')}${extension}`;
  }

  private createDownloadFilename(routeName: string | undefined, extension: string) {
    return `${this.sanitizeRouteName(routeName)}${extension}`;
  }

  private roundValue(value: number, digits = 8) {
    if (!Number.isFinite(value)) return 0;
    return Number(value.toFixed(digits));
  }

  private normalizeWaypointRecord(waypoint: Record<string, any> | null | undefined): RouteWaypoint | null {
    const lon = Number(waypoint?.lon ?? waypoint?.longitude);
    const lat = Number(waypoint?.lat ?? waypoint?.latitude);
    const altitude = Number(waypoint?.altitude ?? waypoint?.height);

    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      return null;
    }

    const normalized: RouteWaypoint = {
      lon: this.roundValue(lon, 8),
      lat: this.roundValue(lat, 8),
      altitude: this.roundValue(Number.isFinite(altitude) ? altitude : 100, 3),
    };

    const heading = Number(waypoint?.heading ?? waypoint?.yaw ?? waypoint?.direction);
    const pitch = Number(waypoint?.pitch ?? waypoint?.gimbal_pitch);
    const roll = Number(waypoint?.roll);

    if (Number.isFinite(heading)) {
      normalized.heading = this.roundValue(heading, 2);
    }
    if (Number.isFinite(pitch)) {
      normalized.pitch = this.roundValue(pitch, 2);
    }
    if (Number.isFinite(roll)) {
      normalized.roll = this.roundValue(roll, 2);
    }

    return normalized;
  }

  private normalizeWaypoints(waypoints: Array<Record<string, any>> | null | undefined): RouteWaypoint[] {
    if (!Array.isArray(waypoints)) {
      return [];
    }

    return waypoints
      .map((waypoint) => this.normalizeWaypointRecord(waypoint))
      .filter((waypoint): waypoint is RouteWaypoint => Boolean(waypoint));
  }

  private ensureExportableWaypoints(route: Route) {
    const waypoints = this.normalizeWaypoints(route.waypoints);

    if (waypoints.length < 2) {
      throw new Error('航线至少需要 2 个有效航点才能导出。');
    }

    return waypoints;
  }

  private dedupeWaypoints(waypoints: RouteWaypoint[]) {
    const seen = new Set<string>();
    const result: RouteWaypoint[] = [];

    waypoints.forEach((waypoint) => {
      const key = `${waypoint.lon.toFixed(8)}:${waypoint.lat.toFixed(8)}:${waypoint.altitude.toFixed(2)}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(waypoint);
      }
    });

    return result;
  }

  private buildWaypointIdentityKey(waypoint: RouteWaypoint) {
    return `${waypoint.lon.toFixed(8)}:${waypoint.lat.toFixed(8)}:${waypoint.altitude.toFixed(2)}`;
  }

  private mergeWaypointSegments(baseWaypoints: RouteWaypoint[], appendedWaypoints: RouteWaypoint[]) {
    const normalizedBase = this.dedupeWaypoints(baseWaypoints);
    const normalizedAppended = this.dedupeWaypoints(appendedWaypoints);

    if (normalizedBase.length === 0) {
      return normalizedAppended;
    }

    if (normalizedAppended.length === 0) {
      return normalizedBase;
    }

    let overlapCount = 0;
    const maxOverlap = Math.min(normalizedBase.length, normalizedAppended.length);

    for (let size = maxOverlap; size >= 1; size -= 1) {
      let matched = true;

      for (let index = 0; index < size; index += 1) {
        const baseWaypoint = normalizedBase[normalizedBase.length - size + index];
        const appendedWaypoint = normalizedAppended[index];

        if (this.buildWaypointIdentityKey(baseWaypoint) !== this.buildWaypointIdentityKey(appendedWaypoint)) {
          matched = false;
          break;
        }
      }

      if (matched) {
        overlapCount = size;
        break;
      }
    }

    return [...normalizedBase, ...normalizedAppended.slice(overlapCount)];
  }

  private extractMotionPathFromTrack(track: Array<Record<string, any>> | null | undefined) {
    if (!Array.isArray(track)) {
      return [];
    }

    const motionPathEntry = [...track]
      .reverse()
      .find((entry) => Array.isArray(entry?.details?.motionPath) && entry.details.motionPath.length > 0);

    if (motionPathEntry) {
      return this.dedupeWaypoints(this.normalizeWaypoints(motionPathEntry.details.motionPath));
    }

    const poseSamples = track
      .map((entry) => entry?.dronePose || entry?.details?.dronePose || null)
      .filter(Boolean);

    return this.dedupeWaypoints(this.normalizeWaypoints(poseSamples));
  }

  private resolveExportRouteWaypoints(route: Route) {
    const routeWaypoints = this.dedupeWaypoints(this.normalizeWaypoints(route.waypoints));
    const storedMotionPathWaypoints = this.dedupeWaypoints(this.normalizeWaypoints(route.motion_path));
    const motionPathWaypoints = storedMotionPathWaypoints.length >= 2
      ? storedMotionPathWaypoints
      : this.extractMotionPathFromTrack(route.camera_track);
    const exportWaypoints = motionPathWaypoints.length >= 2
      ? this.mergeWaypointSegments(routeWaypoints, motionPathWaypoints)
      : routeWaypoints;

    if (exportWaypoints.length < 2) {
      throw new Error('航线至少需要 2 个有效航点才能导出。');
    }

    return {
      routeWaypoints,
      exportWaypoints,
      usesMotionPath: motionPathWaypoints.length >= 2,
    };
  }

  private normalizeCameraTarget(
    cameraConfig: Record<string, any> | null | undefined,
  ): RouteWaypoint | null {
    return this.normalizeWaypointRecord({
      lon: cameraConfig?.lon,
      lat: cameraConfig?.lat,
      altitude: cameraConfig?.altitude,
    });
  }

  private computeBearingDegrees(from: RouteWaypoint, to: RouteWaypoint) {
    const startLat = from.lat * Math.PI / 180;
    const endLat = to.lat * Math.PI / 180;
    const deltaLon = (to.lon - from.lon) * Math.PI / 180;
    const y = Math.sin(deltaLon) * Math.cos(endLat);
    const x = Math.cos(startLat) * Math.sin(endLat) -
      Math.sin(startLat) * Math.cos(endLat) * Math.cos(deltaLon);
    const bearing = Math.atan2(y, x) * 180 / Math.PI;
    return this.roundValue((bearing + 360) % 360, 2);
  }

  private computeSurfaceDistanceMeters(
    from: Pick<RouteWaypoint, 'lon' | 'lat'>,
    to: Pick<RouteWaypoint, 'lon' | 'lat'>,
  ) {
    const earthRadiusMeters = 6371000;
    const startLat = from.lat * Math.PI / 180;
    const endLat = to.lat * Math.PI / 180;
    const deltaLat = (to.lat - from.lat) * Math.PI / 180;
    const deltaLon = (to.lon - from.lon) * Math.PI / 180;
    const a =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(startLat) * Math.cos(endLat) * Math.sin(deltaLon / 2) ** 2;
    return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private computeLookAtPitchDegrees(from: RouteWaypoint, target: RouteWaypoint) {
    const horizontalDistance = Math.max(0.001, this.computeSurfaceDistanceMeters(from, target));
    const verticalDistance = target.altitude - from.altitude;
    const pitch = Math.atan2(verticalDistance, horizontalDistance) * 180 / Math.PI;
    return this.roundValue(Math.min(30, Math.max(-90, pitch)), 1);
  }

  private normalizeTakeoffPoint(point: Record<string, any> | null | undefined): RouteTakeoffPoint | null {
    const lon = Number(point?.lon);
    const lat = Number(point?.lat);
    const altitude = Number(point?.altitude);
    const aglHeight = Number(point?.aglHeight ?? point?.agl_height);

    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      return null;
    }

    return {
      lon: this.roundValue(lon, 8),
      lat: this.roundValue(lat, 8),
      altitude: this.roundValue(Number.isFinite(altitude) ? altitude : 0, 3),
      aglHeight: this.roundValue(Number.isFinite(aglHeight) ? aglHeight : 0, 3),
    };
  }

  private estimateTakeoffReferenceAltitude(
    waypoints: RouteWaypoint[],
    takeoffPoint: RouteTakeoffPoint | null = null,
  ) {
    if (takeoffPoint && Number.isFinite(takeoffPoint.altitude)) {
      return takeoffPoint.altitude;
    }

    const minAltitude = Math.min(...waypoints.map((waypoint) => waypoint.altitude));
    return this.roundValue(minAltitude - DEFAULT_RELATIVE_HEIGHT_MARGIN, 3);
  }

  private resolveEffectiveTakeoffPoint(
    waypoints: RouteWaypoint[],
    takeoffPoint: RouteTakeoffPoint | null = null,
  ): RouteTakeoffPoint {
    const firstWaypoint = waypoints[0];

    if (!takeoffPoint) {
      return {
        lon: firstWaypoint.lon,
        lat: firstWaypoint.lat,
        altitude: this.roundValue(firstWaypoint.altitude - DEFAULT_RELATIVE_HEIGHT_MARGIN, 3),
        aglHeight: 0,
      };
    }

    const distanceToFirstWaypoint = this.computeSurfaceDistanceMeters(takeoffPoint, firstWaypoint);
    if (distanceToFirstWaypoint > MAX_TAKEOFF_TO_FIRST_WAYPOINT_DISTANCE_METERS) {
      return {
        lon: firstWaypoint.lon,
        lat: firstWaypoint.lat,
        altitude: this.roundValue(firstWaypoint.altitude - DEFAULT_RELATIVE_HEIGHT_MARGIN, 3),
        aglHeight: 0,
      };
    }

    return takeoffPoint;
  }

  private buildExportTakeoffReferencePoint(
    waypoints: RouteWaypoint[],
    takeoffPoint: RouteTakeoffPoint | null = null,
  ): RouteTakeoffPoint {
    return this.resolveEffectiveTakeoffPoint(waypoints, takeoffPoint);
  }

  private buildExportWaypoints(
    waypoints: RouteWaypoint[],
    gimbalPitchDegrees: number,
    takeoffPoint: RouteTakeoffPoint | null = null,
    lookAtTarget: RouteWaypoint | null = null,
  ): ExportWaypoint[] {
    const takeoffReferenceAltitude = this.estimateTakeoffReferenceAltitude(waypoints, takeoffPoint);

    return waypoints.map((waypoint, index) => {
      const previous = waypoints[Math.max(0, index - 1)];
      const next = waypoints[Math.min(waypoints.length - 1, index + 1)];
      const direction = lookAtTarget
        ? this.computeBearingDegrees(waypoint, lookAtTarget)
        : (
          index < waypoints.length - 1
            ? this.computeBearingDegrees(waypoint, next)
            : this.computeBearingDegrees(previous, waypoint)
        );
      const gimbalPitch = lookAtTarget
        ? this.computeLookAtPitchDegrees(waypoint, lookAtTarget)
        : gimbalPitchDegrees;
      const relativeHeight = this.roundValue(
        Math.max(
          MIN_SAFE_EXECUTE_HEIGHT,
          waypoint.altitude - takeoffReferenceAltitude,
        ),
        3,
      );

      return {
        waypoint_id: index,
        contour_id: 0,
        prev_waypoint_id: index > 0 ? index - 1 : null,
        next_waypoint_id: index < waypoints.length - 1 ? index + 1 : null,
        latitude: waypoint.lat,
        longitude: waypoint.lon,
        altitude: waypoint.altitude,
        gsd: 0,
        gimbal_pitch: gimbalPitch,
        direction,
        heading_mode: lookAtTarget ? 'smoothTransition' : 'followWayline',
        is_contour_closed: false,
        globalShootHeight: relativeHeight,
        AGLheight: relativeHeight,
        relativeHeight,
      };
    });
  }

  private formatWaypointForLog(waypoint: RouteWaypoint | RouteTakeoffPoint | null | undefined) {
    if (!waypoint) {
      return 'null';
    }

    return `(${waypoint.lon.toFixed(8)}, ${waypoint.lat.toFixed(8)}, alt=${waypoint.altitude.toFixed(3)})`;
  }

  private logExportContext(
    exportType: string,
    route: Route,
    rawTakeoffPoint: RouteTakeoffPoint | null,
    effectiveTakeoffPoint: RouteTakeoffPoint,
    exportTakeoffReferencePoint: RouteTakeoffPoint,
    firstWaypoint: RouteWaypoint,
    waypointsCount: number,
    flightSpeed: number,
  ) {
    const rawTakeoffDistance = rawTakeoffPoint
      ? this.roundValue(this.computeSurfaceDistanceMeters(rawTakeoffPoint, firstWaypoint), 2)
      : null;
    const effectiveTakeoffDistance = this.roundValue(
      this.computeSurfaceDistanceMeters(effectiveTakeoffPoint, firstWaypoint),
      2,
    );
    const exportReferenceDistance = this.roundValue(
      this.computeSurfaceDistanceMeters(exportTakeoffReferencePoint, firstWaypoint),
      2,
    );

    this.logger.log(
      [
        `[DJI导出] type=${exportType}`,
        `routeId=${route.id ?? 'unknown'}`,
        `routeName=${this.sanitizeRouteName(route.name || '航线')}`,
        `waypoints=${waypointsCount}`,
        `flightSpeed=${flightSpeed}`,
        `rawTakeoff=${this.formatWaypointForLog(rawTakeoffPoint)}`,
        `rawTakeoffToFirst=${rawTakeoffDistance === null ? 'null' : `${rawTakeoffDistance}m`}`,
        `effectiveTakeoff=${this.formatWaypointForLog(effectiveTakeoffPoint)}`,
        `effectiveTakeoffToFirst=${effectiveTakeoffDistance}m`,
        `exportTakeOffRefPoint=${this.formatWaypointForLog(exportTakeoffReferencePoint)}`,
        `exportTakeOffRefToFirst=${exportReferenceDistance}m`,
        `firstWaypoint=${this.formatWaypointForLog(firstWaypoint)}`,
      ].join(' | '),
    );
  }

  private buildGeneratorPayload(route: Route, flightSpeed: number, exportType?: string) {
    const {
      routeWaypoints,
      exportWaypoints: routeWaypointsForExport,
      usesMotionPath,
    } = this.resolveExportRouteWaypoints(route);
    const rawTakeoffPoint = this.normalizeTakeoffPoint(route.takeoff_point);
    const lookAtTarget = this.normalizeCameraTarget(route.camera_config);
    const takeoffPoint = this.resolveEffectiveTakeoffPoint(
      routeWaypointsForExport,
      rawTakeoffPoint,
    );
    const exportTakeoffReferencePoint = this.buildExportTakeoffReferencePoint(
      routeWaypointsForExport,
      takeoffPoint,
    );
    const routeCameraPitch = Number((route.camera_config || {}).pitch);
    const routeCameraPitchAngle = Number.isFinite(routeCameraPitch)
      ? (routeCameraPitch > 0 ? -Math.abs(routeCameraPitch) : routeCameraPitch)
      : -45;
    const gimbalPitchDegrees = this.roundValue(
      Math.min(30, Math.max(-90, routeCameraPitchAngle)),
      1,
    );
    const exportWaypoints = this.buildExportWaypoints(
      routeWaypointsForExport,
      gimbalPitchDegrees,
      exportTakeoffReferencePoint,
      lookAtTarget,
    );
    const takeoffReferenceAltitude = this.estimateTakeoffReferenceAltitude(
      routeWaypointsForExport,
      exportTakeoffReferencePoint,
    );
    const relativeHeights = exportWaypoints.map((waypoint) => waypoint.relativeHeight);
    const takeoffRefPointAglHeight = this.roundValue(
      Math.max(
        MIN_SAFE_EXECUTE_HEIGHT,
        routeWaypointsForExport[0].altitude - takeoffReferenceAltitude,
      ),
      2,
    );
    const globalHeight = this.roundValue(
      relativeHeights.reduce((sum, height) => sum + height, 0) / relativeHeights.length,
      2,
    );
    const safeTakeoffHeight = this.roundValue(
      Math.max(MIN_SAFE_EXECUTE_HEIGHT, Math.min(...relativeHeights)),
      2,
    );

    if (exportType) {
      this.logExportContext(
        exportType,
        route,
        rawTakeoffPoint,
        takeoffPoint,
        exportTakeoffReferencePoint,
        routeWaypointsForExport[0],
        routeWaypointsForExport.length,
        flightSpeed,
      );

      this.logger.log(
        `[DJI导出] motionPath=${usesMotionPath ? 'enabled' : 'disabled'} | lookAtTarget=${
          lookAtTarget ? this.formatWaypointForLog(lookAtTarget) : 'null'
        }`,
      );
    }

    return {
      waypoints: exportWaypoints,
      takeoff_ref_point: {
        longitude: exportTakeoffReferencePoint.lon,
        latitude: exportTakeoffReferencePoint.lat,
        altitude: takeoffReferenceAltitude,
      },
      takeoff_ref_point_agl_height: this.roundValue(
        Math.max(exportTakeoffReferencePoint.aglHeight ?? 0, takeoffRefPointAglHeight),
        3,
      ),
      task_name: this.sanitizeRouteName(route.name || '航线'),
      height_mode: 'relativeToStartPoint',
      execute_height_mode: 'relativeToStartPoint',
      global_height: globalHeight,
      mission_config: {
        flyToWaylineMode: 'safely',
        finishAction: 'goHome',
        exitOnRCLost: 'executeLostAction',
        executeRCLostAction: 'goBack',
        takeOffSecurityHeight: safeTakeoffHeight,
        globalTransitionalSpeed: flightSpeed,
        waypointSpeed: flightSpeed,
        autoFlightSpeed: flightSpeed,
      },
    };
  }

  private getScriptsDirectory() {
    return join(process.cwd(), 'scripts', 'components', 'dronePathCompute');
  }

  private getTempDirectory() {
    const tempDir = join(process.cwd(), 'temp', 'routes-export');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    return tempDir;
  }

  private async runPythonGenerator(
    scriptName: string,
    inputFilename: string,
    outputFilename: string,
    payload: Record<string, any>,
    taskName: string,
  ): Promise<Buffer> {
    const scriptPath = join(this.getScriptsDirectory(), scriptName);

    if (!fs.existsSync(scriptPath)) {
      throw new Error(`导出脚本不存在: ${scriptPath}`);
    }

    const tempDir = this.getTempDirectory();
    const inputFile = join(tempDir, inputFilename);
    const outputFile = join(tempDir, outputFilename);

    fs.writeFileSync(inputFile, JSON.stringify(payload, null, 2), { encoding: 'utf-8' });

    try {
      await this.executePythonScript(scriptPath, inputFile, outputFile, taskName);
      return fs.readFileSync(outputFile);
    } finally {
      if (fs.existsSync(inputFile)) {
        fs.unlinkSync(inputFile);
      }
      if (fs.existsSync(outputFile)) {
        fs.unlinkSync(outputFile);
      }
    }
  }

  private async executePythonScript(
    scriptPath: string,
    inputFile: string,
    outputFile: string,
    taskName: string,
  ) {
    const candidates = process.platform === 'win32'
      ? ['python', 'python3']
      : ['python3', 'python'];

    let lastError: Error | null = null;

    for (const candidate of candidates) {
      try {
        await new Promise<void>((resolve, reject) => {
          const pythonProcess = spawn(candidate, [scriptPath, inputFile, outputFile, taskName]);
          let stderrData = '';

          pythonProcess.stderr.on('data', (data) => {
            stderrData += data.toString();
          });

          pythonProcess.on('close', (code) => {
            if (code === 0) {
              resolve();
              return;
            }

            reject(new Error(`Python process failed with code ${code}: ${stderrData}`));
          });

          pythonProcess.on('error', (error) => {
            reject(error);
          });
        });

        return;
      } catch (error) {
        lastError = error as Error;
      }
    }

    throw new Error(`无法执行导出脚本: ${lastError?.message || '未知错误'}`);
  }
}
