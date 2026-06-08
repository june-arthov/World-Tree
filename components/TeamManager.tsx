"use client";
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { UserPlus, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function TeamManager() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMsg({ type: '', text: '' });

    // For Developer Team: We use INVITATION protocol, not public registration.
    // This sends a secure magic link to the colleague's email.
    const { error } = await supabase.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });

    if (error) {
      // If service role key is not available on client side (security standard), 
      // we fallback to a custom internal registration that bypasses public signup if needed,
      // but the professional way is via Supabase Invite.
      setMsg({ 
        type: 'error', 
        text: "ADMIN_PRIVILEGE_REQUIRED: Please ensure Service Role Key is configured or use the 'Invite' button in Supabase Auth." 
      });
    } else {
      setMsg({ type: 'success', text: `PROTOCOL INITIATED: Invitation sent to ${email}.` });
      setEmail('');
    }
    setLoading(false);
  };

  return (
    <div className="max-w-2xl mx-auto w-full px-4">
      <div className="bg-zinc-900/40 border border-zinc-800 backdrop-blur-xl rounded-3xl p-10 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <ShieldCheck size={100} className="text-emerald-500" />
        </div>

        <div className="flex items-center gap-3 mb-2 text-emerald-500 font-mono text-xs font-bold uppercase tracking-widest">
          <UserPlus size={16} /> Internal Entity Provisioning
        </div>
        <h2 className="text-2xl font-black text-white mb-8 tracking-tighter">GRANT ACCESS</h2>

        <form onSubmit={handleInvite} className="space-y-6 relative z-10">
          <div className="space-y-2">
            <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest ml-1">Team Member Email</label>
            <input 
              type="email" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="COLLEAGUE@WORLDTREE.COM"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-4 text-sm text-white focus:border-emerald-500/50 outline-none transition-all shadow-inner"
              required
            />
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 text-zinc-950 font-black py-4 rounded-2xl transition-all tracking-[0.2em] text-xs flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
          >
            {loading ? 'TRANSMITTING...' : 'ISSUE INVITATION'}
          </button>
        </form>

        {msg.text && (
          <div className={`mt-8 p-4 rounded-xl text-xs font-mono border flex gap-3 items-start ${msg.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'}`}>
            {msg.type === 'error' ? <AlertTriangle size={14} className="shrink-0 mt-0.5"/> : <ShieldCheck size={14} className="shrink-0 mt-0.5"/>}
            {msg.text}
          </div>
        )}

        <div className="mt-10 pt-8 border-t border-zinc-800/50">
          <div className="flex gap-4">
            <div className="flex-1">
              <h4 className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">Security Note</h4>
              <p className="text-[10px] text-zinc-600 font-mono leading-relaxed">
                This portal uses the <strong>Invitation Protocol</strong>. New developers will receive a secure entry link via email. Public registration is permanently disabled to maintain sovereign integrity.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
