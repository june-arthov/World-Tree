import { NextResponse } from 'next/server';
import si from 'systeminformation';

export async function GET() {
  try {
    const [cpu, mem, disk, load] = await Promise.all([
      si.cpu(),
      si.mem(),
      si.fsSize(),
      si.currentLoad()
    ]);

    return NextResponse.json({
      cpu: {
        manufacturer: cpu.manufacturer,
        brand: cpu.brand,
        speed: cpu.speed,
        cores: cpu.cores
      },
      memory: {
        total: mem.total,
        free: mem.free,
        used: mem.used,
        active: mem.active
      },
      load: {
        current: load.currentLoad,
        cpus: load.cpus.map(c => c.load)
      },
      disk: disk.map(d => ({
        fs: d.fs,
        type: d.type,
        size: d.size,
        used: d.used,
        use: d.use
      }))
    });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch vitals' }, { status: 500 });
  }
}
