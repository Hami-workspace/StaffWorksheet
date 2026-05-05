/**
 * storage.js
 * Cloud storage layer using Firebase Realtime Database.
 * All data is stored centrally so every device sees the same data.
 * Session management stays in localStorage (session is device-specific by design).
 */

import { db } from './firebase';
import { ref, get, set, push, child } from 'firebase/database';

// ========================
// Session Manager (LOCAL - stays in localStorage)
// ========================
export const sessionManager = {
  login: (user) => {
    localStorage.setItem('session', JSON.stringify(user));
  },
  logout: () => {
    localStorage.removeItem('session');
  },
  getSession: () => {
    const session = localStorage.getItem('session');
    return session ? JSON.parse(session) : null;
  }
};

// ========================
// User Manager (CLOUD - Firebase)
// ========================
export const userManager = {
  getUsers: async () => {
    try {
      const snapshot = await get(ref(db, 'users'));
      if (snapshot.exists()) {
        const data = snapshot.val();
        // Convert object to array
        return Object.values(data);
      }
      return [];
    } catch (e) {
      console.error('Error reading users:', e);
      return [];
    }
  },

  addUser: async (user) => {
    try {
      // Use the user id as the key for easy lookup
      await set(ref(db, `users/${user.id}`), user);
    } catch (e) {
      console.error('Error adding user:', e);
    }
  },

  updateUser: async (email, updates) => {
    try {
      const users = await userManager.getUsers();
      const user = users.find(u => u.email === email);
      if (user) {
        const updatedUser = { ...user, ...updates };
        await set(ref(db, `users/${user.id}`), updatedUser);
      }
    } catch (e) {
      console.error('Error updating user:', e);
    }
  },

  getUserByEmail: async (email) => {
    try {
      const users = await userManager.getUsers();
      return users.find(u => u.email === email) || null;
    } catch (e) {
      console.error('Error finding user:', e);
      return null;
    }
  }
};

// ========================
// Attendance Manager (CLOUD - Firebase)
// ========================
export const attendanceManager = {
  getAttendance: async (userId, dateStr) => {
    try {
      const snapshot = await get(ref(db, `attendance/${userId}/${dateStr}`));
      return snapshot.exists() ? snapshot.val() : null;
    } catch (e) {
      console.error('Error reading attendance:', e);
      return null;
    }
  },

  saveAttendance: async (userId, dateStr, data) => {
    try {
      await set(ref(db, `attendance/${userId}/${dateStr}`), data);
    } catch (e) {
      console.error('Error saving attendance:', e);
    }
  },

  getHistory: async (userId, dates) => {
    try {
      const results = [];
      for (const dateStr of dates) {
        const data = await attendanceManager.getAttendance(userId, dateStr);
        results.push({ date: dateStr, data });
      }
      return results;
    } catch (e) {
      console.error('Error reading history:', e);
      return [];
    }
  }
};

// ========================
// Task Manager (CLOUD - Firebase)
// ========================
export const taskManager = {
  getTasks: async (userId, dateStr) => {
    try {
      const snapshot = await get(ref(db, `tasks/${userId}/${dateStr}`));
      if (snapshot.exists()) {
        const data = snapshot.val();
        return Array.isArray(data) ? data : Object.values(data);
      }
      return [];
    } catch (e) {
      console.error('Error reading tasks:', e);
      return [];
    }
  },

  saveTasks: async (userId, dateStr, tasks) => {
    try {
      await set(ref(db, `tasks/${userId}/${dateStr}`), tasks);
    } catch (e) {
      console.error('Error saving tasks:', e);
    }
  },

  addTask: async (userId, dateStr, task) => {
    try {
      const tasks = await taskManager.getTasks(userId, dateStr);
      tasks.push({ ...task, id: Date.now().toString() });
      await taskManager.saveTasks(userId, dateStr, tasks);
    } catch (e) {
      console.error('Error adding task:', e);
    }
  },

  updateTask: async (userId, dateStr, taskId, updates) => {
    try {
      const tasks = await taskManager.getTasks(userId, dateStr);
      const index = tasks.findIndex(t => t.id === taskId);
      if (index !== -1) {
        tasks[index] = { ...tasks[index], ...updates };
        await taskManager.saveTasks(userId, dateStr, tasks);
      }
    } catch (e) {
      console.error('Error updating task:', e);
    }
  }
};

// ========================
// Log Manager (CLOUD - Firebase)
// ========================
export const logManager = {
  getLogs: async () => {
    try {
      const snapshot = await get(ref(db, 'activity_logs'));
      if (snapshot.exists()) {
        const data = snapshot.val();
        return Array.isArray(data) ? data : Object.values(data);
      }
      return [];
    } catch (e) {
      console.error('Error reading logs:', e);
      return [];
    }
  },

  addLog: async (email, action, details) => {
    try {
      const logs = await logManager.getLogs();
      logs.push({
        id: Date.now().toString(),
        email,
        action,
        details,
        timestamp: new Date().toISOString()
      });
      // Keep only last 1000 logs
      while (logs.length > 1000) logs.shift();
      await set(ref(db, 'activity_logs'), logs);
    } catch (e) {
      console.error('Error adding log:', e);
    }
  }
};

// ========================
// Settings Manager (CLOUD - Firebase)
// ========================
export const settingsManager = {
  getSettings: async () => {
    try {
      const snapshot = await get(ref(db, 'settings'));
      if (snapshot.exists()) {
        return snapshot.val();
      }
      return {
        lockTime: '19:00',
        officeTime: '09:00',
        holidays: []
      };
    } catch (e) {
      console.error('Error reading settings:', e);
      return {
        lockTime: '19:00',
        officeTime: '09:00',
        holidays: []
      };
    }
  },

  saveSettings: async (settings) => {
    try {
      await set(ref(db, 'settings'), settings);
    } catch (e) {
      console.error('Error saving settings:', e);
    }
  }
};
