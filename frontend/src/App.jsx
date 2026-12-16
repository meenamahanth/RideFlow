import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownLeft, ArrowDownRight, ArrowRight, Bell, CarFront, Check, CheckCircle2,
  ChevronDown, CircleHelp, Clock3, Compass, Gauge, Home, LogOut, MapPin, Menu, Navigation,
  Plus, RefreshCw, ShieldCheck, SlidersHorizontal, Sparkles, UserRound, Users, Wallet,
  X, XCircle, Zap
} from 'lucide-react';
import AuthScreen from './components/AuthScreen';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { estimateFare, formatDate, formatINR, nextRideStatus, rideStatusLabel, titleCase } from './lib/rideflow';

const NAV = {
  rider: [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'book', label: 'Book a ride', icon: Plus },
    { id: 'rides', label: 'My journeys', icon: Compass },
    { id: 'driver', label: 'Become a driver', icon: CarFront }
  ],
  driver: [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'open', label: 'Find rides', icon: Compass },
    { id: 'rides', label: 'My trips', icon: CarFront },
    { id: 'driver', label: 'Driver profile', icon: UserRound }
  ],
  admin: [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'admin', label: 'Driver approvals', icon: ShieldCheck },
    { id: 'rides', label: 'All journeys', icon: Compass }
  ]
};

const EMPTY_FORM = { pickup: '', dropoff: '', distance: '' };
const statusClass = (status) => `status status-${status}`;

function SetupScreen() {
  return <div className="setup-screen"><div className="setup-card"><span className="brand-mark"><CarFront size={22}/></span><p className="eyebrow">ONE LAST CONFIGURATION</p><h1>Connect RideFlow to Supabase</h1><p>Add your Supabase project URL and publishable key to <code>frontend/.env</code>. Never use a service-role or secret key in the browser.</p><pre>VITE_SUPABASE_URL=https://vetizbyteymceiaobfnq.supabase.co{`\n`}VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...</pre><p>Then restart the Vite development server or redeploy the frontend on Vercel.</p></div></div>;
}

function Metric({ icon: Icon, label, value, hint, tone = '' }) {
  return <article className="metric-card"><span className={`metric-icon ${tone}`}><Icon size={19}/></span><div className="metric-content"><span>{label}</span><strong>{value}</strong><small>{hint}</small></div></article>;
}

function RideRow({ ride, role, busyId, location, onCancel, onAccept, onAdvance, onEvents }) {
  const upcoming = nextRideStatus(ride.status);
  return <article className="ride-row">
    <div className="ride-main">
      <div className="ride-path"><span className="path-dot pickup-dot"/><div><small>PICKUP</small><strong>{ride.pickup_address}</strong></div></div>
      <div className="path-line"/>
      <div className="ride-path"><span className="path-dot drop-dot"/><div><small>DROP-OFF</small><strong>{ride.dropoff_address}</strong></div></div>
    </div>
    <div className="ride-meta"><span className={statusClass(ride.status)}>{rideStatusLabel(ride.status)}</span><strong>{formatINR(ride.final_fare ?? ride.estimated_fare)}</strong><small>{Number(ride.estimated_distance_km).toFixed(1)} km · {formatDate(ride.created_at)}</small></div>
    {location && <div className="ride-live-location"><Navigation size={12}/> Live coordinates: {Number(location.latitude).toFixed(5)}, {Number(location.longitude).toFixed(5)} <span>· Updated {formatDate(location.updated_at)}</span></div>}
    <div className="ride-actions">
      {role === 'driver' && ride.status === 'requested' && <button className="button button-primary button-small" disabled={busyId === ride.id} onClick={() => onAccept(ride.id)}>{busyId === ride.id ? 'Accepting…' : 'Accept ride'}</button>}
      {role === 'driver' && upcoming && <button className="button button-secondary button-small" disabled={busyId === ride.id} onClick={() => onAdvance(ride)}>{titleCase(upcoming.replaceAll('_', ' '))}</button>}
      {role !== 'driver' && ['requested', 'accepted', 'driver_arriving'].includes(ride.status) && <button className="button button-quiet button-small" disabled={busyId === ride.id} onClick={() => onCancel(ride.id)}>Cancel</button>}
      <button className="icon-button" aria-label="View trip activity" onClick={() => onEvents(ride)}><Activity size={17}/></button>
    </div>
  </article>;
}

