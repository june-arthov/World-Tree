"use client";

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { GripVertical, Plus, Trash2 } from 'lucide-react';

type Column = { id: string; title: string; position: number };
type Task = { id: string; column_id: string; content: string; assigned_to: string | null };

export default function KanbanBoard({ currentUser }: { currentUser: string | null }) {
  const [columns, setColumns] = useState<Column[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskContent, setNewTaskContent] = useState<{ [key: string]: string }>({});

  useEffect(() => {
    fetchData();

    // Realtime subscriptions
    const taskSub = supabase.channel('public:kanban_tasks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kanban_tasks' }, fetchData)
      .subscribe();

    return () => { supabase.removeChannel(taskSub); };
  }, []);

  const fetchData = async () => {
    const { data: cols } = await supabase.from('kanban_columns').select('*').order('position');
    const { data: tsks } = await supabase.from('kanban_tasks').select('*');
    if (cols) setColumns(cols);
    if (tsks) setTasks(tsks);
  };

  const handleDragEnd = async (result: DropResult) => {
    if (!result.destination) return;

    const sourceColId = result.source.droppableId;
    const destColId = result.destination.droppableId;
    const taskId = result.draggableId;

    if (sourceColId !== destColId) {
      // Optimistic update
      setTasks(tasks.map(t => t.id === taskId ? { ...t, column_id: destColId } : t));
      
      // Persist
      await supabase.from('kanban_tasks').update({ column_id: destColId }).eq('id', taskId);
    }
  };

  const addTask = async (columnId: string) => {
    const content = newTaskContent[columnId];
    if (!content?.trim()) return;

    const email = currentUser?.includes('(Override)') ? 'admin@worldtree.com' : currentUser;

    await supabase.from('kanban_tasks').insert([{ column_id: columnId, content, assigned_to: email }]);
    setNewTaskContent({ ...newTaskContent, [columnId]: '' });
  };

  const deleteTask = async (taskId: string) => {
    await supabase.from('kanban_tasks').delete().eq('id', taskId);
  };

  return (
    <div className="h-full w-full overflow-x-auto overflow-y-hidden pb-4 scrollbar-thin scrollbar-thumb-zinc-800">
      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="flex gap-4 h-full min-w-max px-2">
          {columns.map((col) => (
            <div key={col.id} className="w-80 flex flex-col bg-zinc-900/40 rounded-2xl border border-zinc-800/50 backdrop-blur-md">
              <div className="p-4 border-b border-zinc-800/50 flex justify-between items-center bg-zinc-950/50 rounded-t-2xl">
                <h3 className="font-mono text-sm font-bold text-zinc-300">{col.title}</h3>
                <span className="bg-zinc-800 text-zinc-400 text-xs px-2 py-0.5 rounded-full">
                  {tasks.filter(t => t.column_id === col.id).length}
                </span>
              </div>
              
              <Droppable droppableId={col.id}>
                {(provided, snapshot) => (
                  <div 
                    {...provided.droppableProps} 
                    ref={provided.innerRef}
                    className={`flex-1 p-3 overflow-y-auto space-y-3 transition-colors ${snapshot.isDraggingOver ? 'bg-zinc-800/20' : ''}`}
                  >
                    {tasks.filter(t => t.column_id === col.id).map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            className={`bg-zinc-950/80 border border-zinc-700/50 rounded-xl p-3 group relative shadow-lg ${snapshot.isDragging ? 'shadow-emerald-500/20 border-emerald-500/50' : ''}`}
                          >
                            <div className="flex gap-2">
                              <div {...provided.dragHandleProps} className="text-zinc-600 hover:text-zinc-400 mt-0.5 cursor-grab active:cursor-grabbing">
                                <GripVertical size={14} />
                              </div>
                              <div className="flex-1">
                                <p className="text-sm text-zinc-200">{task.content}</p>
                                <div className="mt-3 flex justify-between items-center">
                                  <div className="text-[9px] font-mono text-emerald-500/80 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 truncate max-w-[150px]">
                                    {task.assigned_to?.split('@')[0]}
                                  </div>
                                  <button onClick={() => deleteTask(task.id)} className="text-zinc-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
              
              <div className="p-3 border-t border-zinc-800/50 bg-zinc-950/30 rounded-b-2xl">
                <form 
                  onSubmit={(e) => { e.preventDefault(); addTask(col.id); }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    placeholder="Add task..."
                    value={newTaskContent[col.id] || ''}
                    onChange={(e) => setNewTaskContent({...newTaskContent, [col.id]: e.target.value})}
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-white focus:border-emerald-500/50 outline-none"
                  />
                  <button type="submit" className="bg-zinc-800 hover:bg-emerald-500 hover:text-zinc-950 text-zinc-400 p-1.5 rounded-lg transition-colors">
                    <Plus size={14} />
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}
