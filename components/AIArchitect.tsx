"use client";
import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Code, Copy, Check } from 'lucide-react';

type Message = { role: 'user' | 'assistant', content: string };

export default function AIArchitect() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: 'Greeting, King. I am the AI Architect. How shall we expand the World-Tree OS today? Command me to generate code or analyze mechanics.' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: Message = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [...messages, userMsg] }),
      });
      const data = await res.json();
      
      if (data.message) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.message.content }]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: 'ERROR: AI_LINK_FAILED. Verify Ollama is active on the VPS.' }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'CRITICAL_ERROR: Communication with Neural Core lost.' }]);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedId(index);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="flex flex-col h-full max-w-5xl mx-auto w-full bg-zinc-900/30 border border-zinc-800 rounded-3xl backdrop-blur-xl overflow-hidden shadow-2xl">
      {/* Header */}
      <div className="bg-zinc-950/50 p-6 border-b border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
            <Bot size={20} className="text-emerald-500" />
          </div>
          <div>
            <h3 className="text-sm font-black tracking-widest text-white uppercase">AI_Architect_v1.0</h3>
            <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-tighter">Powered by Llama-3-8B // Local Inference</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
            <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest">Neural Link: ACTIVE</span>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-zinc-800">
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`mt-1 p-2 rounded-lg shrink-0 ${msg.role === 'assistant' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'}`}>
              {msg.role === 'assistant' ? <Bot size={18}/> : <User size={18}/>}
            </div>
            
            <div className={`group relative max-w-[85%] p-4 rounded-2xl border text-sm leading-relaxed ${
              msg.role === 'assistant' 
                ? 'bg-zinc-950/50 border-zinc-800 text-zinc-200 rounded-tl-none' 
                : 'bg-emerald-600 border-emerald-500 text-zinc-950 font-medium rounded-tr-none'
            }`}>
              {/* Code-style formatting for assistant messages */}
              <div className="whitespace-pre-wrap font-sans">
                {msg.content}
              </div>
              
              {msg.role === 'assistant' && (
                <button 
                  onClick={() => copyToClipboard(msg.content, i)}
                  className="absolute top-2 right-2 p-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-500 hover:text-white transition-opacity opacity-0 group-hover:opacity-100"
                >
                  {copiedId === i ? <Check size={14} className="text-emerald-500"/> : <Copy size={14}/>}
                </button>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-4">
             <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500">
                <Bot size={18} className="animate-spin"/>
             </div>
             <div className="bg-zinc-950/50 border border-zinc-800 p-4 rounded-2xl rounded-tl-none animate-pulse">
                <div className="flex gap-1">
                   <div className="w-1.5 h-1.5 bg-zinc-700 rounded-full animate-bounce" style={{animationDelay: '0ms'}}></div>
                   <div className="w-1.5 h-1.5 bg-zinc-700 rounded-full animate-bounce" style={{animationDelay: '150ms'}}></div>
                   <div className="w-1.5 h-1.5 bg-zinc-700 rounded-full animate-bounce" style={{animationDelay: '300ms'}}></div>
                </div>
             </div>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {/* Input Area */}
      <div className="p-6 bg-zinc-950/50 border-t border-zinc-800">
        <form onSubmit={handleSend} className="flex gap-4">
          <input 
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Issue a command or request code generation..."
            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl px-6 py-4 text-sm text-white focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 transition-all font-mono"
          />
          <button 
            type="submit"
            disabled={loading || !input.trim()}
            className="bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 px-6 rounded-2xl font-black transition-all flex items-center justify-center gap-2 group"
          >
            <Send size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
          </button>
        </form>
        <p className="text-[9px] font-mono text-zinc-600 mt-4 text-center uppercase tracking-[0.3em]">Neural Interface Layer 1.0 // Zero Hallucination Mode</p>
      </div>
    </div>
  );
}
