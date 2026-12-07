import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthModal({ isOpen, onClose }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('generator');
  const [organization, setOrganization] = useState('');
  const [address, setAddress] = useState('Mandya, Karnataka');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({
          name,
          email,
          password,
          role,
          organization,
          location: {
            address,
            lat: 12.5218,
            lng: 76.8951,
          },
        });
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
      display: 'grid', placeItems: 'center', zIndex: 1000, padding: '16px'
    }}>
      <div style={{
        background: '#fff', borderRadius: '16px', padding: '28px',
        width: '100%', maxWidth: '420px', border: '1px solid var(--line)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '20px' }}>
            {mode === 'login' ? 'Sign In to AgriCycle' : 'Create AgriCycle Account'}
          </h2>
          <button onClick={onClose} style={{ border: 0, background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>✕</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`btn ${mode === 'login' ? 'btn-green' : 'btn-outline'}`}
            style={{ flex: 1, padding: '8px', fontSize: '12px' }}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`btn ${mode === 'register' ? 'btn-green' : 'btn-outline'}`}
            style={{ flex: 1, padding: '8px', fontSize: '12px' }}
          >
            Register
          </button>
        </div>

        {error && (
          <div style={{
            background: '#fef2f2', color: '#b91c1c', padding: '10px 12px',
            borderRadius: '8px', fontSize: '12px', marginBottom: '14px', border: '1px solid #fecaca'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {mode === 'register' && (
            <>
              <input
                placeholder="Full Name"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }}
              />
              <select
                value={role}
                onChange={e => setRole(e.target.value)}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }}
              >
                <option value="generator">Generator (Farmer / Producer)</option>
                <option value="utilizer">Utilizer (Industry / Buyer)</option>
              </select>
              <input
                placeholder="Organization / Farm Name (optional)"
                value={organization}
                onChange={e => setOrganization(e.target.value)}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }}
              />
              <input
                placeholder="Location Address"
                value={address}
                onChange={e => setAddress(e.target.value)}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }}
              />
            </>
          )}

          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }}
          />
          <input
            type="password"
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            minLength={6}
            style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }}
          />

          <button type="submit" disabled={submitting} className="btn btn-green" style={{ padding: '12px', marginTop: '4px' }}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
