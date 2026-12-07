/**
 * AgriCycle React Client (connected to Node.js/Express backend API).
 * Note: `AgriCycle-Multipage/` remains the primary submitted multipage frontend served by `server/src/server.js`.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { api } from './services/api.js';
import { useAuth } from './context/AuthContext.jsx';
import AuthModal from './components/AuthModal.jsx';

export default function App() {
  const { user, isAuthenticated, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('home');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [listings, setListings] = useState([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [listingsError, setListingsError] = useState('');

  const [requests, setRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState('');

  const [impactSummary, setImpactSummary] = useState(null);

  const fetchListings = useCallback(async () => {
    try {
      setListingsLoading(true);
      setListingsError('');
      const res = await api.listings.getAll({ limit: 50 });
      setListings(Array.isArray(res.data) ? res.data : res.listings || []);
    } catch (err) {
      setListingsError(err.message || 'Failed to load listings');
    } finally {
      setListingsLoading(false);
    }
  }, []);

  const fetchRequests = useCallback(async () => {
    if (!isAuthenticated) {
      setRequests([]);
      return;
    }
    try {
      setRequestsLoading(true);
      setRequestsError('');
      const res = await api.exchanges.getMy();
      setRequests(Array.isArray(res.data) ? res.data : res.exchanges || []);
    } catch (err) {
      setRequestsError(err.message || 'Failed to load exchange requests');
    } finally {
      setRequestsLoading(false);
    }
  }, [isAuthenticated]);

  const fetchImpact = useCallback(async () => {
    try {
      const res = await api.exchanges.getImpactSummary();
      setImpactSummary(res.data || res.impact || res);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    fetchListings();
    fetchImpact();
  }, [fetchListings, fetchImpact]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  return (
    <div className="app-layout" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{
        height: '75px',
        padding: '0 5%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: '#fff',
        borderBottom: '1px solid var(--line)',
        position: 'sticky',
        top: 0,
        zIndex: 100
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 800, fontSize: '22px', color: 'var(--forest)' }}>
          <span style={{ background: 'var(--lime)', borderRadius: '50%', width: '36px', height: '36px', display: 'grid', placeItems: 'center' }}>↻</span>
          <span>Agri<span style={{ color: 'var(--green-bright)' }}>Cycle</span></span>
        </div>

        <nav style={{ display: 'flex', gap: '18px' }}>
          {['home', 'browse', 'list', 'requests', 'dashboard', 'impact'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                background: activeTab === tab ? 'var(--lime-soft)' : 'transparent',
                border: 0,
                color: activeTab === tab ? 'var(--green)' : 'var(--muted)',
                fontWeight: 700,
                fontSize: '13px',
                padding: '8px 14px',
                borderRadius: '8px',
                cursor: 'pointer',
                textTransform: 'capitalize'
              }}
            >
              {tab === 'list' ? 'List Waste' : tab}
            </button>
          ))}
        </nav>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {isAuthenticated ? (
            <>
              <span style={{ fontSize: '12px', color: 'var(--forest)', fontWeight: 600 }}>
                {user?.name} ({user?.role})
              </span>
              <button onClick={logout} className="btn btn-outline" style={{ fontSize: '11px', padding: '6px 12px' }}>
                Logout
              </button>
            </>
          ) : (
            <button onClick={() => setAuthModalOpen(true)} className="btn btn-outline" style={{ fontSize: '11px', padding: '6px 12px' }}>
              Sign In
            </button>
          )}
          <button onClick={() => setActiveTab('list')} className="btn btn-green" style={{ fontSize: '11px', padding: '6px 14px' }}>
            + List Waste
          </button>
        </div>
      </header>

      <main style={{ flex: 1, padding: '30px 0' }}>
        <div className="container">
          {activeTab === 'home' && <HomeView setActiveTab={setActiveTab} />}
          {activeTab === 'browse' && (
            <BrowseView
              listings={listings}
              loading={listingsLoading}
              error={listingsError}
              onRefresh={fetchListings}
              onRequestCreated={fetchRequests}
              onRequireAuth={() => setAuthModalOpen(true)}
              isAuthenticated={isAuthenticated}
            />
          )}
          {activeTab === 'list' && (
            <ListWasteView
              isAuthenticated={isAuthenticated}
              onRequireAuth={() => setAuthModalOpen(true)}
              onCreated={() => {
                fetchListings();
                setActiveTab('browse');
              }}
            />
          )}
          {activeTab === 'requests' && (
            <RequestsView
              requests={requests}
              loading={requestsLoading}
              error={requestsError}
              isAuthenticated={isAuthenticated}
              onRequireAuth={() => setAuthModalOpen(true)}
              onStatusUpdated={() => {
                fetchRequests();
                fetchImpact();
              }}
            />
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              listings={listings}
              requests={requests}
              user={user}
              impactSummary={impactSummary}
            />
          )}
          {activeTab === 'impact' && <ImpactView impactSummary={impactSummary} />}
        </div>
      </main>

      <footer style={{ padding: '24px 5%', background: '#fff', borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted)' }}>
        <span>AgriCycle React Client — Circular Biomass Exchange</span>
        <span style={{ fontStyle: 'italic', fontWeight: 700, color: 'var(--forest)' }}>AgriCycle — Turning Agricultural Waste into Valuable Resources</span>
      </footer>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

function HomeView({ setActiveTab }) {
  return (
    <div style={{ textAlign: 'center', padding: '40px 0' }}>
      <h1 style={{ fontSize: '48px', marginBottom: '16px' }}>
        Turn agricultural waste into <em style={{ color: 'var(--green-bright)', fontStyle: 'normal' }}>real worth.</em>
      </h1>
      <p style={{ maxWidth: '600px', margin: '0 auto 30px', color: 'var(--muted)', fontSize: '16px' }}>
        A location-aware circular web platform connecting Karnataka crop residue generators with bio-industries, mushroom cultivators, and composting units.
      </p>
      <div style={{ display: 'flex', gap: '14px', justifyContent: 'center' }}>
        <button onClick={() => setActiveTab('browse')} className="btn btn-green">Explore Biomass Marketplace ↗</button>
        <button onClick={() => setActiveTab('dashboard')} className="btn btn-outline">Open Live Dashboard 📊</button>
      </div>
    </div>
  );
}

function BrowseView({ listings, loading, error, onRefresh, onRequestCreated, onRequireAuth, isAuthenticated }) {
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('all'); // 'all' | 'nearby' | 'recommended'
  const [matchedListings, setMatchedListings] = useState([]);
  const [matchLoading, setMatchLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  const activeList = mode === 'all' ? listings : matchedListings;
  const filtered = activeList.filter(l =>
    `${l.title || ''} ${l.wasteType || ''}`.toLowerCase().includes(search.toLowerCase())
  );

  const loadMatchMode = async (targetMode) => {
    if (mode === targetMode) {
      setMode('all');
      return;
    }
    try {
      setMatchLoading(true);
      setActionMsg('');
      const res =
        targetMode === 'nearby'
          ? await api.match.getNearby({ lat: 12.5218, lng: 76.8951, maxDistanceKm: 100 })
          : await api.match.getRecommendations({ lat: 12.5218, lng: 76.8951, maxDistanceKm: 150 });
      setMatchedListings(Array.isArray(res.data) ? res.data : res.listings || []);
      setMode(targetMode);
    } catch (err) {
      setActionMsg(`Matching failed: ${err.message}`);
    } finally {
      setMatchLoading(false);
    }
  };

  const handleRequest = async (item) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    try {
      setActionMsg('');
      const available = Number(item.availableQuantityKg ?? item.quantityKg) || 100;
      await api.exchanges.create({
        listingId: item._id || item.id,
        quantityKg: Math.min(200, available),
        notes: `Interested in ${item.wasteType || item.title}`,
      });
      setActionMsg(`Exchange request sent for ${item.wasteType || item.title}!`);
      onRequestCreated();
    } catch (err) {
      setActionMsg(`Request failed: ${err.message}`);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
        <h2 style={{ margin: 0 }}>Browse Waste Materials</h2>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={() => loadMatchMode('nearby')} className={`btn ${mode === 'nearby' ? 'btn-green' : 'btn-outline'}`} style={{ fontSize: '12px', padding: '8px 12px' }}>
            {matchLoading && mode !== 'recommended' ? 'Locating...' : mode === 'nearby' ? 'Show All' : '📍 Nearby (100 km)'}
          </button>
          <button onClick={() => loadMatchMode('recommended')} className={`btn ${mode === 'recommended' ? 'btn-green' : 'btn-outline'}`} style={{ fontSize: '12px', padding: '8px 12px' }}>
            {mode === 'recommended' ? 'Show All' : '✨ Smart Recommendations'}
          </button>
          <button onClick={onRefresh} className="btn btn-outline" style={{ fontSize: '12px', padding: '8px 12px' }}>
            ↻ Refresh
          </button>
        </div>
      </div>

      <input
        type="text"
        placeholder="Filter by crop residue (e.g. Paddy Straw, Coconut Husk)..."
        value={search}
        onChange={e => setSearch(e.target.value)}
        style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--line)', marginBottom: '18px' }}
      />

      {actionMsg && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--lime-soft)', color: 'var(--forest)', marginBottom: '16px', fontSize: '13px' }}>
          {actionMsg}
        </div>
      )}

      {error && (
        <div style={{ padding: '12px', borderRadius: '8px', background: '#fef2f2', color: '#b91c1c', marginBottom: '16px', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {loading || matchLoading ? (
        <p style={{ color: 'var(--muted)' }}>Loading waste listings from server...</p>
      ) : filtered.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No waste listings found.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
          {filtered.map((item, idx) => (
            <div key={item._id || item.id || idx} style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '16px', padding: '18px' }}>
              <h3 style={{ fontSize: '18px', marginBottom: '6px' }}>🌾 {item.title || item.wasteType}</h3>
              <p style={{ fontSize: '12px', color: 'var(--green)', fontWeight: 600, marginBottom: '4px' }}>
                {item.wasteType}{item.matchScore !== undefined ? ` • Match ${Math.round(item.matchScore * 100)}%` : ''}
              </p>
              <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '12px' }}>
                Quantity: <b>{item.availableQuantityKg ?? item.quantityKg} kg</b> • {item.location?.address || 'Karnataka'}
                {item.distanceKm !== undefined && item.distanceKm !== null ? ` (${Number(item.distanceKm).toFixed(1)} km)` : ''}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>₹{item.pricePerKg || 0}/kg</strong>
                <button onClick={() => handleRequest(item)} className="btn btn-green" style={{ fontSize: '11px', padding: '6px 12px' }}>
                  Request ↗
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ListWasteView({ isAuthenticated, onRequireAuth, onCreated }) {
  const [title, setTitle] = useState('');
  const [wasteType, setWasteType] = useState('Paddy Straw');
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [address, setAddress] = useState('Mandya, Karnataka');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await api.listings.create({
        title: title.trim() || `${wasteType} Lot`,
        wasteType,
        quantityKg: Number(qty),
        pricePerKg: Number(price || 0),
        location: {
          type: 'Point',
          coordinates: [76.8951, 12.5218],
          address,
        },
      });
      onCreated();
    } catch (err) {
      setError(err.message || 'Failed to publish listing');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', background: '#fff', padding: '30px', borderRadius: '16px', border: '1px solid var(--line)' }}>
      <h2 style={{ marginBottom: '18px' }}>List Crop Waste</h2>
      {!isAuthenticated && (
        <div style={{ padding: '10px 12px', background: 'var(--lime-soft)', borderRadius: '8px', marginBottom: '14px', fontSize: '13px' }}>
          Please sign in as a Generator (Farmer) to publish a listing.
        </div>
      )}
      {error && (
        <div style={{ padding: '10px 12px', background: '#fef2f2', color: '#b91c1c', borderRadius: '8px', marginBottom: '14px', fontSize: '13px' }}>
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <input placeholder="Listing Title (e.g. Fresh Dry Paddy Straw Bales)" value={title} onChange={e => setTitle(e.target.value)} required style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }} />
        <input placeholder="Residue Type (e.g. Paddy Straw, Coconut Husk)" value={wasteType} onChange={e => setWasteType(e.target.value)} required style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }} />
        <input type="number" placeholder="Quantity (kg)" value={qty} onChange={e => setQty(e.target.value)} required min={1} style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }} />
        <input type="number" placeholder="Price per kg (₹)" value={price} onChange={e => setPrice(e.target.value)} min={0} step="0.1" style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }} />
        <input placeholder="Location" value={address} onChange={e => setAddress(e.target.value)} required style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--line)' }} />
        <button type="submit" disabled={submitting} className="btn btn-green" style={{ padding: '12px' }}>
          {submitting ? 'Publishing...' : 'Publish Listing ↗'}
        </button>
      </form>
    </div>
  );
}

function RequestsView({ requests, loading, error, isAuthenticated, onRequireAuth, onStatusUpdated }) {
  const [updatingId, setUpdatingId] = useState(null);
  const [actionErr, setActionErr] = useState('');

  const handleStatus = async (id, status) => {
    try {
      setUpdatingId(id);
      setActionErr('');
      await api.exchanges.updateStatus(id, status);
      onStatusUpdated();
    } catch (err) {
      setActionErr(err.message || 'Failed to update status');
    } finally {
      setUpdatingId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <h2 style={{ marginBottom: '12px' }}>Exchange Requests Tracking</h2>
        <p style={{ color: 'var(--muted)', marginBottom: '18px' }}>Sign in to view and manage your exchange requests.</p>
        <button onClick={onRequireAuth} className="btn btn-green">Sign In</button>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ marginBottom: '18px' }}>Exchange Requests Tracking</h2>
      {(error || actionErr) && (
        <div style={{ padding: '10px 12px', background: '#fef2f2', color: '#b91c1c', borderRadius: '8px', marginBottom: '14px', fontSize: '13px' }}>
          {error || actionErr}
        </div>
      )}
      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading exchange requests...</p>
      ) : requests.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No requests placed yet. Go to Browse to send a request!</p>
      ) : (
        <div style={{ background: '#fff', borderRadius: '16px', border: '1px solid var(--line)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--lime-soft)' }}>
                <th style={{ padding: '12px 16px' }}>Material</th>
                <th style={{ padding: '12px 16px' }}>Quantity</th>
                <th style={{ padding: '12px 16px' }}>Status</th>
                <th style={{ padding: '12px 16px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => {
                const id = r._id || r.id;
                return (
                  <tr key={id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: '12px 16px' }}><b>{r.listing?.title || r.listing?.wasteType || 'Crop Residue'}</b></td>
                    <td style={{ padding: '12px 16px' }}>{r.quantityKg} kg</td>
                    <td style={{ padding: '12px 16px' }}><span className="pill">{r.status}</span></td>
                    <td style={{ padding: '12px 16px', display: 'flex', gap: '8px' }}>
                      {r.status === 'pending' && (
                        <button
                          disabled={updatingId === id}
                          onClick={() => handleStatus(id, 'accepted')}
                          className="btn btn-green"
                          style={{ fontSize: '11px', padding: '4px 10px' }}
                        >
                          Accept
                        </button>
                      )}
                      {r.status === 'accepted' && (
                        <button
                          disabled={updatingId === id}
                          onClick={() => handleStatus(id, 'completed')}
                          className="btn btn-outline"
                          style={{ fontSize: '11px', padding: '4px 10px' }}
                        >
                          Complete
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DashboardView({ listings, requests, user, impactSummary }) {
  const totalKg = listings.reduce((sum, l) => sum + (Number(l.quantityKg) || 0), 0);
  const co2Saved = impactSummary?.totalCo2MitigatedKg ?? Math.round(totalKg * 1.46);
  return (
    <div>
      <h2 style={{ marginBottom: '18px' }}>
        {user ? `${user.name}'s Analytics Dashboard (${user.role})` : 'AgriCycle Live Analytics Dashboard'}
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '30px' }}>
        <div style={{ background: '#fff', padding: '20px', borderRadius: '14px', border: '1px solid var(--line)' }}>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--forest)' }}>{totalKg.toLocaleString()} kg</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Total Biomass Registered</div>
        </div>
        <div style={{ background: '#fff', padding: '20px', borderRadius: '14px', border: '1px solid var(--line)' }}>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--forest)' }}>{listings.length}</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Active Listings</div>
        </div>
        <div style={{ background: '#fff', padding: '20px', borderRadius: '14px', border: '1px solid var(--line)' }}>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--forest)' }}>{requests.length}</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Your Exchange Transactions</div>
        </div>
        <div style={{ background: '#fff', padding: '20px', borderRadius: '14px', border: '1px solid var(--line)' }}>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--forest)' }}>{Number(co2Saved).toLocaleString()} kg</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)' }}>CO₂e Emissions Saved</div>
        </div>
      </div>
    </div>
  );
}

function ImpactView({ impactSummary }) {
  const [kg, setKg] = useState(5000);
  return (
    <div style={{ maxWidth: '700px', margin: '0 auto', background: '#fff', padding: '30px', borderRadius: '16px', border: '1px solid var(--line)' }}>
      <h2>Stubble Burning & Carbon Calculator</h2>
      {impactSummary && (
        <p style={{ fontSize: '13px', color: 'var(--forest)', fontWeight: 600, marginTop: '6px' }}>
          Platform Total Diverted: {Number(impactSummary.totalBiomassDivertedKg || 0).toLocaleString()} kg • CO₂ Saved: {Number(impactSummary.totalCo2MitigatedKg || 0).toLocaleString()} kg
        </p>
      )}
      <p style={{ color: 'var(--muted)', fontSize: '13px', margin: '10px 0 20px' }}>
        Estimate greenhouse emissions avoided by recycling agricultural residues instead of open-field burning.
      </p>
      <input type="range" min="500" max="50000" step="500" value={kg} onChange={e => setKg(Number(e.target.value))} style={{ width: '100%', marginBottom: '20px' }} />
      <div style={{ background: 'var(--forest)', color: '#fff', padding: '24px', borderRadius: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        <div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--lime)' }}>{Math.round(kg * 1.46).toLocaleString()} kg</div>
          <div style={{ fontSize: '11px', color: '#cbd8cf' }}>CO₂ Emissions Prevented</div>
        </div>
        <div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--lime)' }}>{(kg * 0.008).toFixed(1)} kg</div>
          <div style={{ fontSize: '11px', color: '#cbd8cf' }}>Toxic PM2.5 Smog Averted</div>
        </div>
      </div>
    </div>
  );
}
