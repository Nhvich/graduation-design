import { routesApi } from '@/utils/api';
import { createRouteDownloadDto } from './dto/createRouteDownloadDto';
import { buildRouteKml, createKmlFilename, KML_MIME_TYPE } from './routeKmlBuilder';

function sanitizeDownloadFilename(filename, fallbackExtension = '.kml') {
  const rawName = String(filename || '').trim();
  const extensionMatch = rawName.match(/(\.[^.]+)$/);
  const extension = extensionMatch?.[1] || fallbackExtension;
  const basename = extensionMatch ? rawName.slice(0, -extension.length) : rawName;
  const safeBase = basename
    .replace(/[<>:"/\\|?*._\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `${safeBase || 'route'}${extension}`;
}

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export async function downloadRouteFile(route) {
  const downloadDto = createRouteDownloadDto(route);

  if (downloadDto.canDownloadStoredFile) {
    try {
      const remoteFile = await routesApi.downloadFile(downloadDto.id);
      const filename = sanitizeDownloadFilename(
        remoteFile.filename || downloadDto.filename || createKmlFilename(downloadDto.name),
        '.kml',
      );

      triggerBrowserDownload(remoteFile.blob, filename);

      return {
        source: 'remote',
        filename,
      };
    } catch (error) {
      console.warn('下载原始航线文件失败，回退为 KML 导出:', error);

      if (!downloadDto.hasWaypoints) {
        throw error;
      }
    }
  }

  if (!downloadDto.hasWaypoints) {
    throw new Error('该航线没有可下载的文件或航点数据');
  }

  const filename = sanitizeDownloadFilename(createKmlFilename(downloadDto.name), '.kml');
  const blob = new Blob([buildRouteKml(downloadDto)], { type: KML_MIME_TYPE });

  triggerBrowserDownload(blob, filename);

  return {
    source: 'generated',
    filename,
  };
}
