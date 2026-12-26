import type { SSHConnectionConfig } from './types/ssh';

export function normalizeHost(value: string) {
  let host = value.trim();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  return host.toLowerCase();
}

export function endpointLabel(host: string, port: number) {
  return (host.includes(':') ? '[' + host + ']' : host) + ':' + port;
}

export function sameTarget(a: SSHConnectionConfig, b: SSHConnectionConfig) {
  return a.authMethod === b.authMethod && normalizeHost(a.host) === normalizeHost(b.host) &&
    a.port === b.port && a.username === b.username &&
    a.proxy?.host === b.proxy?.host && a.proxy?.port === b.proxy?.port &&
    a.proxy?.type === b.proxy?.type && a.proxy?.username === b.proxy?.username;
}

export function validPort(port: unknown): port is number {
  return Number.isInteger(port) && Number(port) >= 1 && Number(port) <= 65535;
}

export function validHost(host: string): boolean {
  return !!host && host.length <= 253 && !/[\s\x00-\x1f\x7f\\/@"'?#\[\]]/u.test(host)
    && (!host.includes(':') || (host.match(/:/g) || []).length >= 2);
}

export function userError(err: unknown) {
  return (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method .*?: (?:Error: )?/, '');
}
