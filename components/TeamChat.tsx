"use client";

import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Send } from 'lucide-react';
import { format } from 'date-fns';

type Message = {
  id: string;
  user_email: string;
  content: string;
  created_at: string;
};

export default function TeamChat({ currentUser }: { currentUser: string | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Fetch initial messages
    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(50);
      
      if (data) setMessages(data);
    };

    fetchMessages();

    // Subscribe to new messages
    const channel = supabase
      .channel('public:messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        setMessages((current) => [...current, payload.new as Message]);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    // Scroll to bottom when messages change
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentUser) return;

    const email = currentUser.includes('(Override)') ? 'admin@worldtree.com' : currentUser;

    const { error } = await supabase
      .from('messages')
      .insert([{ content: newMessage, user_email: email }]);

    if (!error) {
      setNewMessage('');
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950/50 rounded-2xl border border-zinc-800/50 overflow-hidden relative backdrop-blur-md">
      {/* Header */}
      <div className="bg-zinc-900/80 px-4 py-3 border-b border-zinc-800/50 flex justify-between items-center z-10">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-xs font-mono font-bold text-zinc-300 tracking-widest uppercase">Secure Comm_Link</span>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 z-10 scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent">
        {messages.map((msg) => {
          const isMe = currentUser && msg.user_email === (currentUser.includes('(Override)') ? 'admin@worldtree.com' : currentUser);
          return (
            <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
              <span className="text-[10px] font-mono text-zinc-500 mb-1 ml-1 mr-1">
                {msg.user_email.split('@')[0]} • {format(new Date(msg.created_at), 'HH:mm')}
              </span>
              <div className={`px-4 py-2 rounded-2xl max-w-[85%] text-sm font-sans ${
                isMe 
                  ? 'bg-emerald-600 text-zinc-950 rounded-tr-sm' 
                  : 'bg-zinc-800 text-zinc-200 rounded-tl-sm border border-zinc-700/50'
              }`}>
                {msg.content}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-zinc-900/80 border-t border-zinc-800/50 z-10">
        <form onSubmit={handleSendMessage} className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Transmit message..."
            className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 font-mono transition-colors"
          />
          <button 
            type="submit"
            disabled={!newMessage.trim()}
            className="bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 p-2 rounded-xl transition-colors flex items-center justify-center w-12"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
