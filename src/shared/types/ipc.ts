import type { SSHConnectionConfig, SSHSessionStatus, PortForwardConfig, SFTPFileInfo } from './ssh';

export interface IpcChannel {
  // SSH
  SSH_CONNECT: 'ssh:connect';
  SSH_DISCONNECT: 'ssh:disconnect';
  SSH_DATA: 'ssh:data';
  SSH_STATUS: 'ssh:status';
  SSH_EXEC: 'ssh:exec';

  // SFTP
  SFTP_LIST: 'sftp:list';
  SFTP_READ: 'sftp:read';
  SFTP_WRITE: 'sftp:write';
  SFTP_DELETE: 'sftp:delete';
  SFTP_MKDIR: 'sftp:mkdir';
  SFTP_RENAME: 'sftp:rename';
  SFTP_DOWNLOAD: 'sftp:download';
  SFTP_UPLOAD: 'sftp:upload';

  // Terminal
  TERM_CREATE: 'terminal:create';
  TERM_RESIZE: 'terminal:resize';
  TERM_DATA: 'terminal:data';
  TERM_CLOSE: 'terminal:close';

  // App
  APP_GET_CONFIG: 'app:get-config';
  APP_SET_CONFIG: 'app:set-config';
  APP_GET_CONNECTIONS: 'app:get-connections';
  APP_ADD_CONNECTION: 'app:add-connection';
  APP_UPDATE_CONNECTION: 'app:update-connection';
  APP_DELETE_CONNECTION: 'app:delete-connection';

  // Port forwarding
  PORT_FORWARD_START: 'port-forward:start';
  PORT_FORWARD_STOP: 'port-forward:stop';
  PORT_FORWARD_LIST: 'port-forward:list';

  // System monitoring
  SYSTEM_GET_STATS: 'system:get-stats';

  // AI
  AI_CHAT: 'ai:chat';
  AI_EXPLAIN: 'ai:explain';
  AI_GENERATE: 'ai:generate';
}

export const IPC_CHANNELS: IpcChannel = {
  SSH_CONNECT: 'ssh:connect',
  SSH_DISCONNECT: 'ssh:disconnect',
  SSH_DATA: 'ssh:data',
  SSH_STATUS: 'ssh:status',
  SSH_EXEC: 'ssh:exec',

  SFTP_LIST: 'sftp:list',
  SFTP_READ: 'sftp:read',
  SFTP_WRITE: 'sftp:write',
  SFTP_DELETE: 'sftp:delete',
  SFTP_MKDIR: 'sftp:mkdir',
  SFTP_RENAME: 'sftp:rename',
  SFTP_DOWNLOAD: 'sftp:download',
  SFTP_UPLOAD: 'sftp:upload',

  TERM_CREATE: 'terminal:create',
  TERM_RESIZE: 'terminal:resize',
  TERM_DATA: 'terminal:data',
  TERM_CLOSE: 'terminal:close',

  APP_GET_CONFIG: 'app:get-config',
  APP_SET_CONFIG: 'app:set-config',
  APP_GET_CONNECTIONS: 'app:get-connections',
  APP_ADD_CONNECTION: 'app:add-connection',
  APP_UPDATE_CONNECTION: 'app:update-connection',
  APP_DELETE_CONNECTION: 'app:delete-connection',

  PORT_FORWARD_START: 'port-forward:start',
  PORT_FORWARD_STOP: 'port-forward:stop',
  PORT_FORWARD_LIST: 'port-forward:list',
  SYSTEM_GET_STATS: 'system:get-stats',
  AI_CHAT: 'ai:chat',
  AI_EXPLAIN: 'ai:explain',
  AI_GENERATE: 'ai:generate',
};