import { DEFAULT_PROJECT_NAME } from '../model/types.ts';

export function sanitizeDownloadBaseName(projectName: string): string {
  const cleaned = projectName
    .trim()
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || DEFAULT_PROJECT_NAME;
}

export function stripFileExtension(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  return base || DEFAULT_PROJECT_NAME;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
