const DEFAULT_SLOPE_METADATA_URL = '/dem/zykj_DEM_slope.meta.json';

let cachedSlopeRasterPromise;

function roundValue(value, digits = 3) {
  if (!Number.isFinite(value)) return 0;
  return Number(value.toFixed(digits));
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load slope raster image: ${url}`));
    image.src = url;
  });
}

async function loadSlopeRaster(metadataUrl = DEFAULT_SLOPE_METADATA_URL) {
  if (!cachedSlopeRasterPromise) {
    cachedSlopeRasterPromise = (async () => {
      const metadataResponse = await fetch(metadataUrl);
      if (!metadataResponse.ok) {
        throw new Error(`Failed to load slope raster metadata (${metadataResponse.status}).`);
      }

      const metadata = await metadataResponse.json();
      const image = await loadImage(metadata.imageUrl || '/dem/zykj_DEM_slope.png');
      const width = Number(metadata.width) || image.naturalWidth || image.width;
      const height = Number(metadata.height) || image.naturalHeight || image.height;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        throw new Error('Unable to create 2D canvas context for slope raster decoding.');
      }

      context.drawImage(image, 0, 0, width, height);
      const imageData = context.getImageData(0, 0, width, height);

      return {
        metadata,
        width,
        height,
        data: imageData.data,
      };
    })().catch((error) => {
      cachedSlopeRasterPromise = undefined;
      throw error;
    });
  }

  return cachedSlopeRasterPromise;
}

export function sampleSlopeDegrees(lon, lat, slopeRaster) {
  if (!slopeRaster?.metadata || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    return undefined;
  }

  const {
    minLon,
    maxLon,
    minLat,
    maxLat,
    scaleMin = 0,
    scaleMax = 90,
  } = slopeRaster.metadata;
  const { width, height, data } = slopeRaster;

  if (
    !Number.isFinite(minLon) ||
    !Number.isFinite(maxLon) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat) ||
    lon < minLon ||
    lon > maxLon ||
    lat < minLat ||
    lat > maxLat
  ) {
    return undefined;
  }

  const xRatio = width > 1 ? (lon - minLon) / (maxLon - minLon) : 0;
  const yRatio = height > 1 ? (maxLat - lat) / (maxLat - minLat) : 0;
  const x = Math.min(width - 1, Math.max(0, Math.round(xRatio * (width - 1))));
  const y = Math.min(height - 1, Math.max(0, Math.round(yRatio * (height - 1))));
  const pixelOffset = (y * width + x) * 4;
  const normalizedValue = data[pixelOffset] / 255;
  const slopeDegrees = scaleMin + normalizedValue * (scaleMax - scaleMin);

  return roundValue(slopeDegrees, 3);
}

export async function annotateGridModelWithSlope(gridModel, options = {}) {
  const grid = gridModel?.grid;
  if (!Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0])) {
    throw new Error('annotateGridModelWithSlope requires a valid gridModel.grid.');
  }

  const {
    metadataUrl = DEFAULT_SLOPE_METADATA_URL,
  } = options;

  const slopeRaster = await loadSlopeRaster(metadataUrl);
  const nx = grid.length;
  const ny = grid[0].length;
  const slopeMap = Array.from({ length: nx }, () => new Array(ny).fill(undefined));
  let sampledCount = 0;

  for (let ix = 0; ix < nx; ix += 1) {
    for (let iy = 0; iy < ny; iy += 1) {
      const cell = grid[ix][iy];
      const slopeDegrees = sampleSlopeDegrees(cell?.lon, cell?.lat, slopeRaster);

      if (Number.isFinite(slopeDegrees)) {
        cell.slopeDegrees = slopeDegrees;
        slopeMap[ix][iy] = slopeDegrees;
        sampledCount += 1;
      } else {
        cell.slopeDegrees = undefined;
      }
    }
  }

  gridModel.slopeMap = slopeMap;
  gridModel.slopeMetadata = slopeRaster.metadata;
  gridModel.slopeSampleCount = sampledCount;

  return {
    slopeMap,
    sampledCount,
    metadata: slopeRaster.metadata,
  };
}
