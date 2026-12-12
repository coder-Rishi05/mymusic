import os from 'node:os';
import type { FastifyInstance } from 'fastify';

export async function networkRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/network', async () => {
    const interfaces = os.networkInterfaces();
    const addresses: string[] = [];

    for (const entries of Object.values(interfaces)) {
      if (!entries) continue;
      for (const info of entries) {
        if (info.family === 'IPv4' && !info.internal) {
          addresses.push(info.address);
        }
      }
    }

    const webPort = Number(process.env.WEB_PORT ?? 5173);
    const apiPort = Number(process.env.PORT ?? 3001);

    return {
      lanIps: addresses,
      webUrls: addresses.map((ip) => `http://${ip}:${webPort}`),
      apiUrls: addresses.map((ip) => `http://${ip}:${apiPort}`),
    };
  });
}
