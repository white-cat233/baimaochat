/**
 * 桌面壳桥接。在浏览器里打开时这里是空的，所有调用都会被安全跳过。
 */

export interface ExportPayload {
  dir?: string;
  files: { name: string; content: string }[];
}

export interface ExportResult {
  dir: string;
  files: string[];
}

export interface DesktopBridge {
  setFullscreen(on: boolean): void;
  getFullscreen(): Promise<boolean>;
  onFullscreenChanged(fn: (on: boolean) => void): () => void;
  getDefaultExportDir(): Promise<string>;
  pickDirectory(current?: string): Promise<string | null>;
  exportFiles(payload: ExportPayload): Promise<ExportResult>;
  isDesktop: boolean;
}

declare global {
  interface Window {
    baomao?: DesktopBridge;
  }
}

export const desktop: DesktopBridge | undefined =
  typeof window !== "undefined" ? window.baomao : undefined;

export const isDesktop = Boolean(desktop?.isDesktop);

export function setFullscreen(on: boolean) {
  desktop?.setFullscreen(on);
}

export function onFullscreenChanged(fn: (on: boolean) => void): () => void {
  return desktop?.onFullscreenChanged(fn) ?? (() => {});
}

/** 浏览器里没有写盘能力，返回空字符串表示"不支持" */
export async function getDefaultExportDir(): Promise<string> {
  if (desktop) return desktop.getDefaultExportDir();
  return "";
}

export async function pickDirectory(current?: string): Promise<string | null> {
  if (desktop) return desktop.pickDirectory(current);
  return null;
}

export async function exportFiles(payload: ExportPayload): Promise<ExportResult | null> {
  if (desktop) return desktop.exportFiles(payload);
  return null;
}