function AppShell({ session, profile, onSignOut, onRefreshProfile }) {
  const [section, setSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [rides, setRides] = useState([]);
  const [openRides, setOpenRides] = useState([]);
  const [locations, setLocations] = useState({});
  const [driver, setDriver] = useState(null);
  const [applications, setApplications] = useState([]);
  const [metrics, setMetrics] = useState({ users: 0, rides: 0, pending: 0, drivers: 0, completed: 0 });
  const [rideForm, setRideForm] = useState(EMPTY_FORM);
  const [driverForm, setDriverForm] = useState({ license: '', make: '', model: '', color: '', plate: '' });
  const [eventRide, setEventRide] = useState(null);
  const [events, setEvents] = useState([]);
  const [profileMenu, setProfileMenu] = useState(false);
  const role = profile?.role ?? 'rider';
  const navItems = NAV[role] ?? NAV.rider;
  const fare = useMemo(() => estimateFare(rideForm.distance), [rideForm.distance]);

  const notify = (kind, message) => {
    setNotice({ kind, message });
    window.setTimeout(() => setNotice(null), 4200);
  };

  const loadData = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [driverRes, rideRes] = await Promise.all([
        supabase.from('drivers').select('*').eq('id', session.user.id).maybeSingle(),
        supabase.from('rides').select('*').order('created_at', { ascending: false }).limit(50)
      ]);
      if (driverRes.error) throw driverRes.error;
      if (rideRes.error) throw rideRes.error;
      setDriver(driverRes.data);
      setRides(rideRes.data ?? []);
      const activeDriverIds = [...new Set((rideRes.data ?? []).filter((ride) => ride.driver_id && ['accepted', 'driver_arriving', 'in_progress'].includes(ride.status)).map((ride) => ride.driver_id))];
      if (activeDriverIds.length) {
        const locationRes = await supabase.from('driver_locations').select('driver_id, latitude, longitude, updated_at').in('driver_id', activeDriverIds);
        if (locationRes.error) throw locationRes.error;
        setLocations(Object.fromEntries((locationRes.data ?? []).map((item) => [item.driver_id, item])));
      } else setLocations({});

      if (role === 'driver' || role === 'admin') {
        const openRes = await supabase.from('rides').select('*').eq('status', 'requested').is('driver_id', null).order('created_at', { ascending: true }).limit(50);
        if (openRes.error) throw openRes.error;
        setOpenRides(openRes.data ?? []);
      } else setOpenRides([]);

      if (role === 'admin') {
        const [users, allRides, pending, approved, complete, apps] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('rides').select('id', { count: 'exact', head: true }),
          supabase.from('drivers').select('id', { count: 'exact', head: true }).eq('approval_status', 'pending'),
          supabase.from('drivers').select('id', { count: 'exact', head: true }).eq('approval_status', 'approved'),
          supabase.from('rides').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
          supabase.from('drivers').select('id, license_number, vehicle_make, vehicle_model, vehicle_color, plate_number, approval_status, availability_status, created_at, profile:profiles!drivers_id_fkey(full_name, phone)').order('created_at', { ascending: false }).limit(100)
        ]);
        const failed = [users, allRides, pending, approved, complete, apps].find((result) => result.error);
        if (failed) throw failed.error;
        setMetrics({ users: users.count ?? 0, rides: allRides.count ?? 0, pending: pending.count ?? 0, drivers: approved.count ?? 0, completed: complete.count ?? 0 });
        setApplications(apps.data ?? []);
      }
    } catch (error) {
      if (!quiet) notify('error', error.message || 'Could not load your RideFlow data.');
    } finally { if (!quiet) setLoading(false); }
  }, [role, session.user.id]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const channel = supabase.channel(`rideflow-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rides' }, () => loadData(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'drivers' }, () => loadData(true))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${session.user.id}` }, () => onRefreshProfile())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'driver_locations' }, () => loadData(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ride_events' }, () => loadData(true))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadData, onRefreshProfile, session.user.id]);

  const runAction = async (key, task, successMessage) => {
    setBusy(key);
    try { await task(); await loadData(true); if (successMessage) notify('success', successMessage); }
    catch (error) { notify('error', error.message || 'The action could not be completed.'); }
    finally { setBusy(''); }
  };

  async function createRide(event) {
    event.preventDefault();
    const estimatedFare = estimateFare(rideForm.distance);
    if (!estimatedFare) return notify('error', 'Enter a distance between 0 and 250 km.');
    await runAction('create-ride', async () => {
      const { error } = await supabase.from('rides').insert({
        rider_id: session.user.id,
        pickup_address: rideForm.pickup.trim(),
        dropoff_address: rideForm.dropoff.trim(),
        estimated_distance_km: Number(rideForm.distance),
        estimated_fare: estimatedFare
      });
      if (error) throw error;
      setRideForm(EMPTY_FORM); setSection('rides');
    }, 'Your ride request has been created.');
  }

  async function applyDriver(event) {
    event.preventDefault();
    await runAction('driver-apply', async () => {
      const { error } = await supabase.from('drivers').insert({
        id: session.user.id, license_number: driverForm.license.trim(), vehicle_make: driverForm.make.trim(),
        vehicle_model: driverForm.model.trim(), vehicle_color: driverForm.color.trim(), plate_number: driverForm.plate.trim()
      });
      if (error) throw error;
      setDriverForm({ license: '', make: '', model: '', color: '', plate: '' });
    }, 'Driver application submitted for review.');
  }

  async function acceptRide(rideId) {
    await runAction(rideId, async () => {
      const { error } = await supabase.rpc('accept_ride', { p_ride_id: rideId });
      if (error) throw error;
    }, 'Ride accepted. You are now assigned to this trip.');
  }

  async function advanceRide(ride) {
    const status = nextRideStatus(ride.status);
    if (!status) return;
    await runAction(ride.id, async () => {
      const { error } = await supabase.rpc('update_ride_status', { p_ride_id: ride.id, p_new_status: status, p_note: null });
      if (error) throw error;
    }, `Trip status updated to ${rideStatusLabel(status).toLowerCase()}.`);
  }

  async function cancelRide(rideId) {
    if (!window.confirm('Cancel this ride request?')) return;
    await runAction(rideId, async () => {
      const { error } = await supabase.rpc('cancel_ride', { p_ride_id: rideId, p_reason: 'Cancelled by user' });
      if (error) throw error;
    }, 'Ride cancelled.');
  }

  async function setAvailability(available) {
    await runAction('availability', async () => {
      const { error } = await supabase.rpc('set_driver_availability', { p_available: available });
      if (error) throw error;
    }, available ? 'You are now online and can accept rides.' : 'You are now offline.');
  }

  async function sendLocation() {
    if (!navigator.geolocation) return notify('error', 'Location services are not available in this browser.');
    setBusy('location');
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const { error } = await supabase.rpc('update_driver_location', {
          p_latitude: position.coords.latitude, p_longitude: position.coords.longitude
        });
        if (error) throw error;
        notify('success', 'Your latest coordinates were shared with the active rider.');
      } catch (error) { notify('error', error.message); }
      finally { setBusy(''); }
    }, (error) => { notify('error', error.message || 'Could not get your location.'); setBusy(''); }, { enableHighAccuracy: true, timeout: 12000 });
  }

  async function reviewApplication(driverId, approved) {
    await runAction(driverId, async () => {
      const { error } = await supabase.rpc('review_driver_application', { p_driver_id: driverId, p_approved: approved });
      if (error) throw error;
    }, approved ? 'Driver application approved.' : 'Driver application rejected.');
  }

  async function openEvents(ride) {
    setEventRide(ride); setEvents([]);
    const { data, error } = await supabase.from('ride_events').select('*').eq('ride_id', ride.id).order('created_at', { ascending: true });
    if (error) notify('error', error.message); else setEvents(data ?? []);
  }

  const ownRides = role === 'rider' ? rides.filter((ride) => ride.rider_id === session.user.id)
    : role === 'driver' ? rides.filter((ride) => ride.driver_id === session.user.id) : rides;
  const activeRides = ownRides.filter((ride) => ['accepted', 'driver_arriving', 'in_progress'].includes(ride.status));
  const completedRides = ownRides.filter((ride) => ride.status === 'completed');
  const firstName = (profile?.full_name || 'there').split(' ')[0];

  function pageTitle() {
    const labels = { overview: 'Overview', book: 'Book a ride', rides: role === 'driver' ? 'My trips' : 'My journeys', open: 'Find available rides', driver: role === 'driver' ? 'Driver profile' : 'Become a driver', admin: 'Driver approvals' };
    return labels[section] ?? 'Overview';
  }

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><div className="brand"><span className="brand-mark"><CarFront size={20}/></span><span>rideflow<span className="brand-dot">.</span></span></div><button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)}><X size={18}/></button></div>
      <div className="workspace-pill"><span className="workspace-dot"/> LIVE WORKSPACE <ChevronDown size={14}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="side-nav">{navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setSection(id); setSidebarOpen(false); }} className={`nav-item ${section === id ? 'nav-active' : ''}`}><Icon size={18}/><span>{label}</span>{id === 'admin' && metrics.pending > 0 && <i>{metrics.pending}</i>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="help-card"><span><CircleHelp size={17}/></span><strong>Need a hand?</strong><p>RideFlow is here to keep your journey smooth.</p><button onClick={() => notify('success', 'For support, contact your RideFlow administrator.')}>Get support <ArrowRight size={14}/></button></div>
        <div className="sidebar-user"><div className="avatar">{firstName.slice(0, 1).toUpperCase()}</div><div className="user-copy"><strong>{profile?.full_name}</strong><span>{titleCase(role)} account</span></div><button className="icon-button" onClick={onSignOut} title="Sign out"><LogOut size={17}/></button></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="icon-button menu-toggle" onClick={() => setSidebarOpen(true)}><Menu size={20}/></button><div className="breadcrumb"><span>Workspace</span><span className="crumb-sep">/</span><strong>{pageTitle()}</strong></div></div><div className="topbar-right"><div className="system-status"><span/> All systems operational</div><button className="icon-button" title="Refresh data" onClick={() => loadData()}><RefreshCw size={17}/></button><div className="profile-wrap"><button className="profile-trigger" onClick={() => setProfileMenu((v) => !v)}><span className="avatar avatar-small">{firstName.slice(0, 1).toUpperCase()}</span><ChevronDown size={14}/></button>{profileMenu && <div className="profile-menu"><strong>{profile?.full_name}</strong><small>{session.user.email}</small><button onClick={onRefreshProfile}><UserRound size={15}/> Refresh profile</button><button onClick={onSignOut}><LogOut size={15}/> Sign out</button></div>}</div></div></header>

      <div className="page-content">
        {notice && <div className={`toast toast-${notice.kind}`}><span>{notice.kind === 'success' ? <CheckCircle2 size={17}/> : <XCircle size={17}/>}</span>{notice.message}<button onClick={() => setNotice(null)}><X size={15}/></button></div>}
        {loading ? <div className="loading-state"><span className="spinner"/><p>Loading your workspace…</p></div> : <>
          {section === 'overview' && <>
            <div className="welcome-row"><div><span className="eyebrow">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</span><h1>Good to see you, {firstName}<span className="welcome-period">.</span></h1><p>{role === 'admin' ? 'Here is what is happening across RideFlow today.' : role === 'driver' ? 'Your driver workspace is ready. Keep every trip moving.' : 'Where would you like to go today?'}</p></div><div className="welcome-actions"><button className="button button-secondary" onClick={() => loadData()}><RefreshCw size={16}/> Refresh</button>{role === 'rider' && <button className="button button-primary" onClick={() => setSection('book')}><Plus size={17}/> Book a ride</button>}</div></div>
            {role === 'admin' ? <>
              <div className="metric-grid"><Metric icon={Users} label="Total members" value={metrics.users} hint="Registered profiles"/><Metric icon={CarFront} label="Total rides" value={metrics.rides} hint="All ride requests" tone="metric-blue"/><Metric icon={Clock3} label="Pending approvals" value={metrics.pending} hint="Need your review" tone="metric-amber"/><Metric icon={CheckCircle2} label="Completed trips" value={metrics.completed} hint={`${metrics.drivers} approved drivers`} tone="metric-green"/></div>
              <section className="panel"><div className="panel-heading"><div><span className="eyebrow">ACTION REQUIRED</span><h2>Driver applications</h2><p>Review applicants before they can accept rides.</p></div><button className="text-button" onClick={() => setSection('admin')}>View all <ArrowRight size={15}/></button></div>{applications.filter((a) => a.approval_status === 'pending').slice(0, 4).map((app) => <div className="application-row" key={app.id}><div className="applicant-avatar">{(app.profile?.full_name || 'D').slice(0,1)}</div><div className="application-details"><strong>{app.profile?.full_name || 'Driver applicant'}</strong><span>{app.vehicle_make} {app.vehicle_model} · {app.plate_number}</span></div><span className="status status-requested">Pending</span><button className="button button-secondary button-small" onClick={() => setSection('admin')}>Review</button></div>)}{metrics.pending === 0 && <EmptyState icon={ShieldCheck} title="You're all caught up" copy="There are no pending driver applications."/>}</section>
            </> : <>
              <div className="hero-banner"><div className="hero-content"><span className="hero-tag"><Sparkles size={13}/> RIDEFLOW, REIMAGINED</span><h2>{role === 'driver' ? 'Your next trip starts here.' : 'Your next destination awaits.'}</h2><p>{role === 'driver' ? 'Stay available, accept a nearby request and make the journey count.' : 'Plan your route, get a clear fare estimate and enjoy the ride.'}</p><button className="button button-light" onClick={() => setSection(role === 'driver' ? 'open' : 'book')}>{role === 'driver' ? 'Explore ride requests' : 'Plan a journey'} <ArrowRight size={16}/></button></div><div className="hero-art"><div className="art-ring ring-a"/><div className="art-ring ring-b"/><div className="art-pin pin-a"><MapPin size={18}/></div><div className="art-pin pin-b"><Navigation size={18}/></div><div className="art-route"/><div className="art-car"><CarFront size={45}/></div><div className="art-spark spark-a">✦</div><div className="art-spark spark-b">✧</div></div></div>
              <div className="metric-grid"><Metric icon={Compass} label={role === 'driver' ? 'Assigned trips' : 'My journeys'} value={ownRides.length} hint="Visible in your account"/><Metric icon={Activity} label="Active trips" value={activeRides.length} hint="Currently in progress" tone="metric-blue"/><Metric icon={CheckCircle2} label="Completed" value={completedRides.length} hint="Successfully finished" tone="metric-green"/><Metric icon={Wallet} label="Ride estimate" value={formatINR(ownRides[0]?.estimated_fare ?? 0)} hint="Latest trip fare" tone="metric-amber"/></div>
              {role === 'driver' && <div className="driver-status-banner"><div className="driver-status-icon"><CarFront size={20}/></div><div><strong>{driver?.approval_status === 'approved' ? 'Driver account approved' : 'Driver account status'}</strong><span>{driver?.approval_status === 'approved' ? `You are ${driver.availability_status.replace('_', ' ')}. Change your availability below.` : 'Your application must be approved before you can accept rides.'}</span></div>{driver?.approval_status === 'approved' && <button className={`button ${driver.availability_status === 'available' ? 'button-secondary' : 'button-primary'} button-small`} onClick={() => setAvailability(driver.availability_status !== 'available')} disabled={busy === 'availability'}>{driver.availability_status === 'available' ? 'Go offline' : 'Go online'}</button>}</div>}
              <section className="panel"><div className="panel-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>{role === 'driver' ? 'Your latest trips' : 'Recent journeys'}</h2><p>Keep track of your ride activity.</p></div><button className="text-button" onClick={() => setSection('rides')}>See all <ArrowRight size={15}/></button></div>{ownRides.slice(0, 4).map((ride) => <RideRow key={ride.id} ride={ride} role={role} busyId={busy} onCancel={cancelRide} onAccept={acceptRide} onAdvance={advanceRide} onEvents={openEvents} location={locations[ride.driver_id]}/>)}{ownRides.length === 0 && <EmptyState icon={CarFront} title="Your journeys start here" copy={role === 'driver' ? 'Once you accept a ride, your assigned trips will appear here.' : 'Book your first ride and your trip history will appear here.'} action={role === 'rider' ? 'Book a ride' : null} onAction={() => setSection('book')}/>}</section>
            </>}
          </>}

          {section === 'book' && <section className="form-layout"><div className="form-intro"><span className="eyebrow">PLAN YOUR JOURNEY</span><h1>Where to next?</h1><p>Tell us where your trip begins and ends. We'll show you an estimated fare before you request a ride.</p><div className="fare-note"><Wallet size={18}/><div><strong>Simple, transparent pricing</strong><span>₹50 base fare + ₹12 per kilometre</span></div></div><div className="fare-note"><ShieldCheck size={18}/><div><strong>Protected booking</strong><span>Your ride details are visible only to you, assigned drivers and authorized administrators.</span></div></div></div><form className="panel booking-panel" onSubmit={createRide}><div className="panel-heading"><div><span className="eyebrow">NEW REQUEST</span><h2>Ride details</h2></div><span className="mini-chip"><Zap size={13}/> Quick booking</span></div><label className="form-label">Pickup location<div className="input-icon-wrap"><span className="location-marker marker-green"/><input required minLength={5} maxLength={300} placeholder="Enter pickup address" value={rideForm.pickup} onChange={(e) => setRideForm({ ...rideForm, pickup: e.target.value })}/></div></label><label className="form-label">Drop-off location<div className="input-icon-wrap"><span className="location-marker marker-red"/><input required minLength={5} maxLength={300} placeholder="Enter destination address" value={rideForm.dropoff} onChange={(e) => setRideForm({ ...rideForm, dropoff: e.target.value })}/></div></label><label className="form-label">Estimated distance <div className="distance-input"><input required type="number" min="0.1" max="250" step="0.1" placeholder="e.g. 12.5" value={rideForm.distance} onChange={(e) => setRideForm({ ...rideForm, distance: e.target.value })}/><span>KM</span></div></label><div className="fare-summary"><span>Estimated fare</span><strong>{fare === null ? '—' : formatINR(fare)}</strong><small>Distance is a manual estimate for this MVP; routing and map integration are not enabled.</small></div><button className="button button-primary button-wide" type="submit" disabled={busy === 'create-ride' || !fare}>{busy === 'create-ride' ? 'Requesting ride…' : 'Confirm ride request'} <ArrowRight size={17}/></button></form></section>}

          {section === 'rides' && <section className="panel"><div className="panel-heading"><div><span className="eyebrow">YOUR ACTIVITY</span><h2>{role === 'admin' ? 'Platform journeys' : role === 'driver' ? 'Assigned trips' : 'Journey history'}</h2><p>{ownRides.length} {ownRides.length === 1 ? 'trip' : 'trips'} found.</p></div><button className="button button-secondary button-small" onClick={() => loadData()}><RefreshCw size={15}/> Refresh</button></div>{ownRides.map((ride) => <RideRow key={ride.id} ride={ride} role={role} busyId={busy} onCancel={cancelRide} onAccept={acceptRide} onAdvance={advanceRide} onEvents={openEvents} location={locations[ride.driver_id]}/>)}{ownRides.length === 0 && <EmptyState icon={Compass} title="Nothing to show yet" copy="Your ride activity will appear here once you start using RideFlow."/>}</section>}

          {section === 'open' && <section className="panel"><div className="panel-heading"><div><span className="eyebrow">DRIVER MARKETPLACE</span><h2>Available ride requests</h2><p>Accept a request to assign the trip to your driver account.</p></div><button className="button button-secondary button-small" onClick={() => loadData()}><RefreshCw size={15}/> Refresh</button></div>{driver?.approval_status !== 'approved' ? <EmptyState icon={ShieldCheck} title="Approval required" copy="Your driver application must be approved by an administrator before open rides become available."/> : openRides.map((ride) => <RideRow key={ride.id} ride={ride} role="driver" busyId={busy} onCancel={cancelRide} onAccept={acceptRide} onAdvance={advanceRide} onEvents={openEvents} location={locations[ride.driver_id]}/>)}{driver?.approval_status === 'approved' && openRides.length === 0 && <EmptyState icon={Compass} title="No open rides right now" copy="Check again soon. New ride requests will appear here."/>}</section>}

          {section === 'driver' && <section className="form-layout"><div className="form-intro"><span className="eyebrow">DRIVE WITH RIDEFLOW</span><h1>{role === 'driver' ? 'Your driver profile.' : 'Earn on your schedule.'}</h1><p>{role === 'driver' ? 'Review your vehicle information and manage availability.' : 'Apply to become a RideFlow driver. An administrator will review your license and vehicle details.'}</p><div className="fare-note"><ShieldCheck size={18}/><div><strong>Verified driver onboarding</strong><span>Applications stay pending until reviewed by an administrator.</span></div></div><div className="fare-note"><CarFront size={18}/><div><strong>Simple driver controls</strong><span>Approved drivers can go online, accept trips and update ride progress.</span></div></div></div><div className="panel booking-panel">{driver ? <><div className="panel-heading"><div><span className="eyebrow">DRIVER PROFILE</span><h2>{driver.vehicle_make} {driver.vehicle_model}</h2></div><span className={statusClass(driver.approval_status === 'approved' ? 'completed' : 'requested')}>{titleCase(driver.approval_status)}</span></div><div className="detail-grid"><div><small>Vehicle color</small><strong>{driver.vehicle_color}</strong></div><div><small>Registration plate</small><strong>{driver.plate_number}</strong></div><div><small>License number</small><strong>{driver.license_number}</strong></div><div><small>Availability</small><strong>{titleCase(driver.availability_status)}</strong></div></div>{driver.approval_status === 'approved' && <div className="driver-controls"><button className={`button ${driver.availability_status === 'available' ? 'button-secondary' : 'button-primary'}`} disabled={busy === 'availability' || driver.availability_status === 'on_trip'} onClick={() => setAvailability(driver.availability_status !== 'available')}>{driver.availability_status === 'available' ? 'Go offline' : 'Go online'}</button>{driver.availability_status === 'on_trip' && <button className="button button-secondary" onClick={sendLocation} disabled={busy === 'location'}><Navigation size={16}/>{busy === 'location' ? 'Getting location…' : 'Share current location'}</button>}</div>}{driver.approval_status === 'pending' && <div className="alert alert-info">Your application is waiting for administrator review. You'll be able to accept rides after approval.</div>}{driver.approval_status === 'rejected' && <div className="alert alert-error">Your application was rejected. Contact the administrator for next steps.</div>}</> : role !== 'rider' ? <EmptyState icon={CarFront} title="Driver profile unavailable" copy="No driver application is connected to this account."/> : <form onSubmit={applyDriver} className="stack-form"><div className="panel-heading"><div><span className="eyebrow">APPLICATION</span><h2>Driver & vehicle details</h2></div></div><label className="form-label">Driving license number<input required minLength={5} placeholder="Enter license number" value={driverForm.license} onChange={(e) => setDriverForm({ ...driverForm, license: e.target.value })}/></label><div className="two-fields"><label className="form-label">Vehicle make<input required placeholder="e.g. Maruti Suzuki" value={driverForm.make} onChange={(e) => setDriverForm({ ...driverForm, make: e.target.value })}/></label><label className="form-label">Vehicle model<input required placeholder="e.g. Swift" value={driverForm.model} onChange={(e) => setDriverForm({ ...driverForm, model: e.target.value })}/></label></div><div className="two-fields"><label className="form-label">Vehicle color<input required placeholder="e.g. White" value={driverForm.color} onChange={(e) => setDriverForm({ ...driverForm, color: e.target.value })}/></label><label className="form-label">Registration plate<input required placeholder="e.g. AP00XX1234" value={driverForm.plate} onChange={(e) => setDriverForm({ ...driverForm, plate: e.target.value })}/></label></div><button className="button button-primary button-wide" disabled={busy === 'driver-apply'} type="submit">{busy === 'driver-apply' ? 'Submitting…' : 'Submit driver application'} <ArrowRight size={17}/></button></form>}</div></section>}

          {section === 'admin' && role === 'admin' && <section className="panel"><div className="panel-heading"><div><span className="eyebrow">ADMINISTRATION</span><h2>Driver applications</h2><p>Approve or reject applicants after verifying their details.</p></div><span className="mini-chip">{applications.filter((a) => a.approval_status === 'pending').length} pending</span></div>{applications.map((app) => <div className="admin-app-row" key={app.id}><div className="applicant-avatar">{(app.profile?.full_name || 'D').slice(0,1)}</div><div className="application-details"><strong>{app.profile?.full_name || 'Driver applicant'}</strong><span>{app.vehicle_make} {app.vehicle_model} · {app.vehicle_color} · {app.plate_number}</span><small>License: {app.license_number} · Submitted {formatDate(app.created_at)}</small></div><span className={`status status-${app.approval_status === 'approved' ? 'completed' : app.approval_status === 'rejected' ? 'cancelled' : 'requested'}`}>{titleCase(app.approval_status)}</span>{app.approval_status === 'pending' && <div className="approval-actions"><button className="button button-primary button-small" disabled={busy === app.id} onClick={() => reviewApplication(app.id, true)}><Check size={15}/> Approve</button><button className="button button-danger button-small" disabled={busy === app.id} onClick={() => reviewApplication(app.id, false)}><X size={15}/> Reject</button></div>}</div>)}{applications.length === 0 && <EmptyState icon={Users} title="No driver applications yet" copy="New applications will appear here for review."/>}</section>}
        </>}
      </div>
      <footer className="main-footer"><span>© {new Date().getFullYear()} RideFlow</span><span><span className="footer-dot"/> Securely powered by Supabase</span><span>Move with confidence.</span></footer>
    </main>
    {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}/>}
    {eventRide && <div className="modal-backdrop" onClick={() => setEventRide(null)}><section className="event-modal" onClick={(e) => e.stopPropagation()}><div className="panel-heading"><div><span className="eyebrow">TRIP AUDIT TRAIL</span><h2>Journey activity</h2><p>{eventRide.pickup_address} → {eventRide.dropoff_address}</p></div><button className="icon-button" onClick={() => setEventRide(null)}><X size={18}/></button></div><div className="event-list">{events.map((event) => <div className="event-item" key={event.id}><span className="event-dot"/><div><strong>{rideStatusLabel(event.to_status)}</strong><small>{formatDate(event.created_at)}</small>{event.note && <p>{event.note}</p>}</div></div>)}{events.length === 0 && <p className="muted-copy">No activity events are available for this trip.</p>}</div></section></div>}
  </div>;
}

function EmptyState({ icon: Icon, title, copy, action, onAction }) {
  return <div className="empty-state"><span><Icon size={23}/></span><strong>{title}</strong><p>{copy}</p>{action && <button className="button button-primary button-small" onClick={onAction}>{action}</button>}</div>;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');

  const loadProfile = useCallback(async (userId) => {
    const { data, error } = await supabase.from('profiles').select('id, full_name, phone, role, created_at, updated_at').eq('id', userId).single();
    if (error) throw error;
    setProfile(data); setProfileError('');
    return data;
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let alive = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;
      if (error) setProfileError(error.message);
      setSession(data.session);
      if (data.session?.user) {
        try { await loadProfile(data.session.user.id); }
        catch (profileErr) { if (alive) setProfileError(profileErr.message); }
      }
      if (alive) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (!newSession) setProfile(null);
      else window.setTimeout(() => loadProfile(newSession.user.id).catch((err) => setProfileError(err.message)), 0);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [loadProfile]);

  async function signOut() { await supabase.auth.signOut({ scope: 'local' }); setSession(null); setProfile(null); }
  const refreshProfile = useCallback(async () => { if (session?.user) await loadProfile(session.user.id); }, [session?.user?.id, loadProfile]);

  if (!isSupabaseConfigured) return <SetupScreen/>;
  if (loading) return <div className="loading-screen"><div className="brand"><span className="brand-mark"><CarFront size={20}/></span><span>rideflow<span className="brand-dot">.</span></span></div><span className="spinner"/><p>Preparing your workspace…</p></div>;
  if (!session) return <AuthScreen/>;
  if (!profile) return <div className="loading-screen"><div className="brand"><span className="brand-mark"><CarFront size={20}/></span><span>rideflow<span className="brand-dot">.</span></span></div><h2>Your profile is not available</h2><p>{profileError || 'The account profile could not be loaded.'}</p><button className="button button-secondary" onClick={signOut}>Sign out and try again</button></div>;
  return <AppShell session={session} profile={profile} onSignOut={signOut} onRefreshProfile={refreshProfile}/>;
}
