import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, AlertCircle, ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import GoogleSignInButton from '../../components/auth/GoogleSignInButton.jsx';

export default function AdminLoginPage() {
  const {
    authUser,
    googleClientId,
    loginAdminBackup,
    completeGoogleLogin,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const urlError = new URLSearchParams(location.search).get('error') || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(urlError);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authUser && (authUser.role === 'admin' || authUser.role === 'super_admin')) {
      navigate('/admin', { replace: true });
    }
  }, [authUser, navigate]);

  const handleBackupSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginAdminBackup({ email, password });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err?.message || 'Admin login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (data) => {
    await completeGoogleLogin(data);
    navigate('/admin', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0F1216] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#1B1F23] border border-[#E2E8F0] dark:border-[#2D3238] rounded-[12px] shadow-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[8px] bg-[#0A66C2] text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#191919] dark:text-[#E9ECEF]">
                JobReady Admin Portal
              </h1>
              <p className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                Authorized admins &amp; super admin only
              </p>
            </div>
          </div>
          <a
            href="/login"
            className="text-xs text-[#0A66C2] hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Student</span>
          </a>
        </div>

        {error && (
          <div className="p-3 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#191919] dark:text-[#E9ECEF]">
            Sign in with your approved Admin Google account
          </div>
          <GoogleSignInButton
            portal="admin"
            googleClientId={googleClientId}
            onSuccess={handleGoogleSuccess}
            onError={(msg) => setError(msg)}
            label="Continue with Google (Admin)"
          />
        </div>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#E2E8F0] dark:border-[#2D3238]" />
          <span className="shrink mx-3 text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
            Super Admin backup login
          </span>
          <div className="flex-grow border-t border-[#E2E8F0] dark:border-[#2D3238]" />
        </div>

        <form onSubmit={handleBackupSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Super Admin Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#65676B] absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kshitizsinghgkp@gmail.com"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Admin Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#65676B] absolute left-3 top-2.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F8FAFC] dark:bg-[#111315]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-[8px] bg-[#191919] dark:bg-[#0A66C2] hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign in with Super Admin Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
