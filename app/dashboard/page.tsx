"use client";
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Activity, Users, LogOut, MessageSquare, KanbanSquare, LayoutDashboard, UserPlus, FolderTree, BarChart3, Terminal, Swords, Menu, X, Cpu, Bot } from "lucide-react";
import TeamChat from '@/components/TeamChat';
import KanbanBoard from '@/components/KanbanBoard';
import TeamManager from '@/components/TeamManager';
import FileCommand from '@/components/FileCommand';
import SystemVitals from '@/components/SystemVitals';
import AIArchitect from '@/components/AIArchitect';
import dynamic from 'next/dynamic';

const WebTerminal = dynamic(() => import('@/components/WebTerminal'), { 
  ssr: false,
  loading: () => <div className="h-full w-full bg-zinc-900 animate-pulse rounded-2xl flex items-center justify-center font-mono text-zinc-500 text-xs">INITIALIZING TERMINAL CORE...</div>
});

export default function Dashboard() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'chat' | 'kanban' | 'team' | 'files' | 'vitals' | 'terminal' | 'play' | 'ai'>('overview');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const teamMembers = ["World-Tree", "Somnio-Art", "Aeter-Code", "Merlin-DevOps", "Galahad-Anim"];
  
  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email) {
        setUserEmail(session.user.email);
      } else {
        router.push('/login');
      }
    };
    checkAuth();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={18} /> },
    { id: 'ai', label: 'AI Architect', icon: <Bot size={18} /> },
    { id: 'vitals', label: 'System Vitals', icon: <BarChart3 size={18} /> },
    { id: 'files', label: 'File Command', icon: <FolderTree size={18} /> },
    { id: 'terminal', label: 'Web Console', icon: <Terminal size={18} /> },
    { id: 'play', label: 'Combat Sim', icon: <Swords size={18} /> },
    { id: 'kanban', label: 'Task Board', icon: <KanbanSquare size={18} /> },
    { id: 'chat', label: 'Comm_Link', icon: <MessageSquare size={18} /> },
    { id: 'team', label: 'Grant Access', icon: <UserPlus size={18} /> },
  ];

  return (
    <div className="flex flex-col lg:flex-row h-screen bg-zinc-950 text-white font-sans overflow-hidden relative text-selection-emerald">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(16,185,129,0.05),_transparent_70%)] pointer-events-none" />
      
      <div className="lg:hidden flex items-center justify-between p-4 border-b border-zinc-800/50 bg-zinc-950/80 backdrop-blur-md z-30">
        <h1 className="text-lg font-black tracking-tighter text-emerald-500">WORLD-TREE OS</h1>
        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 text-zinc-400 hover:text-white">
          {isSidebarOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      <aside className={`
        fixed inset-0 lg:relative lg:translate-x-0 transition-transform duration-300 z-40
        w-full lg:w-64 border-r border-zinc-800/50 bg-zinc-950 lg:bg-zinc-950/80 backdrop-blur-md flex flex-col
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-6 border-b border-zinc-800/50 hidden lg:block">
          <h1 className="text-xl font-black tracking-tighter text-emerald-500 text-center">
            WORLD-TREE OS
          </h1>
          <p className="text-zinc-500 mt-2 font-mono text-[9px] truncate text-center opacity-50 uppercase tracking-tighter">{userEmail}</p>
        </div>
        
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto scrollbar-hide">
          {navItems.map((item) => (
            <button 
              key={item.id}
              onClick={() => {
                setActiveTab(item.id as any);
                setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 lg:py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === item.id ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.1)]' : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'}`}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-zinc-800/50">
          <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-zinc-900/50 hover:bg-red-500/10 hover:text-red-400 border border-zinc-800 hover:border-red-500/30 rounded-xl text-zinc-500 transition-colors">
            <LogOut size={16} /> <span className="font-mono text-[10px] font-bold uppercase tracking-widest">Terminate Session</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 lg:p-8 overflow-hidden z-10 flex flex-col">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 overflow-y-auto lg:overflow-hidden h-full pb-20 lg:pb-0">
            <div className="col-span-1 md:col-span-2 row-span-1 lg:row-span-2 bg-zinc-900/40 rounded-3xl p-6 lg:p-8 border border-zinc-800 backdrop-blur-xl flex flex-col justify-between shadow-2xl relative overflow-hidden group min-h-[250px]">
              <div className="absolute -right-10 -top-10 opacity-5 group-hover:opacity-10 transition-opacity hidden lg:block"><Activity size={250}/></div>
              <div className="flex items-center gap-2 text-zinc-500 text-xs font-bold uppercase tracking-[0.2em]">
                <Activity size={16} className="text-emerald-500"/> Server Metrics
              </div>
              <div>
                <div className="text-4xl lg:text-7xl font-mono text-emerald-400 tracking-tighter font-black drop-shadow-[0_0_15px_rgba(16,185,129,0.3)]">OPTIMAL</div>
                <p className="text-zinc-400 font-mono mt-4 text-xs lg:text-sm leading-relaxed">PostgreSQL Connected.<br/>NODE: 72.62.121.139</p>
              </div>
            </div>
            
            <div className="col-span-1 md:col-span-2 bg-zinc-900/40 rounded-3xl p-6 lg:p-8 border border-zinc-800 backdrop-blur-xl shadow-2xl flex flex-col justify-center min-h-[150px]">
              <div className="flex items-center gap-2 text-zinc-500 text-xs font-bold uppercase tracking-[0.2em] mb-4">
                <Users size={16} className="text-blue-400"/> Synced Entities
              </div>
              <div className="flex flex-wrap gap-2">
                {teamMembers.map(member => (
                  <span key={member} className="px-3 py-1.5 bg-zinc-950/80 rounded-xl text-[10px] lg:text-xs font-mono text-zinc-300 border border-zinc-800 shadow-inner">
                    {member}
                  </span>
                ))}
              </div>
            </div>

            <div className="col-span-1 md:col-span-2 lg:col-span-2 bg-zinc-900/40 rounded-3xl p-6 lg:p-8 border border-zinc-800 backdrop-blur-xl flex flex-col justify-between shadow-2xl min-h-[150px]">
                <div className="flex items-center gap-2 text-zinc-500 text-xs font-bold uppercase tracking-[0.2em]">
                    <Cpu size={16} className="text-purple-500"/> Neural Core
                </div>
                <div>
                    <div className="text-emerald-400 text-2xl lg:text-4xl font-black tracking-tight uppercase">KIMI-K2.5</div>
                    <div className="text-zinc-500 text-[10px] mt-1 uppercase tracking-wider font-mono">Inference Engine Standby</div>
                </div>
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="h-full flex flex-col">
            <AIArchitect />
          </div>
        )}

        {activeTab === 'vitals' && (
          <div className="h-full flex flex-col gap-4 lg:gap-6 overflow-y-auto">
            <SystemVitals />
            <div className="flex-1 min-h-[100px] bg-zinc-900/20 border border-zinc-800 rounded-3xl p-8 backdrop-blur-sm flex items-center justify-center font-mono text-zinc-600 text-[10px] lg:text-xs uppercase tracking-[0.3em] lg:tracking-[0.5em] text-center">
              Real-time Host Telemetry Active
            </div>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="h-full flex flex-col overflow-hidden">
            <FileCommand />
          </div>
        )}

        {activeTab === 'terminal' && (
          <div className="h-full flex flex-col">
            <WebTerminal />
          </div>
        )}

        {activeTab === 'play' && (
          <div className="h-full w-full bg-zinc-950 rounded-3xl border border-zinc-800 overflow-hidden shadow-2xl relative">
             <iframe src="/play" className="w-full h-full border-none" />
          </div>
        )}

        {activeTab === 'kanban' && (
          <div className="h-full flex flex-col overflow-hidden">
            <div className="mb-4 lg:mb-6 flex items-center gap-2 text-zinc-400 text-xs lg:text-sm font-semibold uppercase tracking-widest px-2">
              <KanbanSquare size={16} className="text-emerald-500"/> Tactical Task Board
            </div>
            <div className="flex-1 overflow-hidden">
              <KanbanBoard currentUser={userEmail} />
            </div>
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="h-full flex flex-col max-w-4xl mx-auto w-full overflow-hidden">
            <div className="mb-4 lg:mb-6 flex items-center gap-2 text-zinc-400 text-xs lg:text-sm font-semibold uppercase tracking-widest px-2">
              <MessageSquare size={16} className="text-emerald-500"/> Team Comm_Link
            </div>
            <div className="flex-1 overflow-hidden">
              <TeamChat currentUser={userEmail} />
            </div>
          </div>
        )}

        {activeTab === 'team' && (
          <div className="h-full flex flex-col justify-center items-center">
            <TeamManager />
          </div>
        )}
      </main>
    </div>
  );
}
