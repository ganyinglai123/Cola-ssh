export interface UploadItem {
  id: string;
  name: string;
  remotePath: string;
  total: number;
  sent: number;
  status: 'queued' | 'uploading' | 'done' | 'failed';
  error?: string;
}

export interface UploadEvent {
  sessionId: string;
  items: UploadItem[];
  start: boolean;
}
