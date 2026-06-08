import React, { useEffect, useState, useRef } from 'react';
import { Folder, File, ArrowLeft, Terminal, HardDrive, Upload, CheckCircle2 } from 'lucide-react';

type FileItem = { name: string, isDir: boolean, size: number };

export default function FileCommand() {
  const [currentPath, setCurrentPath] = useState('');
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchFiles(currentPath);
  }, [currentPath]);

  const fetchFiles = async (path: string) => {
    setLoading(true);
    const res = await fetch(`/api/files?path=${encodeURIComponent(path)}`);
    const data = await res.json();
    if (data.list) setItems(data.list);
    setLoading(false);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadMsg(`TRANSMITTING ${file.name.toUpperCase()}...`);
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('path', currentPath);

    try {
      const res = await fetch('/api/files/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        setUploadMsg(`SUCCESS: ${file.name} SECURED.`);
        fetchFiles(currentPath);
        setTimeout(() => setUploadMsg(''), 3000);
      } else {
        setUploadMsg(`ERROR: ${data.error}`);
      }
    } catch (err) {
      setUploadMsg('ERROR: UPLINK INTERRUPTED.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const navigateTo = (name: string) => {
    setCurrentPath(prev => prev ? `${prev}/${name}` : name);
  };

  const goBack = () => {
    const parts = currentPath.split('/');
    parts.pop();
    setCurrentPath(parts.join('/'));
  };

  return (
    <div className="flex flex-col h-full bg-zinc-900/40 border border-zinc-800 rounded-3xl backdrop-blur-xl overflow-hidden">
      <div className="bg-zinc-950/50 p-4 border-b border-zinc-800 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <button onClick={goBack} disabled={!currentPath} className="text-zinc-500 hover:text-emerald-500 disabled:opacity-30 transition-colors">
            <ArrowLeft size={18} />
          </button>
          <div className="font-mono text-xs text-zinc-400">
            ROOT <span className="text-emerald-500 mx-1">/</span> {currentPath || 'gameservers'}
          </div>
        </div>
        
        <div className="flex items-center gap-3">
            {uploadMsg && (
                <div className="text-[10px] font-mono text-emerald-400 flex items-center gap-2 animate-pulse">
                    <CheckCircle2 size={12}/> {uploadMsg}
                </div>
            )}
            <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleUpload} 
                className="hidden" 
            />
            <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 rounded-lg text-xs font-bold hover:bg-emerald-500 hover:text-zinc-950 transition-all disabled:opacity-50"
            >
                <Upload size={14}/> {uploading ? 'UPLOADING...' : 'UPLOAD ASSET'}
            </button>
            <div className="h-4 w-px bg-zinc-800 mx-1" />
            <div className="p-1.5 bg-zinc-900 rounded-lg text-zinc-500 hover:text-white cursor-pointer"><Terminal size={14}/></div>
            <div className="p-1.5 bg-zinc-900 rounded-lg text-zinc-500 hover:text-white cursor-pointer"><HardDrive size={14}/></div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-zinc-800">
        {loading ? (
          <div className="text-center py-10 animate-pulse text-zinc-600 font-mono text-xs uppercase tracking-widest">Accessing File System...</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {items.map(item => (
              <div 
                key={item.name}
                onClick={() => item.isDir ? navigateTo(item.name) : null}
                className={`p-4 rounded-2xl border border-zinc-800/50 flex items-center gap-4 group transition-all duration-300 ${item.isDir ? 'hover:bg-emerald-500/10 hover:border-emerald-500/30 cursor-pointer' : 'opacity-70'}`}
              >
                {item.isDir ? <Folder size={24} className="text-emerald-500 fill-emerald-500/20" /> : <File size={24} className="text-zinc-600" />}
                <div className="flex-1 overflow-hidden">
                  <div className="text-xs font-mono text-zinc-200 truncate">{item.name}</div>
                  <div className="text-[9px] text-zinc-600 uppercase tracking-tighter">{item.isDir ? 'Directory' : 'File'}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
