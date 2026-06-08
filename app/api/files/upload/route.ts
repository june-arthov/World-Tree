import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const BASE_DIR = process.env.GAME_SERVER_DIR || '/root/gameservers';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const subPath = formData.get('path') as string || '';
    
    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const targetDir = path.join(BASE_DIR, subPath);
    const targetPath = path.join(targetDir, file.name);

    // Security Check
    if (!targetPath.startsWith(BASE_DIR)) {
      return NextResponse.json({ error: 'Access Denied' }, { status: 403 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(targetPath, buffer);

    return NextResponse.json({ success: true, message: `Transmitted: ${file.name}` });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
