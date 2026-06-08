"use client";

import React, { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import { io } from 'socket.io-client';

export default function WebTerminal() {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);

  useEffect(() => {
    if (!terminalRef.current) return;

    // Initialize xterm
    const term = new Terminal({
      cursorBlink: true,
      theme: {
        background: '#09090b',
        foreground: '#10b981',
        cursor: '#10b981',
        selectionBackground: 'rgba(16, 185, 129, 0.3)',
      },
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 14,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(terminalRef.current);
    fitAddon.fit();
    xtermRef.current = term;

    // Initialize Socket.io
    const socket = io({
      path: '/api/socket/io',
      transports: ['websocket']
    });

    socket.on('connect', () => {
      console.log('Terminal connected to socket');
      term.write('\x1b[1;32m[SYSTEM] Terminal link established.\x1b[0m\r\n');
    });

    socket.on('terminal:data', (data: string) => {
      term.write(data);
    });

    term.onData((data) => {
      socket.emit('terminal:write', data);
    });

    const handleResize = () => {
      fitAddon.fit();
      socket.emit('terminal:resize', { cols: term.cols, rows: term.rows });
    };

    window.addEventListener('resize', handleResize);

    return () => {
      socket.disconnect();
      term.dispose();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div className="w-full h-full bg-zinc-950 rounded-2xl border border-zinc-800 overflow-hidden p-4 shadow-2xl relative">
      <div className="absolute top-0 left-0 w-full h-8 bg-zinc-900/50 border-b border-zinc-800 flex items-center px-4 gap-2">
        <div className="w-2 h-2 rounded-full bg-red-500"></div>
        <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
        <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest ml-2">Sovereign_Terminal_v1.0</span>
      </div>
      <div ref={terminalRef} className="w-full h-full mt-6" />
    </div>
  );
}
