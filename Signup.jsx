import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { userManager, sessionManager, logManager } from '../../utils/storage';
import { UserPlus, Loader2 } from 'lucide-react';

export default function Signup() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    department: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match');
        setLoading(false);
        return;
      }

      const existingUser = await userManager.getUserByEmail(formData.email);
      if (existingUser) {
        setError('Email already registered');
        setLoading(false);
        return;
      }

      if (formData.email === 'Admin') {
        setError('Invalid email address');
        setLoading(false);
        return;
      }

      const newUser = {
        id: Date.now().toString(),
        fullName: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        department: formData.department,
        password: btoa(formData.password), // Basic Base64 encoding
        status: 'active',
        failedAttempts: 0,
        registeredAt: new Date().toISOString()
      };

      await userManager.addUser(newUser);
      await logManager.addLog(newUser.email, 'Account Created', `Registered in ${formData.department} department`);
      
      // Auto login
      sessionManager.login({ ...newUser, role: 'staff' });
      navigate('/staff');
    } catch (err) {
      console.error('Signup error:', err);
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center w-full min-h-screen py-10 relative overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Decorative background blobs */}
      <div className="absolute top-[10%] right-[10%] w-96 h-96 bg-primary/20 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-[10%] left-[10%] w-96 h-96 bg-secondary/20 rounded-full blur-[100px] pointer-events-none"></div>

      <div className="glass-panel relative z-10" style={{ width: '100%', maxWidth: '480px', padding: '3rem' }}>
        <div className="flex flex-col items-center mb-8">
          <div className="bg-success/20 p-4 rounded-2xl mb-4 shadow-[0_0_20px_rgba(16,185,129,0.3)]">
            <UserPlus size={36} className="text-success" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Create Account</h2>
          <p className="text-muted text-sm mt-2">Register for staff access</p>
        </div>

        {error && (
          <div className="bg-danger/10 border-l-4 border-danger text-danger p-3 mb-6 text-sm animate-fade-in flex items-center gap-2">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSignup} className="flex flex-col gap-5">
          <div className="relative">
            <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Full Name</label>
            <input 
              type="text" 
              name="fullName"
              value={formData.fullName} 
              onChange={handleChange}
              placeholder="John Doe"
              required 
              disabled={loading}
              className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success transition-all"
            />
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="relative">
              <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Email Address</label>
              <input 
                type="email" 
                name="email"
                value={formData.email} 
                onChange={handleChange}
                placeholder="john@example.com"
                required 
                disabled={loading}
                className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success transition-all"
              />
            </div>
            <div className="relative">
              <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Phone (Optional)</label>
              <input 
                type="tel" 
                name="phone"
                value={formData.phone} 
                onChange={handleChange}
                placeholder="+1234567890"
                disabled={loading}
                className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success transition-all"
              />
            </div>
          </div>

          <div className="relative">
            <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Department</label>
            <select 
              name="department" 
              value={formData.department} 
              onChange={handleChange}
              required
              disabled={loading}
              className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success transition-all"
            >
              <option value="" disabled>Select Department</option>
              <option value="Engineering">Engineering</option>
              <option value="Design">Design</option>
              <option value="Marketing">Marketing</option>
              <option value="Sales">Sales</option>
              <option value="HR">HR</option>
              <option value="Operations">Operations</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="relative">
              <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Password</label>
              <input 
                type="password" 
                name="password"
                value={formData.password} 
                onChange={handleChange}
                placeholder="••••••••"
                required 
                disabled={loading}
                minLength={6}
                className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success transition-all"
              />
            </div>
            <div className="relative">
              <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Confirm Password</label>
              <input 
                type="password" 
                name="confirmPassword"
                value={formData.confirmPassword} 
                onChange={handleChange}
                placeholder="••••••••"
                required 
                disabled={loading}
                className="bg-black/5 dark:bg-white/5 border-transparent focus:border-success transition-all"
              />
            </div>
          </div>
          
          <button type="submit" disabled={loading} className="btn-success w-full py-3 mt-4 text-base shadow-[0_8px_20px_rgba(16,185,129,0.3)] flex items-center justify-center gap-2">
            {loading ? <Loader2 size={20} className="animate-spin" /> : <UserPlus size={20} />}
            {loading ? 'Creating Account...' : 'Register Account'}
          </button>
        </form>

        <div className="text-center mt-8 text-sm">
          <span className="text-muted">Already have an account? </span>
          <Link to="/login" className="font-semibold text-success hover:underline">Sign in here</Link>
        </div>
      </div>
    </div>
  );
}
