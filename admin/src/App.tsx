import React, { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

export default function AdminDashboard() {
  const [token, setToken] = useState<string>(localStorage.getItem('cr_admin_token') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [overview, setOverview] = useState<any>(null);
  const [appeals, setAppeals] = useState<any[]>([]);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [error, setError] = useState('');

  const authFetch = async (path: string, opts: RequestInit = {}) => {
    const res = await fetch(`${API_URL}${path}`, {
      ...opts,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(opts.headers || {}) },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  };

  const loadDashboard = async () => {
    try {
      const [ov, ap, ch] = await Promise.all([
        authFetch('/admin/overview'),
        authFetch('/admin/appeals'),
        authFetch('/admin/challenges'),
      ]);
      setOverview(ov); setAppeals(ap); setChallenges(ch); setError('');
    } catch (e: any) { setError(e.message); }
  };

  useEffect(() => { if (token) loadDashboard(); }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      localStorage.setItem('cr_admin_token', data.accessToken);
      setToken(data.accessToken);
    } catch (err: any) { setError(err.message); }
  };

  if (!token) {
    return (
      <div style={{ minHeight: '100vh', background: '#070812', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', fontFamily: 'system-ui' }}>
        <form onSubmit={handleLogin} style={{ background: '#0F1226', padding: 32, borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 12, width: 340 }}>
          <h2 style={{ color: '#00E5FF', margin: 0 }}>CHALLENGE ROOM ADMIN</h2>
          {error && <p style={{ color: '#EF4444' }}>{error}</p>}
          <input placeholder="Admin Email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ padding: 10, borderRadius: 8 }} />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ padding: 10, borderRadius: 8 }} />
          <button type="submit" style={{ background: '#8B5CF6', color: '#FFF', padding: 12, border: 'none', borderRadius: 8, fontWeight: 700 }}>Login</button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#070812', color: '#FFF', padding: 24, fontFamily: 'system-ui' }}>
      <h1 style={{ color: '#00E5FF' }}>CHALLENGE ROOM AI — CONTROL CENTER</h1>
      {overview && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
          <div>Users: <strong>{overview.totalUsers}</strong></div>
          <div>Active Rooms: <strong>{overview.activeRooms}</strong></div>
          <div>Matches: <strong>{overview.totalMatches}</strong></div>
          <div>Open Appeals: <strong>{overview.openAppeals}</strong></div>
        </div>
      )}
      <h2>Challenges ({challenges.length})</h2>
      {challenges.map((c) => <div key={c.id} style={{ padding: 10, background: '#0F1226', marginBottom: 8, borderRadius: 8 }}>{c.titleEn} / {c.titleAr}</div>)}
    </div>
  );
}
