import type { Server, Socket } from 'node:net';
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import type { PortForwardConfig } from '../../../shared/types/ssh';
import { SSHService } from '../ssh/ssh.service';

interface ActiveForward extends PortForwardConfig {
  server?: Server;
  status: 'running' | 'stopped' | 'error';
  error?: string;
}

export class PortForwardService {
  private forwards = new Map<string, ActiveForward>();

  static getInstance() {
    if (!PortForwardService.instance) PortForwardService.instance = new PortForwardService();
    return PortForwardService.instance;
  }
  private static instance: PortForwardService;

  async start(config: PortForwardConfig): Promise<PortForwardConfig & { status: string }> {
    const session = SSHService.getInstance().getSession(config.connectionId);
    if (!session) throw new Error('SSH session not found');
    const conn = (session as any).conn;
    const id = config.id || randomUUID();
    const active: ActiveForward = { ...config, id, status: 'running' };

    if (config.type === 'dynamic') {
      active.server = net.createServer((socket: Socket) => {
        socket.on('error', (err) => { active.error = err.message; });
      });
      active.server.listen(config.listenPort, config.listenHost);
    } else if (config.type === 'local') {
      active.server = net.createServer((localSocket: Socket) => {
        conn.forwardOut(config.listenHost, config.listenPort, config.destHost!, config.destPort!, (err: Error | null, remoteStream: any) => {
          if (err) {
            active.error = err.message;
            localSocket.end();
            return;
          }
          localSocket.pipe(remoteStream).pipe(localSocket);
        });
      });
      active.server.listen(config.listenPort, config.listenHost);
    } else {
      conn.forwardIn(config.listenHost, config.listenPort, (err: Error | null) => {
        if (err) active.error = err.message;
      });
    }

    this.forwards.set(id, active);
    return { ...config, id, status: active.status };
  }

  stop(id: string): { success: true } {
    const forward = this.forwards.get(id);
    if (forward?.server) forward.server.close();
    this.forwards.delete(id);
    return { success: true };
  }

  list(): (PortForwardConfig & { status: string; error?: string })[] {
    return Array.from(this.forwards.values()).map(({ server, ...rest }) => rest as any);
  }

  stopAll(): void {
    for (const forward of this.forwards.values()) forward.server?.close();
    this.forwards.clear();
  }
}