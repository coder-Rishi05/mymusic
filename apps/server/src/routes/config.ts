import type { FastifyInstance } from 'fastify';
import { AppConfigSchema, ThemeSpecSchema } from '@my-spotify/shared';
import { configService } from '../services/configService.js';

export async function configRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/config', async () => {
    return { config: configService.getConfig() };
  });

  app.put('/api/config', async (request, reply) => {
    const parsed = AppConfigSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid config' });
    }
    const updated = configService.updateConfig(parsed.data);
    return { config: updated };
  });

  // Server-Sent Events stream for <300ms external config.jsonc hot-reload
  app.get('/api/config/events', async (request, reply) => {
    reply.raw.setHeader('Content-Type', 'text/event-stream');
    reply.raw.setHeader('Cache-Control', 'no-cache');
    reply.raw.setHeader('Connection', 'keep-alive');
    reply.raw.flushHeaders();

    const onUpdate = (cfg: unknown) => {
      reply.raw.write(`event: config-updated\ndata: ${JSON.stringify(cfg)}\n\n`);
    };
    const onError = (errMsg: string) => {
      reply.raw.write(`event: config-error\ndata: ${JSON.stringify({ error: errMsg })}\n\n`);
    };

    configService.on('config-updated', onUpdate);
    configService.on('config-error', onError);

    request.raw.on('close', () => {
      configService.off('config-updated', onUpdate);
      configService.off('config-error', onError);
    });
  });

  app.get('/api/themes', async () => {
    return { themes: configService.listThemes() };
  });

  app.post('/api/themes', async (request, reply) => {
    const parsed = ThemeSpecSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid theme' });
    }
    const saved = configService.saveCustomTheme(parsed.data);
    return { theme: saved };
  });
}
