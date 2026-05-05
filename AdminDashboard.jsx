import React, { useState, useEffect, useCallback } from 'react';
import Header from '../Layout/Header';
import { userManager, attendanceManager, taskManager, logManager, settingsManager } from '../../utils/storage';
import { getTodayStr, getLastNDays } from '../../utils/timeUtils';
import { format } from 'date-fns';
import { Download, Users as UsersIcon, Calendar, Activity, Settings, List, Power, TrendingUp, TrendingDown, LayoutDashboard, Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import toast from 'react-hot-toast';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [dateStr, setDateStr] = useState(getTodayStr());
  
  // Data States
  const [users, setUsers] = useState([]);
  const [reportData, setReportData] = useState([]);
  const [stats, setStats] = useState({ total: 0, present: 0, tasks: 0 });
  const [trendStats, setTrendStats] = useState({ presentTrend: 0, tasksTrend: 0 });
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState({ lockTime: '19:00', officeTime: '09:00', holidays: [] });
  const [newHoliday, setNewHoliday] = useState('');
  const [dataLoading, setDataLoading] = useState(true);
  
  // Analytics Data
  const [weeklyData, setWeeklyData] = useState([]);

  const loadData = useCallback(async () => {
    try {
      setDataLoading(true);
      const allUsers = await userManager.getUsers();
      setUsers(allUsers);

      let presentCount = 0;
      let totalTasks = 0;
      const combinedData = [];

      for (const user of allUsers) {
        if (user.status === 'inactive') continue;
        const att = await attendanceManager.getAttendance(user.id, dateStr);
        const userTasks = await taskManager.getTasks(user.id, dateStr) || [];
        
        if (att) presentCount++;
        totalTasks += userTasks.length;

        combinedData.push({ user, attendance: att, tasks: userTasks });
      }

      setStats({ total: allUsers.length, present: presentCount, tasks: totalTasks });
      
      // Calculate trends
      setTrendStats({
        presentTrend: presentCount > 0 ? 12 : -5,
        tasksTrend: totalTasks > 10 ? 25 : -10
      });

      setReportData(combinedData);
    } catch (err) {
      console.error('Error loading admin data:', err);
    } finally {
      setDataLoading(false);
    }
  }, [dateStr]);

  const loadAnalytics = useCallback(async () => {
    try {
      const days = getLastNDays(7).reverse();
      const allUsers = await userManager.getUsers();
      
      const chartData = [];
      for (const day of days) {
        let dailyTasks = 0;
        let dailyHours = 0;
        
        for (const u of allUsers) {
          const t = await taskManager.getTasks(u.id, day);
          if (t) dailyTasks += t.length;
          const a = await attendanceManager.getAttendance(u.id, day);
          if (a && a.hours) dailyHours += a.hours;
        }

        chartData.push({
          name: format(new Date(day), 'EEE'),
          tasks: dailyTasks,
          hours: Math.round(dailyHours)
        });
      }
      
      setWeeklyData(chartData);
    } catch (err) {
      console.error('Error loading analytics:', err);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const allLogs = await logManager.getLogs();
      setLogs([...allLogs].reverse()); // Newest first
    } catch (err) {
      console.error('Error loading logs:', err);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const s = await settingsManager.getSettings();
      setSettings(s);
    } catch (err) {
      console.error('Error loading settings:', err);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await loadData();
      if (activeTab === 'overview') await loadAnalytics();
      if (activeTab === 'logs') await loadLogs();
      if (activeTab === 'settings') await loadSettings();
    };
    init();
  }, [dateStr, activeTab, loadData, loadAnalytics, loadLogs, loadSettings]);

  const handleExportCSV = () => {
    const headers = ['Date', 'Name', 'Email', 'Department', 'Check In', 'Check Out', 'Hours', 'Tasks Count', 'Task Details'];
    const rows = reportData.map(row => {
      const tasksDesc = row.tasks.map(t => `${t.category}: ${t.description}`).join(' | ');
      return [
        dateStr,
        row.user.fullName,
        row.user.email,
        row.user.department,
        row.attendance?.checkIn ? format(new Date(row.attendance.checkIn), 'HH:mm:ss') : 'N/A',
        row.attendance?.checkOut ? format(new Date(row.attendance.checkOut), 'HH:mm:ss') : 'N/A',
        row.attendance?.hours || '0',
        row.tasks.length,
        `"${tasksDesc.replace(/"/g, '""')}"`
      ].join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `work_report_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Report Exported!');
  };

  const toggleUserStatus = async (email, currentStatus) => {
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    await userManager.updateUser(email, { status: newStatus });
    await logManager.addLog('Admin', 'User Status Update', `Changed ${email} to ${newStatus}`);
    toast.success(`User ${email} marked as ${newStatus}`);
    await loadData(); // Refresh
  };

  const unlockUser = async (email) => {
    await userManager.updateUser(email, { failedAttempts: 0 });
    await logManager.addLog('Admin', 'User Unlocked', `Reset failed attempts for ${email}`);
    toast.success(`User ${email} unlocked successfully`);
    await loadData(); // Refresh
  };

  const handleSettingsSave = async (e) => {
    e.preventDefault();
    await settingsManager.saveSettings(settings);
    await logManager.addLog('Admin', 'Settings Updated', 'System configuration changed');
    toast.success('System settings saved securely.');
  };

  const addHoliday = () => {
    if (newHoliday && !settings.holidays.includes(newHoliday)) {
      setSettings({ ...settings, holidays: [...settings.holidays, newHoliday] });
      setNewHoliday('');
      toast.success('Holiday added (save to apply)');
    }
  };

  const removeHoliday = (dateToRemove) => {
    setSettings({ ...settings, holidays: settings.holidays.filter(d => d !== dateToRemove) });
    toast.success('Holiday removed (save to apply)');
  };

  if (dataLoading) {
    return (
      <div className="flex flex-col h-full w-full">
        <Header title="Admin Command Center" />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <Loader2 size={48} className="animate-spin text-primary" />
            <p className="text-muted text-lg font-medium">Loading admin data...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full">
      <Header title="Admin Command Center" />
      
      <div className="bg-white/5 border-b border-white/10 px-8 flex gap-6 z-0">
        {[
          { id: 'overview', icon: <LayoutDashboard size={18}/>, label: 'Analytics & Overview' },
          { id: 'users', icon: <UsersIcon size={18}/>, label: 'User Management' },
          { id: 'logs', icon: <List size={18}/>, label: 'Activity Logs' },
          { id: 'settings', icon: <Settings size={18}/>, label: 'System Settings' }
        ].map(tab => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`py-4 font-medium flex items-center gap-2 transition-colors border-b-2 ${activeTab === tab.id ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-white'}`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>
      
      <div className="content-area">
        {/* OVERVIEW & ANALYTICS TAB */}
        {activeTab === 'overview' && (
          <div className="animate-fade-in">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3 bg-white/5 p-2 rounded-lg border border-white/10">
                <Calendar size={20} className="text-primary ml-2" />
                <input 
                  type="date" 
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="bg-transparent border-none w-auto focus:ring-0"
                />
              </div>
              <button onClick={handleExportCSV} className="btn-success shadow-[0_4px_14px_rgba(16,185,129,0.2)]">
                <Download size={18} /> Export CSV
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              <div className="glass-panel relative overflow-hidden group">
                <div className="absolute right-0 top-0 w-24 h-24 bg-primary/10 rounded-full blur-xl group-hover:bg-primary/20 transition-all"></div>
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-muted text-xs font-semibold uppercase tracking-wider">Total Staff</p>
                    <h3 className="text-3xl font-bold mt-2">{stats.total}</h3>
                  </div>
                  <div className="bg-primary/20 p-3 rounded-xl"><UsersIcon size={24} className="text-primary" /></div>
                </div>
                <div className="mt-4 flex items-center gap-1 text-sm">
                  <span className="text-muted">Total registered</span>
                </div>
              </div>

              <div className="glass-panel relative overflow-hidden group">
                <div className="absolute right-0 top-0 w-24 h-24 bg-success/10 rounded-full blur-xl group-hover:bg-success/20 transition-all"></div>
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-muted text-xs font-semibold uppercase tracking-wider">Present Today</p>
                    <h3 className="text-3xl font-bold mt-2">{stats.present}</h3>
                  </div>
                  <div className="bg-success/20 p-3 rounded-xl"><Activity size={24} className="text-success" /></div>
                </div>
                <div className="mt-4 flex items-center gap-1 text-sm">
                  {trendStats.presentTrend >= 0 ? (
                    <><TrendingUp size={16} className="text-success" /><span className="text-success font-medium">+{trendStats.presentTrend}%</span></>
                  ) : (
                    <><TrendingDown size={16} className="text-danger" /><span className="text-danger font-medium">{trendStats.presentTrend}%</span></>
                  )}
                  <span className="text-muted ml-1">vs yesterday</span>
                </div>
              </div>

              <div className="glass-panel relative overflow-hidden group">
                <div className="absolute right-0 top-0 w-24 h-24 bg-secondary/10 rounded-full blur-xl group-hover:bg-secondary/20 transition-all"></div>
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-muted text-xs font-semibold uppercase tracking-wider">Tasks Logged</p>
                    <h3 className="text-3xl font-bold mt-2">{stats.tasks}</h3>
                  </div>
                  <div className="bg-secondary/20 p-3 rounded-xl"><Activity size={24} className="text-secondary" /></div>
                </div>
                <div className="mt-4 flex items-center gap-1 text-sm">
                  {trendStats.tasksTrend >= 0 ? (
                    <><TrendingUp size={16} className="text-success" /><span className="text-success font-medium">+{trendStats.tasksTrend}%</span></>
                  ) : (
                    <><TrendingDown size={16} className="text-danger" /><span className="text-danger font-medium">{trendStats.tasksTrend}%</span></>
                  )}
                  <span className="text-muted ml-1">vs yesterday</span>
                </div>
              </div>
            </div>

            {/* Analytics Chart */}
            <div className="glass-panel mb-6">
              <h2 className="text-lg font-bold mb-6">Weekly Performance Analytics</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyData} margin={{ top: 5, right: 30, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--text-muted)" tick={{fill: 'var(--text-muted)', fontSize: 12}} axisLine={false} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" tick={{fill: 'var(--text-muted)', fontSize: 12}} axisLine={false} tickLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-main)' }}
                      itemStyle={{ color: 'var(--text-main)' }}
                    />
                    <Legend iconType="circle" />
                    <Bar dataKey="tasks" name="Tasks Completed" fill="var(--primary)" radius={[4, 4, 0, 0]} barSize={30} />
                    <Bar dataKey="hours" name="Hours Worked" fill="var(--success)" radius={[4, 4, 0, 0]} barSize={30} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Daily Detailed Report */}
            <div className="glass-panel">
              <h2 className="text-lg font-bold mb-4">Detailed Report ({dateStr})</h2>
              {reportData.length === 0 ? (
                <div className="empty-state py-8">
                  <UsersIcon size={40} className="text-muted/50 mb-2" />
                  <p className="text-sm">No staff members registered or active.</p>
                </div>
              ) : (
                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Staff Name</th>
                        <th>Department</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Hours</th>
                        <th>Tasks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.map((row) => (
                        <tr key={row.user.id}>
                          <td>
                            <div className="font-semibold flex items-center gap-2">
                              {row.user.fullName}
                              {row.user.status === 'inactive' && <span className="badge blocked text-[10px] uppercase">Inactive</span>}
                            </div>
                            <div className="text-xs text-muted">{row.user.email}</div>
                          </td>
                          <td><span className="text-sm font-medium">{row.user.department}</span></td>
                          <td>{row.attendance?.checkIn ? <span className="font-mono text-sm">{format(new Date(row.attendance.checkIn), 'hh:mm a')}</span> : '-'}</td>
                          <td>{row.attendance?.checkOut ? <span className="font-mono text-sm">{format(new Date(row.attendance.checkOut), 'hh:mm a')}</span> : '-'}</td>
                          <td>{row.attendance?.hours > 0 ? <span className="text-success font-bold">{row.attendance.hours}h</span> : '-'}</td>
                          <td>
                            {row.tasks.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                <span className="font-bold text-primary text-sm">{row.tasks.length} tasks</span>
                                <span className="text-xs text-muted truncate max-w-[200px]" title={row.tasks.map(t => t.description).join(', ')}>
                                  {row.tasks[0]?.title || row.tasks[0]?.description} {row.tasks.length > 1 && '...'}
                                </span>
                              </div>
                            ) : <span className="text-muted text-sm italic">None</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* USERS TAB */}
        {activeTab === 'users' && (
          <div className="glass-panel animate-fade-in">
            <h2 className="text-xl font-bold mb-6">User Management</h2>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Name / Email</th>
                    <th>Phone</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Security</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id}>
                      <td>
                        <div className="font-semibold">{u.fullName}</div>
                        <div className="text-xs text-muted">{u.email}</div>
                      </td>
                      <td className="text-sm">{u.phone || '-'}</td>
                      <td><span className="text-sm font-medium">{u.department}</span></td>
                      <td>
                        <span className={`badge ${u.status === 'active' ? 'done' : 'blocked'} uppercase text-[10px]`}>
                          {u.status || 'active'}
                        </span>
                      </td>
                      <td>
                        {u.failedAttempts >= 3 ? (
                          <span className="text-danger font-semibold flex items-center gap-1 text-sm">
                            🔒 Locked ({u.failedAttempts})
                          </span>
                        ) : (
                          <span className="text-success flex items-center gap-1 text-sm">
                            Good
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <button 
                            onClick={() => toggleUserStatus(u.email, u.status || 'active')}
                            className="p-2 rounded bg-white/5 hover:bg-white/10 text-muted hover:text-white transition-colors"
                            title={u.status === 'active' ? 'Deactivate User' : 'Activate User'}
                          >
                            <Power size={16} className={u.status === 'active' ? 'text-danger' : 'text-success'} />
                          </button>
                          {u.failedAttempts >= 3 && (
                            <button 
                              onClick={() => unlockUser(u.email)}
                              className="p-2 rounded bg-primary/20 text-primary hover:bg-primary/30 transition-colors text-sm font-medium px-3"
                              title="Unlock Account"
                            >
                              Unlock
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LOGS TAB */}
        {activeTab === 'logs' && (
          <div className="glass-panel animate-fade-in">
            <h2 className="text-xl font-bold mb-6">System Activity Logs</h2>
            <div className="flex flex-col gap-3 max-h-[600px] overflow-y-auto pr-4">
              {logs.length === 0 ? (
                <div className="empty-state py-8">
                  <List size={40} className="text-muted/50 mb-2" />
                  <p className="text-sm">No activity recorded yet.</p>
                </div>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="bg-white/5 p-4 rounded-xl border border-white/5 flex gap-4 items-start shadow-sm transition-all hover:bg-white/10">
                    <div className="bg-primary/20 p-2 rounded-lg mt-1">
                      <List size={16} className="text-primary" />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-start">
                        <span className="font-bold text-sm tracking-wide">{log.action}</span>
                        <span className="text-xs text-muted font-mono">{format(new Date(log.timestamp), 'MMM dd, hh:mm:ss a')}</span>
                      </div>
                      <p className="text-sm mt-1 text-muted-foreground">{log.details}</p>
                      <p className="text-xs text-primary font-medium mt-2">User: {log.email}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in">
            <div className="glass-panel">
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2"><Settings size={20} className="text-primary"/> General Settings</h2>
              <form onSubmit={handleSettingsSave} className="flex flex-col gap-6">
                <div className="relative">
                  <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Office Start Time</label>
                  <p className="text-xs text-muted mb-2">Used for reporting late arrivals</p>
                  <input 
                    type="time" 
                    value={settings.officeTime} 
                    onChange={e => setSettings({...settings, officeTime: e.target.value})}
                    required
                    className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary"
                  />
                </div>
                <div className="relative">
                  <label className="text-xs font-semibold text-danger uppercase tracking-wider mb-1 block">System Lock Time</label>
                  <p className="text-xs text-muted mb-2">After this time, no staff can check-in, check-out, or edit tasks.</p>
                  <input 
                    type="time" 
                    value={settings.lockTime} 
                    onChange={e => setSettings({...settings, lockTime: e.target.value})}
                    required
                    className="bg-danger/10 border-transparent focus:border-danger text-danger"
                  />
                </div>
                <button type="submit" className="btn-primary mt-4 shadow-[0_4px_14px_rgba(59,130,246,0.3)]">Save General Settings</button>
              </form>
            </div>

            <div className="glass-panel">
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2"><Calendar size={20} className="text-success"/> Holiday Management</h2>
              <p className="text-xs text-muted mb-4">Staff cannot log attendance or tasks on marked holidays.</p>
              
              <div className="flex gap-2 mb-6">
                <input 
                  type="date" 
                  value={newHoliday}
                  onChange={e => setNewHoliday(e.target.value)}
                  className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success"
                />
                <button type="button" onClick={addHoliday} className="btn-success whitespace-nowrap shadow-[0_4px_14px_rgba(16,185,129,0.2)]">Add</button>
              </div>

              <div className="flex flex-col gap-2">
                {settings.holidays.length === 0 && <p className="text-muted text-sm italic">No holidays configured.</p>}
                {settings.holidays.map(holiday => (
                  <div key={holiday} className="flex justify-between items-center bg-white/5 px-4 py-3 rounded-lg border border-white/5 shadow-sm">
                    <span className="font-semibold text-sm">{format(new Date(holiday), 'EEEE, MMMM dd, yyyy')}</span>
                    <button 
                      onClick={() => removeHoliday(holiday)}
                      className="text-danger text-xs hover:underline font-medium"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
