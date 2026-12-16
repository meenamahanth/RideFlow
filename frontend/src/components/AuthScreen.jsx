import { useState } from 'react';
import { ArrowRight, CarFront, Eye, EyeOff, LockKeyhole, Mail, MapPin, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function AuthScreen() {
  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '' });

  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: form.email.trim(), password: form.password,
          options: { data: { full_name: form.fullName.trim(), phone: form.phone.trim() ? (form.phone.trim().startsWith('+') ? form.phone.trim() : `+91${form.phone.trim()}`) : null } }
        });
        if (authError) throw authError;
        if (!data.session) setMessage('Account created. Check your email to confirm your address, then sign in.');
        else setMessage('Welcome to RideFlow. Your account is ready.');
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: form.email.trim(), password: form.password
        });
        if (authError) throw authError;
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="brand brand-light"><span className="brand-mark"><CarFront size={21}/></span><span>rideflow<span className="brand-dot">.</span></span></div>
        <div className="story-copy">
          <span className="eyebrow"><Sparkles size={14}/> YOUR CITY, IN MOTION</span>
          <h1>Every journey.<br/><em>Better connected.</em></h1>
          <p>A smoother way to get where you're going. Book a ride, follow your trip, and move with confidence.</p>
          <div className="story-points">
            <span><ShieldCheck size={16}/> Secure accounts</span>
            <span><MapPin size={16}/> Live trip updates</span>
            <span><CarFront size={16}/> One connected ride experience</span>
          </div>
        </div>
        <div className="story-footer">A smarter ride experience, built around you.</div>
        <div className="story-orb orb-one"/><div className="story-orb orb-two"/>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <div className="mobile-brand brand"><span className="brand-mark"><CarFront size={20}/></span><span>rideflow<span className="brand-dot">.</span></span></div>
          <div className="auth-heading">
            <span className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</span>
            <h2>{mode === 'login' ? 'Sign in to RideFlow' : 'Create your account'}</h2>
            <p>{mode === 'login' ? 'Your next journey is just around the corner.' : 'Join the community and start moving.'}</p>
          </div>
          <div className="auth-switch">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setMessage(''); }}>Sign in</button>
            <button className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); setMessage(''); }}>Create account</button>
          </div>
          <form onSubmit={submit} className="auth-form">
            {mode === 'signup' && <>
              <label>Full name<div className="field"><UserRound size={17}/><input autoComplete="name" required minLength={2} maxLength={100} placeholder="Your full name" value={form.fullName} onChange={change('fullName')}/></div></label>
              <label>Phone number <span className="optional">(optional)</span><div className="field"><span className="phone-prefix">+91</span><input autoComplete="tel" placeholder="Your mobile number" value={form.phone} onChange={change('phone')}/></div></label>
            </>}
            <label>Email address<div className="field"><Mail size={17}/><input type="email" autoComplete="email" required placeholder="you@example.com" value={form.email} onChange={change('email')}/></div></label>
            <label>Password<div className="field"><LockKeyhole size={17}/><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={8} placeholder="At least 8 characters" value={form.password} onChange={change('password')}/><button type="button" className="field-action" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
            {error && <div className="alert alert-error">{error}</div>}
            {message && <div className="alert alert-success">{message}</div>}
            <button className="button button-primary button-wide" disabled={busy} type="submit">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={17}/></button>
          </form>
          <p className="auth-legal">By continuing, you agree to use RideFlow responsibly. Your account data is protected by Supabase authentication and database access policies.</p>
        </div>
        <span className="auth-copyright">© {new Date().getFullYear()} RideFlow. Move with confidence.</span>
      </section>
    </main>
  );
}
