import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const CUSTOM_SPRITES_DIR = path.resolve(process.cwd(), '../../config/sprites');
fs.mkdirSync(CUSTOM_SPRITES_DIR, { recursive: true });

export interface SpriteManifest {
  id: string;
  name: string;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  sheetUrl: string;
  isBuiltIn: boolean;
  animations: {
    idle: { row: number; frames: number };
    playing: { row: number; frames: number };
    success: { row: number; frames: number };
    error: { row: number; frames: number };
  };
}

const BUILTIN_SPRITES: SpriteManifest[] = [
  {
    id: 'bit-neko',
    name: 'Bit-Neko',
    frameWidth: 32,
    frameHeight: 32,
    fps: 10,
    sheetUrl: '/sprites/bit-neko/sheet.png',
    isBuiltIn: true,
    animations: {
      idle: { row: 0, frames: 6 },
      playing: { row: 1, frames: 6 },
      success: { row: 2, frames: 8 },
      error: { row: 3, frames: 8 },
    },
  },
  {
    id: 'cyber-chan',
    name: 'Cyber-Chan',
    frameWidth: 32,
    frameHeight: 32,
    fps: 10,
    sheetUrl: '/sprites/cyber-chan/sheet.png',
    isBuiltIn: true,
    animations: {
      idle: { row: 0, frames: 6 },
      playing: { row: 1, frames: 6 },
      success: { row: 2, frames: 8 },
      error: { row: 3, frames: 8 },
    },
  },
  {
    id: 'retro-bot',
    name: 'Retro-Bot',
    frameWidth: 32,
    frameHeight: 32,
    fps: 10,
    sheetUrl: '/sprites/retro-bot/sheet.png',
    isBuiltIn: true,
    animations: {
      idle: { row: 0, frames: 6 },
      playing: { row: 1, frames: 6 },
      success: { row: 2, frames: 8 },
      error: { row: 3, frames: 8 },
    },
  },
];

const UploadSpriteSchema = z.object({
  name: z.string().trim().min(1).max(60),
  frameWidth: z.number().int().min(8).max(256),
  frameHeight: z.number().int().min(8).max(256),
  fps: z.number().int().min(1).max(24).default(10),
  imageBase64: z.string().min(20),
  animations: z.object({
    idle: z.object({ row: z.number().int().min(0), frames: z.number().int().min(1) }),
    playing: z.object({ row: z.number().int().min(0), frames: z.number().int().min(1) }),
    success: z.object({ row: z.number().int().min(0), frames: z.number().int().min(1) }),
    error: z.object({ row: z.number().int().min(0), frames: z.number().int().min(1) }),
  }),
});

export async function spriteRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/sprites', async () => {
    const custom: SpriteManifest[] = [];
    try {
      const dirs = fs.readdirSync(CUSTOM_SPRITES_DIR, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory()) continue;
        const manifestPath = path.join(CUSTOM_SPRITES_DIR, d.name, 'manifest.json');
        const sheetPath = path.join(CUSTOM_SPRITES_DIR, d.name, 'sheet.png');
        if (!fs.existsSync(manifestPath) || !fs.existsSync(sheetPath)) continue;
        const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Omit<
          SpriteManifest,
          'sheetUrl' | 'isBuiltIn'
        >;
        custom.push({
          ...raw,
          id: d.name,
          sheetUrl: `/api/sprites/${d.name}/sheet.png`,
          isBuiltIn: false,
        });
      }
    } catch {
      // Ignore unreadable custom sprites directory
    }
    return { sprites: [...BUILTIN_SPRITES, ...custom] };
  });

  app.post('/api/sprites', async (request, reply) => {
    const parsed = UploadSpriteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid sprite payload' });
    }

    const { name, frameWidth, frameHeight, fps, imageBase64, animations } = parsed.data;
    const id =
      name
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-|-$/g, '') || `sprite-${Date.now()}`;
    const targetDir = path.join(CUSTOM_SPRITES_DIR, id);
    fs.mkdirSync(targetDir, { recursive: true });

    const base64Body = imageBase64.replace(/^data:image\/png;base64,/, '');
    const pngBuffer = Buffer.from(base64Body, 'base64');
    fs.writeFileSync(path.join(targetDir, 'sheet.png'), pngBuffer);

    const manifest: SpriteManifest = {
      id,
      name,
      frameWidth,
      frameHeight,
      fps,
      sheetUrl: `/api/sprites/${id}/sheet.png`,
      isBuiltIn: false,
      animations,
    };
    fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    return reply.code(201).send({ sprite: manifest });
  });

  app.get('/api/sprites/:id/sheet.png', async (request, reply) => {
    const { id } = request.params as { id: string };
    const safeId = path.basename(id);
    const sheetPath = path.join(CUSTOM_SPRITES_DIR, safeId, 'sheet.png');
    if (!fs.existsSync(sheetPath)) {
      return reply.code(404).send({ error: 'Sprite sheet not found' });
    }
    reply.header('Content-Type', 'image/png');
    reply.header('Cache-Control', 'public, max-age=3600');
    return reply.send(fs.createReadStream(sheetPath));
  });
}
