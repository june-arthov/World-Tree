"use client";
import React, { useEffect, useState } from 'react';
import { Activity, Cpu, HardDrive, Zap } from 'lucide-react';

export default function SystemVitals() {
  const [vitals, setVitals] = useState<any>(null);

  useEffect(() => {
    const fetchVitals = async () => {
      const res = await fetch('/api/system/vitals');
      const data = await res.json();
      if (!data.error) setVitals(data);
    };
    fetchVitals();
    const interval = setInterval(fetchVitals, 5000);
    return () => clearInterval(interval);
  }, []);

  if (!vitals) return <div className="text-zinc-500 font-mono text-xs animate-pulse">Syncing system telemetry...</div>;

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="grid grid-cols-3 gap-6 w-full">
      {/* CPU */}
      <div className="bg-zinc-900/40 border border-zinc-800 p-6 rounded-3xl backdrop-blur-xl">
        <div className="flex items-center gap-2 text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-4">
          <Cpu size={14} className="text-emerald-500"/> CPU Load
        </div>
        <div className="text-4xl font-black text-white">{vitals.load.current.toFixed(1)}%</div>
        <div className="mt-4 w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div className="bg-emerald-500 h-full transition-all duration-1000" style={{ width: `${vitals.load.current}%` }}></div>
        </div>
        <p className="text-[10px] text-zinc-500 mt-4 font-mono">{vitals.cpu.brand} • {vitals.cpu.cores} Cores</p>
      </div>

      {/* RAM */}
      <div className="bg-zinc-900/40 border border-zinc-800 p-6 rounded-3xl backdrop-blur-xl">
        <div className="flex items-center gap-2 text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-4">
          <Zap size={14} className="text-blue-500"/> Memory
        </div>
        <div className="text-4xl font-black text-white">{Math.round((vitals.memory.active / vitals.memory.total) * 100)}%</div>
        <p className="text-[10px] text-zinc-400 mt-2 font-mono">{formatBytes(vitals.memory.active)} / {formatBytes(vitals.memory.total)}</p>
        <div className="mt-4 w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div className="bg-blue-500 h-full transition-all duration-1000" style={{ width: `${(vitals.memory.active / vitals.memory.total) * 100}%` }}></div>
        </div>
      </div>

      {/* DISK */}
      <div className="bg-zinc-900/40 border border-zinc-800 p-6 rounded-3xl backdrop-blur-xl">
        <div className="flex items-center gap-2 text-zinc-500 text-[10px] font-bold uppercase tracking-widest mb-4">
          <HardDrive size={14} className="text-purple-500"/> Disk Usage
        </div>
        <div className="text-4xl font-black text-white">{vitals.disk[0]?.use || 0}%</div>
        <p className="text-[10px] text-zinc-400 mt-2 font-mono">{vitals.disk[0]?.fs} • {vitals.disk[0]?.type}</p>
        <div className="mt-4 w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div className="bg-purple-500 h-full" style={{ width: `${vitals.disk[0]?.use || 0}%` }}></div>
        </div>
      </div>
    </div>
  );
}
