// Persisted column names are part of the on-disk format used by 0.1.
export interface ConnectionRow {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  auth_method: 'password' | 'key' | 'agent';
  password: string | null;
  private_key: string | null;
  passphrase: string | null;
  proxy_host: string | null;
  proxy_port: number | null;
  proxy_type: 'socks4' | 'socks5' | null;
  proxy_user: string | null;
  color: string | null;
  group_id: string | null;
  credentials: string | null;
  credential_flags: number;
  updated_at: number;
}
