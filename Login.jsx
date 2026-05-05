import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { sessionManager, userManager, logManager } from '../../utils/storage';
import { LogIn, ShieldAlert, Loader2 } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Admin login check
      if (email === 'Admin' && password === 'Adminp123') {
        sessionManager.login({ role: 'admin', name: 'System Admin', loginTime: new Date().toISOString() });
        navigate('/admin');
        return;
      }

      // Staff login check
      const user = await userManager.getUserByEmail(email);
      if (!user) {
        setError('Invalid email or password.');
        setLoading(false);
        return;
      }

      if (user.status === 'inactive') {
        setError('Your account is inactive. Contact Admin.');
        await logManager.addLog(email, 'Failed Login', 'Attempted login on inactive account');
        setLoading(false);
        return;
      }

      if (user.failedAttempts >= 3) {
        setError('Account locked due to too many failed attempts. Contact Admin.');
        await logManager.addLog(email, 'Failed Login', 'Attempted login on locked account');
        setLoading(false);
        return;
      }

      let decodedPassword;
      try {
        // Check if it's base64 encoded
        decodedPassword = atob(user.password);
      } catch (e) {
        // Fallback for older plaintext accounts
        decodedPassword = user.password;
        // Auto-migrate to base64
        await userManager.updateUser(email, { password: btoa(user.password) });
      }

      if (decodedPassword !== password) {
        const newAttempts = (user.failedAttempts || 0) + 1;
        await userManager.updateUser(email, { failedAttempts: newAttempts });
        
        if (newAttempts >= 3) {
          await logManager.addLog(email, 'Account Locked', '3 failed login attempts');
          setError('Account locked due to too many failed attempts. Contact Admin.');
        } else {
          await logManager.addLog(email, 'Failed Login', `Wrong password (${newAttempts}/3 attempts)`);
          setError('Invalid email or password.');
        }
        setLoading(false);
        return;
      }

      // Reset failed attempts on success
      await userManager.updateUser(email, { failedAttempts: 0 });
      
      const sessionData = { ...user, role: 'staff', loginTime: new Date().toISOString() };
      sessionManager.login(sessionData);
      await logManager.addLog(email, 'Login', 'User logged in successfully');
      navigate('/staff');
    } catch (err) {
      console.error('Login error:', err);
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

    return (
    <div className="flex items-center justify-center w-full min-h-screen relative overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Decorative background blobs */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-primary/20 rounded-full blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-secondary/20 rounded-full blur-[100px] pointer-events-none"></div>
      
      <div className="glass-panel relative z-10" style={{ width: '100%', maxWidth: '420px', padding: '3rem' }}>
        <div className="flex flex-col items-center mb-8">
          <div className="bg-primary/20 p-4 rounded-2xl mb-4 shadow-[0_0_20px_rgba(59,130,246,0.3)]">
            <ShieldAlert size={36} className="text-primary" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Welcome Back</h2>
          <p className="text-muted text-sm mt-2">Sign in to your account to continue</p>
        </div>

        {error && (
          <div className="bg-danger/10 border-l-4 border-danger text-danger p-3 mb-6 text-sm animate-fade-in flex items-center gap-2">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="flex flex-col gap-5">
          <div className="relative">
            <label className="text-xs font-semibold text-muted uppercase tracking-wider mb-1 block">Email / Username</label>
            <input 
              type="text" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email or Admin"
              required 
              disabled={loading}
              className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary transition-all"
            />
          </div>
          <div className="relative">
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-semibold text-muted uppercase tracking-wider block">Password</label>
              <a href="#" className="text-xs text-primary hover:text-secondary transition-colors" onClick={(e) => { e.preventDefault(); alert('Please contact your administrator to reset your password.'); }}>Forgot Password?</a>
            </div>
            <input 
              type="password" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required 
              disabled={loading}
              className="bg-black/5 dark:bg-white/5 border-transparent focus:border-primary transition-all"
            />
          </div>

          <div className="flex items-center gap-2 mt-1 mb-2">
            <input type="checkbox" id="remember" className="w-4 h-4 rounded border-white/20 accent-primary cursor-pointer" />
            <label htmlFor="remember" className="text-sm text-muted cursor-pointer select-none">Remember me for 30 days</label>
          </div>
          
          <button type="submit" disabled={loading} className="btn-primary w-full py-3 mt-2 text-base shadow-[0_8px_20px_rgba(59,130,246,0.3)] flex items-center justify-center gap-2">
            {loading ? <Loader2 size={20} className="animate-spin" /> : <LogIn size={20} />}
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="text-center mt-8 text-sm">
          <span className="text-muted">Don't have an account? </span>
          <Link to="/signup" className="font-semibold text-primary hover:underline">Register here</Link>
        </div>
      </div>
    </div>
  );
}
