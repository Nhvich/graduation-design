/**
 * KML/KMZ 解析工具
 * 从 KML/KMZ 文件中提取航点数据
 */
import * as xml2js from 'xml2js';
import AdmZip = require('adm-zip');

export interface Waypoint {
  lon: number;
  lat: number;
  altitude: number;
}

/**
 * 从 KML 内容中提取航点
 */
export async function extractWaypointsFromKML(kmlContent: string): Promise<Waypoint[]> {
  try {
    const parser = new xml2js.Parser();
    const result = await parser.parseStringPromise(kmlContent);

    const waypoints: Waypoint[] = [];

    // 查找 Placemark 元素
    const placemarks = findPlacemarks(result);

    for (const placemark of placemarks) {
      // 提取坐标
      const coords = extractCoordinates(placemark);
      if (coords) {
        waypoints.push(coords);
      }
    }

    // 如果没有找到 Placemark，尝试查找 LineString
    if (waypoints.length === 0) {
      const lineStringCoords = extractLineStringCoordinates(result);
      waypoints.push(...lineStringCoords);
    }

    return waypoints;
  } catch (error) {
    console.error('KML 解析失败:', error);
    return [];
  }
}

/**
 * 从 KMZ 文件中提取航点
 */
export async function extractWaypointsFromKMZ(kmzBuffer: Buffer): Promise<Waypoint[]> {
  try {
    const zip = new AdmZip(kmzBuffer);
    const zipEntries = zip.getEntries();

    // 查找 KML 文件
    const kmlEntry = zipEntries.find(entry => 
      entry.entryName.toLowerCase().endsWith('.kml')
    );

    if (!kmlEntry) {
      console.error('KMZ 中未找到 KML 文件');
      return [];
    }

    const kmlContent = kmlEntry.getData().toString('utf8');
    return await extractWaypointsFromKML(kmlContent);
  } catch (error) {
    console.error('KMZ 解析失败:', error);
    return [];
  }
}

/**
 * 从文件数据中提取航点（自动识别格式）
 */
export async function extractWaypointsFromFile(
  fileData: Buffer,
  filename: string
): Promise<Waypoint[]> {
  const isKmz = filename.toLowerCase().endsWith('.kmz');

  if (isKmz) {
    return await extractWaypointsFromKMZ(fileData);
  } else {
    const kmlContent = fileData.toString('utf8');
    return await extractWaypointsFromKML(kmlContent);
  }
}

/**
 * 查找所有 Placemark 元素
 */
function findPlacemarks(obj: any): any[] {
  const placemarks: any[] = [];

  function traverse(current: any) {
    if (!current || typeof current !== 'object') return;

    if (current.Placemark) {
      if (Array.isArray(current.Placemark)) {
        placemarks.push(...current.Placemark);
      } else {
        placemarks.push(current.Placemark);
      }
    }

    for (const key in current) {
      if (typeof current[key] === 'object') {
        traverse(current[key]);
      }
    }
  }

  traverse(obj);
  return placemarks;
}

/**
 * 从 Placemark 中提取坐标
 */
function extractCoordinates(placemark: any): Waypoint | null {
  try {
    // 尝试多种坐标格式
    
    // 格式1: Point/coordinates
    if (placemark.Point && placemark.Point[0] && placemark.Point[0].coordinates) {
      const coordStr = placemark.Point[0].coordinates[0];
      return parseCoordinateString(coordStr);
    }

    // 格式2: LookAt
    if (placemark.LookAt && placemark.LookAt[0]) {
      const lookAt = placemark.LookAt[0];
      const lon = parseFloat(lookAt.longitude?.[0] || 0);
      const lat = parseFloat(lookAt.latitude?.[0] || 0);
      const alt = parseFloat(lookAt.altitude?.[0] || 0);
      
      if (lon && lat) {
        return { lon, lat, altitude: alt };
      }
    }

    return null;
  } catch (error) {
    return null;
  }
}

/**
 * 从 LineString 中提取坐标
 */
function extractLineStringCoordinates(obj: any): Waypoint[] {
  const waypoints: Waypoint[] = [];

  function traverse(current: any) {
    if (!current || typeof current !== 'object') return;

    if (current.LineString && current.LineString[0] && current.LineString[0].coordinates) {
      const coordStr = current.LineString[0].coordinates[0];
      const coords = coordStr.trim().split(/\s+/);
      
      for (const coord of coords) {
        const wp = parseCoordinateString(coord);
        if (wp) {
          waypoints.push(wp);
        }
      }
    }

    for (const key in current) {
      if (typeof current[key] === 'object') {
        traverse(current[key]);
      }
    }
  }

  traverse(obj);
  return waypoints;
}

/**
 * 解析坐标字符串 "lon,lat,altitude"
 */
function parseCoordinateString(coordStr: string): Waypoint | null {
  try {
    const parts = coordStr.trim().split(',');
    
    if (parts.length >= 2) {
      const lon = parseFloat(parts[0]);
      const lat = parseFloat(parts[1]);
      const alt = parts.length >= 3 ? parseFloat(parts[2]) : 0;

      if (!isNaN(lon) && !isNaN(lat)) {
        return { lon, lat, altitude: alt };
      }
    }

    return null;
  } catch (error) {
    return null;
  }
}
