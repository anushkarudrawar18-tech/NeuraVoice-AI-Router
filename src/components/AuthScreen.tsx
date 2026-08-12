/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Mail, Lock, Shield, ArrowRight } from 'lucide-react';

interface AuthScreenProps {
  onLoginSuccess: (user: any) => void;
}

export default function AuthScreen({ onLoginSuccess }: AuthScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, isAnonymous: false })
      });
      const data = await response.json();
      if (data.success) {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAnonymous = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAnonymous: true })
      });
      const data = await response.json();
      if (data.success) {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      console.error('Anonymous login error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="auth_container" className="min-h-screen bg-[#0F172A] flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="w-12 h-12 bg-sky-500 rounded-2xl flex items-center justify-center font-extrabold text-white text-2xl shadow-xl shadow-sky-500/20 mx-auto mb-4">Φ</div>
        <h2 className="text-center text-3xl font-semibold text-white tracking-tight">
          MultiAI Console
        </h2>
        <p className="mt-2 text-center text-sm text-slate-400">
          Seamless switching, real-time failover, enterprise dashboard.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-slate-800/40 backdrop-blur-md py-8 px-4 shadow-xl rounded-2xl sm:px-10 border border-slate-700/50">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Email address
              </label>
              <div className="mt-1.5 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-500 text-sm rounded-xl focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40 block w-full pl-10 p-2.5 outline-none transition-all"
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Password
              </label>
              <div className="mt-1.5 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-slate-200 placeholder-slate-500 text-sm rounded-xl focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40 block w-full pl-10 p-2.5 outline-none transition-all"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center">
                <input
                  id="remember-me"
                  type="checkbox"
                  className="h-4 w-4 text-sky-500 focus:ring-sky-500 border-slate-700 rounded bg-slate-900"
                  defaultChecked
                />
                <label htmlFor="remember-me" className="ml-2 block">
                  Remember me
                </label>
              </div>
              <button
                type="button"
                className="font-medium text-sky-400 hover:text-sky-300 transition-colors"
                onClick={() => alert("Password reset link sent to email (simulated).")}
              >
                Forgot your password?
              </button>
            </div>

            <div>
              <button
                id="btn_submit_auth"
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-xl shadow-lg text-sm font-semibold text-white bg-sky-500 hover:bg-sky-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-sky-500 disabled:opacity-50 transition-all font-sans cursor-pointer shadow-sky-500/10"
              >
                {loading ? 'Processing...' : isSignUp ? 'Create Account' : 'Sign In'}
              </button>
            </div>
          </form>

          <div className="mt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-700/50" />
              </div>
              <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-wider">
                <span className="px-2 bg-[#17223b] rounded-full py-0.5 text-slate-400">Or connect with</span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                id="btn_google_signin"
                type="button"
                onClick={() => {
                  setEmail('prajwalchidrewar@gmail.com');
                  setPassword('password123');
                  alert("Google Account detected! Click Sign In to log in as prajwalchidrewar@gmail.com");
                }}
                className="w-full inline-flex justify-center py-2 px-4 border border-slate-700 rounded-xl shadow-sm bg-slate-800/50 text-sm font-medium text-slate-300 hover:bg-slate-700/40 transition-colors cursor-pointer"
              >
                <span>Google</span>
              </button>

              <button
                id="btn_anonymous_signin"
                type="button"
                onClick={handleAnonymous}
                disabled={loading}
                className="w-full inline-flex justify-center py-2 px-4 border border-slate-700 rounded-xl shadow-sm bg-slate-800/50 text-sm font-medium text-slate-300 hover:bg-slate-700/40 transition-colors cursor-pointer"
              >
                <Shield className="h-4 w-4 mr-1.5 text-slate-400" />
                <span>Guest Access</span>
              </button>
            </div>
          </div>

          <div className="mt-6 text-center text-xs text-slate-400">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              className="font-medium text-sky-400 hover:text-sky-300 underline transition-colors cursor-pointer"
              onClick={() => setIsSignUp(!isSignUp)}
            >
              {isSignUp ? 'Sign In' : 'Create Free Account'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
