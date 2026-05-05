import React, { useState, useEffect, useCallback } from 'react';
import Header from '../Layout/Header';
import { sessionManager, attendanceManager, taskManager, userManager, logManager } from '../../utils/storage';
import { getTodayStr, isPastLockTime, calculateWorkHours, getLastNDays, isHoliday } from '../../utils/timeUtils';
import { Lock, LogIn, LogOut, CheckCircle, Plus, Edit2, Users, Clock as ClockIcon, CalendarX2, Loader2 } from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, differenceInSeconds } from 'date-fns';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import toast from 'react-hot-toast';

export default function StaffDashboard() {
  const session = sessionManager.getSession();
  const today = getTodayStr();

  const [activeTab, setActiveTab] = useState('personal');
  const [locked, setLocked] = useState(false);
  const [attendance, setAttendance] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [history, setHistory] = useState([]);
  const [monthlyStats, setMonthlyStats] = useState({ hours: 0, tasksCount: 0 });
  const [teamData, setTeamData] = useState([]);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [dataLoading, setDataLoading] = useState(true);
  
  // Smart timer
  const [liveSeconds, setLiveSeconds] = useState(0);

  // Form states
  const [taskForm, setTaskForm] = useState({
    category: '',
    title: '',
    description: '',
    client: '',
    quantity: '',
    priority: 'Medium',
    status: 'To Do',
    notes: ''
  });

  // Load initial data from Firebase
  const loadInitialData = useCallback(async () => {
    try {
      setDataLoading(true);
      
      // Check lock status
      const isLocked = await isPastLockTime();
      const holidayToday = await isHoliday(today);
      setLocked(isLocked || holidayToday);

      // Load attendance
      const att = await attendanceManager.getAttendance(session.id, today);
      setAttendance(att || null);

      // Load tasks
      const t = await taskManager.getTasks(session.id, today);
      setTasks(t || []);

      // Load history
      const pastDays = getLastNDays(7);
      const hist = await attendanceManager.getHistory(session.id, pastDays);
      setHistory(hist);

      // Monthly stats
      const start = startOfMonth(new Date());
      const end = endOfMonth(new Date());
      const monthDays = eachDayOfInterval({ start, end }).map(d => format(d, 'yyyy-MM-dd'));
      
      let totalHours = 0;
      let totalTasks = 0;
      
      for (const day of monthDays) {
        const dayAtt = await attendanceManager.getAttendance(session.id, day);
        if (dayAtt && dayAtt.hours) totalHours += dayAtt.hours;
        const dayTasks = await taskManager.getTasks(session.id, day);
        if (dayTasks) totalTasks += dayTasks.length;
      }
      setMonthlyStats({ hours: totalHours.toFixed(2), tasksCount: totalTasks });

      // Team data
      const allUsers = await userManager.getUsers();
      const otherUsers = allUsers.filter(u => u.id !== session.id && u.status !== 'inactive');
      const tData = [];
      for (const u of otherUsers) {
        const uAtt = await attendanceManager.getAttendance(u.id, today);
        const uTasks = await taskManager.getTasks(u.id, today);
        tData.push({
          user: u,
          attendance: uAtt,
          tasksCount: (uTasks || []).length
        });
      }
      setTeamData(tData);
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setDataLoading(false);
    }
  }, [session.id, today]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    // Smart Timer logic
    let interval;
    if (attendance && !attendance.checkOut && !locked) {
      interval = setInterval(() => {
        const checkInTime = new Date(attendance.checkIn);
        const diff = differenceInSeconds(new Date(), checkInTime);
        setLiveSeconds(diff);
      }, 1000);
    } else if (attendance && attendance.checkOut) {
      const diff = differenceInSeconds(new Date(attendance.checkOut), new Date(attendance.checkIn));
      setLiveSeconds(diff);
    }
    return () => clearInterval(interval);
  }, [attendance, locked]);

  const handleCheckIn = async () => {
    if (locked) return;
    const data = {
      checkIn: new Date().toISOString(),
      checkOut: null,
      hours: 0
    };
    await attendanceManager.saveAttendance(session.id, today, data);
    await logManager.addLog(session.email, 'Checked In', 'Started work day');
    setAttendance(data);
    toast.success('Successfully checked in. Have a great day!');
  };

  const handleCheckOut = async () => {
    if (locked || !attendance || attendance.checkOut) return;
    
    const checkOutTime = new Date().toISOString();
    const hours = calculateWorkHours(attendance.checkIn, checkOutTime);
    
    const data = {
      ...attendance,
      checkOut: checkOutTime,
      hours: parseFloat(hours)
    };
    
    await attendanceManager.saveAttendance(session.id, today, data);
    await logManager.addLog(session.email, 'Checked Out', `Ended day with ${hours} hours`);
    setAttendance(data);
    toast.success(`Checked out! You worked ${hours} hours today.`);
  };

  const handleTaskSubmit = async (e) => {
    e.preventDefault();
    if (locked) return;

    if (editingTaskId) {
      await taskManager.updateTask(session.id, today, editingTaskId, taskForm);
      await logManager.addLog(session.email, 'Edited Task', `Updated task: ${taskForm.title}`);
      toast.success('Task updated');
      setEditingTaskId(null);
    } else {
      await taskManager.addTask(session.id, today, taskForm);
      await logManager.addLog(session.email, 'Added Task', `Created task: ${taskForm.title}`);
      toast.success('Task added');
    }
    
    const updatedTasks = await taskManager.getTasks(session.id, today);
    setTasks(updatedTasks);
    setTaskForm({ category: '', title: '', description: '', client: '', quantity: '', priority: 'Medium', status: 'To Do', notes: '' });
  };

  const startEditTask = (task) => {
    if (locked) return;
    setEditingTaskId(task.id);
    setTaskForm(task);
  };

  const onDragEnd = async (result) => {
    if (locked) {
      toast.error('System is locked. You cannot modify tasks.');
      return;
    }
    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const taskToMove = tasks.find(t => t.id === draggableId);
    if (!taskToMove) return;

    const updatedTask = { ...taskToMove, status: destination.droppableId };
    await taskManager.updateTask(session.id, today, draggableId, updatedTask);
    
    const newTasks = await taskManager.getTasks(session.id, today);
    setTasks(newTasks);
    toast.success(`Task moved to ${destination.droppableId}`);
  };

  const formatTimer = (totalSeconds) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Kanban Columns
  const columns = ['To Do', 'In Progress', 'Done'];

  if (dataLoading) {
    return (
      <div className="flex flex-col h-full w-full">
        <Header title="My Dashboard" />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <Loader2 size={48} className="animate-spin text-primary" />
            <p className="text-muted text-lg font-medium">Loading your data...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full">
      <Header title="My Dashboard" />
      
      <div className="bg-white/5 border-b border-white/10 px-8 flex gap-6 z-0">
        <button 
          className={`py-4 font-medium transition-colors border-b-2 ${activeTab === 'personal' ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-white'}`}
          onClick={() => setActiveTab('personal')}
        >
          My Workspace
        </button>
        <button 
          className={`py-4 font-medium transition-colors border-b-2 ${activeTab === 'team' ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-white'}`}
          onClick={() => setActiveTab('team')}
        >
          Team Overview
        </button>
      </div>

      <div className="content-area">
        {locked && (
          <div className="bg-danger/10 border-l-4 border-danger text-danger p-4 rounded-r-lg mb-6 flex items-center gap-3 animate-fade-in shadow-md">
            <Lock size={24} />
            <div>
              <h3 className="font-semibold text-lg">System Locked</h3>
              <p className="text-sm">It is past lock time or a holiday. Forms are locked for today.</p>
            </div>
          </div>
        )}

        {activeTab === 'personal' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            
            {/* Top Stats Row */}
            <div className="glass-panel lg:col-span-3 flex justify-between items-center relative overflow-hidden">
              <div className="absolute -right-10 -top-10 w-40 h-40 bg-primary/10 rounded-full blur-2xl pointer-events-none"></div>
              <div>
                <h2 className="text-xl font-bold">Monthly Summary</h2>
                <p className="text-sm text-muted">Your performance this month</p>
              </div>
              <div className="flex gap-8 relative z-10">
                <div className="text-center">
                  <div className="text-3xl font-bold text-primary">{monthlyStats.hours}</div>
                  <div className="text-xs text-muted uppercase tracking-wider font-semibold">Total Hours</div>
                </div>
                <div className="text-center border-l border-white/10 pl-8">
                  <div className="text-3xl font-bold text-success">{monthlyStats.tasksCount}</div>
                  <div className="text-xs text-muted uppercase tracking-wider font-semibold">Tasks Logged</div>
                </div>
              </div>
            </div>

            {/* Smart Attendance Section */}
            <div className="glass-panel lg:col-span-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold flex items-center gap-2"><ClockIcon size={20} className="text-primary"/> Attendance</h2>
                  {attendance && (
                    <div className="bg-primary/20 text-primary px-3 py-1 rounded-full text-sm font-semibold tracking-wide">
                      {formatTimer(liveSeconds)}
                    </div>
                  )}
                </div>

                {!attendance && (
                  <div className="empty-state py-4">
                    <LogIn size={40} className="text-muted/50 mb-2" />
                    <p className="text-sm">You haven't checked in yet.</p>
                  </div>
                )}

                {attendance && (
                  <div className="space-y-3 mb-6 mt-4">
                    <div className="flex justify-between items-center p-3 bg-white/5 rounded-lg border border-white/5">
                      <span className="text-sm text-muted">Check In</span>
                      <span className="font-semibold">{format(new Date(attendance.checkIn), 'hh:mm a')}</span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-white/5 rounded-lg border border-white/5">
                      <span className="text-sm text-muted">Check Out</span>
                      <span className="font-semibold">{attendance.checkOut ? format(new Date(attendance.checkOut), 'hh:mm a') : '--:--'}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 mt-4">
                <button 
                  onClick={handleCheckIn}
                  disabled={locked || attendance}
                  className="btn-success flex-1 shadow-[0_4px_14px_rgba(16,185,129,0.2)]"
                >
                  <LogIn size={18} /> Check In
                </button>
                <button 
                  onClick={handleCheckOut}
                  disabled={locked || !attendance || attendance.checkOut}
                  className="btn-danger flex-1 shadow-[0_4px_14px_rgba(239,68,68,0.2)]"
                >
                  <LogOut size={18} /> Check Out
                </button>
              </div>
            </div>

            {/* Add/Edit Task Section */}
            <div className="glass-panel lg:col-span-2">
              <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                {editingTaskId ? <Edit2 size={20} className="text-warning"/> : <Plus size={20} className="text-primary"/>} 
                {editingTaskId ? 'Edit Task' : 'Log Daily Work'}
              </h2>
              
              <form onSubmit={handleTaskSubmit} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 relative">
                    <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Task Title</label>
                    <input 
                      type="text" 
                      disabled={locked}
                      value={taskForm.title}
                      onChange={(e) => setTaskForm({...taskForm, title: e.target.value})}
                      required
                      placeholder="e.g. Database Optimization"
                      className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary"
                    />
                  </div>
                  <div className="relative">
                    <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Priority</label>
                    <select 
                      disabled={locked}
                      value={taskForm.priority}
                      onChange={(e) => setTaskForm({...taskForm, priority: e.target.value})}
                      className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary"
                    >
                      <option value="Low">Low Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="High">High Priority</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="relative">
                    <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Category / Project</label>
                    <input 
                      type="text" 
                      disabled={locked}
                      value={taskForm.category}
                      onChange={(e) => setTaskForm({...taskForm, category: e.target.value})}
                      required
                      className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary"
                    />
                  </div>
                  <div className="relative">
                    <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Quantity / Time Spent</label>
                    <input 
                      type="text" 
                      disabled={locked}
                      value={taskForm.quantity}
                      onChange={(e) => setTaskForm({...taskForm, quantity: e.target.value})}
                      className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary"
                    />
                  </div>
                </div>

                <div className="relative">
                  <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Detailed Description</label>
                  <textarea 
                    disabled={locked}
                    rows="2"
                    value={taskForm.description}
                    onChange={(e) => setTaskForm({...taskForm, description: e.target.value})}
                    required
                    className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary resize-none"
                  />
                </div>

                <div className="flex justify-end gap-3 mt-2">
                  {editingTaskId && (
                    <button type="button" onClick={() => {
                      setEditingTaskId(null);
                      setTaskForm({ category: '', title: '', description: '', client: '', quantity: '', priority: 'Medium', status: 'To Do', notes: '' });
                    }} className="btn-ghost">
                      Cancel
                    </button>
                  )}
                  <button type="submit" disabled={locked} className="btn-primary shadow-[0_4px_14px_rgba(59,130,246,0.3)]">
                    {editingTaskId ? <Edit2 size={18} /> : <Plus size={18} />}
                    {editingTaskId ? 'Update Task' : 'Add Task'}
                  </button>
                </div>
              </form>
            </div>

            {/* Kanban Board Area */}
            <div className="lg:col-span-3 mt-4">
              <h2 className="text-xl font-bold mb-4">Task Board</h2>
              
              <DragDropContext onDragEnd={onDragEnd}>
                <div className="kanban-board">
                  {columns.map(col => {
                    const colTasks = tasks.filter(t => t.status === col);
                    return (
                      <div key={col} className="kanban-col border border-white/5 shadow-inner">
                        <div className="flex justify-between items-center mb-4 px-2">
                          <h3 className="font-semibold text-sm uppercase tracking-wider">{col}</h3>
                          <span className="bg-white/10 text-xs px-2 py-1 rounded-full font-medium">{colTasks.length}</span>
                        </div>
                        
                        <Droppable droppableId={col}>
                          {(provided, snapshot) => (
                            <div 
                              ref={provided.innerRef} 
                              {...provided.droppableProps}
                              className={`flex-1 rounded-lg transition-colors min-h-[150px] ${snapshot.isDraggingOver ? 'bg-primary/5' : ''}`}
                            >
                              {colTasks.length === 0 && !snapshot.isDraggingOver && (
                                <div className="text-center py-8 text-muted/50 text-xs uppercase font-medium tracking-wide">
                                  Drop tasks here
                                </div>
                              )}
                              {colTasks.map((task, index) => (
                                <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={locked}>
                                  {(provided, snapshot) => (
                                    <div
                                      ref={provided.innerRef}
                                      {...provided.draggableProps}
                                      {...provided.dragHandleProps}
                                      className={`kanban-item relative group ${snapshot.isDragging ? 'shadow-2xl rotate-2 ring-2 ring-primary border-transparent' : 'hover:border-primary/50'}`}
                                      style={{...provided.draggableProps.style}}
                                    >
                                      <div className="flex justify-between items-start mb-2">
                                        <h4 className="font-semibold text-sm leading-tight pr-6">{task.title}</h4>
                                        <span className={`badge text-[10px] uppercase absolute top-3 right-3 ${task.priority?.toLowerCase()}`}>
                                          {task.priority || 'Medium'}
                                        </span>
                                      </div>
                                      <p className="text-xs text-muted mb-3 line-clamp-2">{task.description}</p>
                                      <div className="flex flex-wrap gap-2 text-[10px] font-medium">
                                        <span className="bg-primary/10 text-primary px-2 py-1 rounded">Cat: {task.category}</span>
                                        {task.quantity && <span className="bg-white/5 px-2 py-1 rounded border border-white/5">Qty: {task.quantity}</span>}
                                      </div>
                                      
                                      {!locked && (
                                        <button 
                                          onClick={() => startEditTask(task)}
                                          className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 p-1.5 bg-primary/10 text-primary hover:bg-primary/20 rounded transition-all"
                                          title="Edit Task"
                                        >
                                          <Edit2 size={12} />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </Draggable>
                              ))}
                              {provided.placeholder}
                            </div>
                          )}
                        </Droppable>
                      </div>
                    );
                  })}
                </div>
              </DragDropContext>
            </div>

          </div>
        )}

        {/* TEAM OVERVIEW TAB */}
        {activeTab === 'team' && (
          <div className="glass-panel">
            <div className="flex items-center gap-3 mb-6">
              <div className="bg-primary/20 p-2 rounded-xl">
                <Users size={24} className="text-primary" />
              </div>
              <h2 className="text-xl font-bold">Team Overview Today</h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {teamData.length === 0 ? (
                <div className="col-span-full empty-state">
                  <Users size={48} className="text-muted/30 mb-4" />
                  <p className="text-lg font-medium text-muted">No other team members found.</p>
                </div>
              ) : (
                teamData.map((member) => (
                  <div key={member.user.id} className="bg-white/5 hover:bg-white/10 transition-colors p-5 rounded-2xl border border-white/10 shadow-sm relative overflow-hidden">
                    {/* Status indicator bar */}
                    <div className={`absolute top-0 left-0 w-full h-1 ${member.attendance ? 'bg-success' : 'bg-danger'}`}></div>
                    
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="font-bold text-lg">{member.user.fullName}</h3>
                        <span className="text-xs font-semibold text-primary uppercase tracking-wider">{member.user.department}</span>
                      </div>
                      {member.attendance ? (
                        <span className="badge done shadow-sm">Present</span>
                      ) : (
                        <span className="badge blocked shadow-sm">Absent</span>
                      )}
                    </div>
                    
                    {member.attendance ? (
                      <div className="space-y-3 mt-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted font-medium">Time In:</span>
                          <span className="font-semibold">{format(new Date(member.attendance.checkIn), 'hh:mm a')}</span>
                        </div>
                        {member.attendance.checkOut && (
                          <div className="flex justify-between text-sm">
                            <span className="text-muted font-medium">Time Out:</span>
                            <span className="font-semibold">{format(new Date(member.attendance.checkOut), 'hh:mm a')}</span>
                          </div>
                        )}
                        <div className="pt-3 border-t border-white/10 flex justify-between items-center mt-2">
                          <span className="text-xs text-muted uppercase tracking-wider font-semibold">Tasks Logged</span>
                          <span className="font-bold text-primary text-lg">{member.tasksCount}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-6 flex flex-col items-center justify-center text-muted/50 py-2">
                        <CalendarX2 size={24} className="mb-2" />
                        <span className="text-xs uppercase tracking-wider font-semibold">No Activity Today</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
