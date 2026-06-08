import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const BASE_DIR = process.env.GAME_SERVER_DIR || '/root/gameservers';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const subPath = searchParams.get('path') || '';
  const targetPath = path.join(BASE_DIR, subPath);

  // Security Check: No path traversal
  if (!targetPath.startsWith(BASE_DIR)) {
    return NextResponse.json({ error: 'Access Denied' }, { status: 403 });
  }

  try {
    const stats = await fs.stat(targetPath);
    
    if (stats.isDirectory()) {
      const entries = await fs.readdir(targetPath, { withFileTypes: true });
      const list = entries.map(entry => ({
        name: entry.name,
        isDir: entry.isDirectory(),
        size: 0 // Fetching sizes for all files would be slow for now
      }));
      return NextResponse.json({ path: subPath, type: 'dir', list });
    } else {
      const content = await fs.readFile(targetPath, 'utf-8');
      return NextResponse.json({ path: subPath, type: 'file', content });
    }
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
