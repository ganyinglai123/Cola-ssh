import os from 'node:os';
import { app } from 'electron';

export interface SystemStats {
  cpuUsage: number;
  memoryUsage: { total: number; free: number; used: number; percent: number };
  loadAvg: number[];
  uptime: number;
  appMetrics: { type: string; cpu: number; memory: number }[];
}

export class SystemService {
  static getStats(): SystemStats {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const cpus = os.cpus();
    const cpuUsage = cpus.reduce((acc, cpu) => {
      const total = Object.values(cpu.times).reduce((a, b) => a + b, 0);
      return acc + (1 - cpu.times.idle / total);
    }, 0) / Math.max(cpus.length, 1) * 100;

    return {
      cpuUsage: Number(cpuUsage.toFixed(1)),
      memoryUsage: {
        total: totalMem,
        free: freeMem,
        used: totalMem - freeMem,
        percent: Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1)),
      },
      loadAvg: os.loadavg(),
      uptime: os.uptime(),
      appMetrics: app.getAppMetrics().map((metric) => ({
        type: metric.type,
        cpu: metric.cpu.percentCPUUsage,
        memory: metric.memory.workingSetSize,
      })),
    };
  }
}