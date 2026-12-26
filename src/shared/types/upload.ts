export interface UploadItem {
  id: string;
  name: string;
  remotePath: string;
  direction: 'upload' | 'download';
  total: number;
  sent: number;
  speed: number;
  status: 'queued' | 'uploading' | 'downloading' | 'done' | 'failed' | 'canceled';
  error?: string;
}
export interface UploadEvent {
  sessionId: string;
  items: UploadItem[];
  start: boolean;
}
