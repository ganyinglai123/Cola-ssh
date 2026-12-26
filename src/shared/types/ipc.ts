export const IPC_CHANNELS = {
  SSH_CONNECT: 'ssh:connect',
  SSH_DISCONNECT: 'ssh:disconnect',
  SSH_DATA: 'ssh:data',
  SSH_STATUS: 'ssh:status',

  SFTP_LIST: 'sftp:list',
  SFTP_READ: 'sftp:read',
  SFTP_WRITE: 'sftp:write',
  SFTP_DELETE: 'sftp:delete',
  SFTP_MKDIR: 'sftp:mkdir',
  SFTP_RENAME: 'sftp:rename',
  SFTP_DOWNLOAD: 'sftp:download',
  SFTP_UPLOAD: 'sftp:upload',

  APP_GET_CONNECTIONS: 'app:get-connections',
  APP_ADD_CONNECTION: 'app:add-connection',
  APP_UPDATE_CONNECTION: 'app:update-connection',
  APP_DELETE_CONNECTION: 'app:delete-connection',

  PORT_FORWARD_START: 'port-forward:start',
  PORT_FORWARD_STOP: 'port-forward:stop',
  PORT_FORWARD_LIST: 'port-forward:list',
  AI_CHAT: 'ai:chat',
} as const;
