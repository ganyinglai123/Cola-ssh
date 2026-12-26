import type { SSHConnectionConfig } from './ssh';

export type LoginSecrets = Pick<SSHConnectionConfig, 'password' | 'privateKey' | 'passphrase'> & {
  proxyPassword?: string;
};

export interface SessionRequest {
  sessionId: string;
  connectionId: string;
  revision: number;
  once?: LoginSecrets;
}

export interface TrustedHost {
  host: string;
  port: number;
  algorithm: string;
  fingerprint: string;
  trustedAt: number;
  lastSeen: number;
}

export interface LoginField {
  label: string;
  type: 'text' | 'password' | 'key';
  optional?: boolean;
}

export type SecurityQuestion = {
  id: string;
  host: string;
  port: number;
  name: string;
  username: string;
} & (
  | { kind: 'identity'; algorithm: string; fingerprint: string; previous?: string }
  | { kind: 'login'; message: string; fields: LoginField[] }
);

export interface SecurityAnswer {
  id: string;
  choice: 'reject' | 'trust' | 'once' | 'submit';
  values?: string[];
}
export interface VaultStatus {
  available: boolean;
  protectedCount: number;
  legacyCount: number;
}
