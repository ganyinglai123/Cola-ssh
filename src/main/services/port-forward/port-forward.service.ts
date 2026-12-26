import net, { type Server, type Socket } from 'node:net';
import { randomUUID } from 'node:crypto';
import { normalizeHost, validHost, validPort } from '../../../shared/connection';
import type { Tunnel, TunnelDraft } from '../../../shared/types/tools';
import { SSHService } from '../ssh/ssh.service';

interface Entry {
  server: Server;
  data: Tunnel;
  clients: Set<Socket>;
  cleanup: () => void;
}

const loopback = '127.0.0.1';
export class PortForwardService {
  private static instance: PortForwardService;
  private forwards = new Map<string, Entry>();

  static getInstance() { return this.instance ??= new PortForwardService(); }

  async start({ sessionId, destHost, destPort, listenPort }: TunnelDraft): Promise<Tunnel> {
    const session = SSHService.getInstance().getSession(sessionId);
    if (!session?.ready) throw new Error('请先打开 SSH 会话');
    destHost = normalizeHost(destHost);
    if (!validHost(destHost) || !validPort(destPort) || (listenPort !== 0 && !validPort(listenPort)))
      throw new Error('请检查目标主机和端口');
    if (this.list().filter(t => t.sessionId === sessionId).length >= 10) throw new Error('每个会话最多打开 10 个转发');
    const id = randomUUID();
    const data: Tunnel = { id, sessionId, destHost, destPort, listenPort, activeClients: 0 };
    const clients = new Set<Socket>();
    const server = net.createServer(socket => {
      if (!this.forwards.has(id) || !session.ready) { socket.destroy(); return; }
      clients.add(socket);
      socket.on('error', () => socket.destroy());
      socket.once('close', () => clients.delete(socket));
      socket.setTimeout(15000, () => socket.destroy());
      try {
        session.conn.forwardOut(loopback, socket.remotePort || 0, destHost, destPort, (err, remote) => {
          if (err) { data.error = '远端拒绝连接，请检查转发权限和目标服务'; socket.destroy(); return; }
          if (!remote || socket.destroyed || session.signal.aborted) { remote?.destroy(); socket.destroy(); return; }
          data.error = undefined;
          socket.setTimeout(0);
          remote.on('error', () => socket.destroy());
          socket.once('close', () => remote.destroy());
          remote.once('close', () => socket.end());
          socket.pipe(remote).pipe(socket);
        });
      } catch { socket.destroy(); }
    });
    server.maxConnections = 64;
    const abort = () => this.stop(id);
    this.forwards.set(id, { server, data, clients, cleanup: () => session.signal.removeEventListener('abort', abort) });
    session.signal.addEventListener('abort', abort, { once: true });
    try {
      await new Promise<void>((resolve, reject) => {
        server.on('error', (err: NodeJS.ErrnoException) => {
          data.error = err.code === 'EADDRINUSE' ? '本地端口已占用，请更换端口' : '无法监听此端口，请检查本机权限';
          reject(new Error(data.error));
        });
        server.once('close', () => reject(new Error('SSH 会话已关闭')));
        server.listen({ host: loopback, port: listenPort, exclusive: true }, resolve);
      });
      const address = server.address();
      if (!address || typeof address === 'string' || !session.ready) throw new Error('无法启动转发');
      data.listenPort = address.port;
      return { ...data };
    } catch (err) {
      this.stop(id);
      throw err;
    }
  }

  stop(id: string) {
    const entry = this.forwards.get(id);
    if (!entry) return false;
    this.forwards.delete(id);
    entry.cleanup();
    for (const client of entry.clients) client.destroy();
    entry.server.close();
    return true;
  }
  list(): Tunnel[] {
    return [...this.forwards.values()].map(({ data, clients }) => ({ ...data, activeClients: clients.size }));
  }
  stopAll() { for (const id of this.forwards.keys()) this.stop(id); }
}
