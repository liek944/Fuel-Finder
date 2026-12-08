import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './OwnerDashboard.css';
import { ownerApi } from '../api/ownerApi';
import EditStationModal from './EditStationModal';

interface DashboardStats {
  owner_name: string;
  domain: string;
  total_stations: number;
  verified_reports: number;
  pending_reports: number;
  total_actions: number;
  last_activity: string | null;
}

export interface FuelPrice {
  id: number;
  fuel_type: string;
  price: number | string;
  is_community: boolean;
  updated_at: string;
}

export interface Station {
  id: number;
  name: string;
  brand: string | null;
  address: string;
  phone: string | null;
  location: {
    lat: number;
    lng: number;
  };
  operating_hours: { open: string; close: string } | null;
  services: string[];
  fuel_prices: FuelPrice[];
  images: any[];
  primaryImage: any;
}

interface PriceReport {
  id: number;
  station_id: number;
  station_name: string;
  fuel_type: string;
  price: number | string;
  reporter_name: string;
  notes: string | null;
  is_verified: boolean;
  created_at: string;
}

interface Review {
  id: number;
  target_type: string;
  target_id: number;
  station_name?: string;
  rating: number;
  comment: string | null;
  display_name: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface DoePriceUpdate {
  gasoline_price: number;
  diesel_price: number;
  kerosene_price: number;
  gasoline_adjustment: number;
  diesel_adjustment: number;
  kerosene_adjustment: number;
  date: string;
  pdf_url?: string;
}

export interface OwnerNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

const OwnerDashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [pendingReports, setPendingReports] = useState<PriceReport[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'stations' | 'reports' | 'reviews'>('overview');
  
  // DOE and Notifications
  const [doePrice, setDoePrice] = useState<DoePriceUpdate | null>(null);
  const [notifications, setNotifications] = useState<OwnerNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [showNotificationsList, setShowNotificationsList] = useState(false);
  
  // Reviews filtering and pagination
  const [reviewsFilter, setReviewsFilter] = useState<string>('all'); // all, published, rejected
  const [reviewsStationFilter, setReviewsStationFilter] = useState<number | 'all'>('all');
  const [reviewsSearch, setReviewsSearch] = useState('');
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewsTotalPages, setReviewsTotalPages] = useState(1);
  const reviewsPageSize = 20;
  const [processingReportId, setProcessingReportId] = useState<number | null>(null);
  const [editingStation, setEditingStation] = useState<Station | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingStation, setSavingStation] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const navigate = useNavigate();

  const getApiKey = () => localStorage.getItem('owner_api_key');
  const getSubdomain = () => localStorage.getItem('owner_subdomain');

  useEffect(() => {
    const apiKey = getApiKey();
    if (!apiKey) {
      navigate('/owner/login');
      return;
    }

    fetchData(apiKey);
  }, []);

  // Refetch reviews when filter/pagination changes
  useEffect(() => {
    const apiKey = getApiKey();
    if (apiKey && activeTab === 'reviews') {
      fetchData(apiKey);
    }
  }, [reviewsFilter, reviewsStationFilter, reviewsPage]);


  const fetchData = async (apiKey: string) => {
    const subdomain = getSubdomain() || '';
    try {
      setError(null);
      setLoading(true);

      const statsData = await ownerApi.getDashboard(apiKey, subdomain);
      setStats(statsData);

      try {
        const stationsData = await ownerApi.getStations(apiKey, subdomain);
        setStations(stationsData || []);
      } catch (e) {
        console.warn('Failed to fetch stations');
      }

      try {
        const reportsData = await ownerApi.getPendingReports(apiKey, subdomain);
        setPendingReports((reportsData && reportsData.reports) || []);
      } catch (e) {
        console.warn('Failed to fetch pending reports');
      }

      // Fetch DOE and Notifications
      try {
        const doeData = await ownerApi.getLatestDoePrices(apiKey);
        if (doeData.success && doeData.data) {
          setDoePrice(doeData.data);
        }
      } catch (e) {
        console.warn('Failed to fetch DOE prices');
      }

      try {
        const notifData = await ownerApi.getNotifications(apiKey, subdomain);
        if (notifData.success) {
          setNotifications(notifData.notifications || []);
        }
        const countData = await ownerApi.getUnreadNotificationsCount(apiKey, subdomain);
        if (countData.success) {
          setUnreadCount(countData.count || 0);
        }
      } catch (e) {
        console.warn('Failed to fetch notifications');
      }

      const params = new URLSearchParams();
      if (reviewsFilter !== 'all') params.set('status', reviewsFilter);
      if (reviewsStationFilter !== 'all') params.set('stationId', reviewsStationFilter.toString());
      params.set('page', reviewsPage.toString());
      params.set('pageSize', reviewsPageSize.toString());

      try {
        const reviewsData = await ownerApi.getReviews(apiKey, subdomain, {
          status: reviewsFilter !== 'all' ? reviewsFilter : undefined,
          stationId: reviewsStationFilter !== 'all' ? reviewsStationFilter : undefined,
          page: reviewsPage,
          pageSize: reviewsPageSize,
        });
        setReviews((reviewsData && reviewsData.reviews) || []);
        if (reviewsData && (reviewsData as any).pagination) {
          setReviewsTotalPages((reviewsData as any).pagination.totalPages || 1);
        }
      } catch (e) {
        console.warn('Failed to fetch reviews');
      }

    } catch (error: any) {
      console.error('Dashboard error:', error);
      setError(error.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };


  const handleRefresh = async () => {
    const apiKey = getApiKey();
    if (!apiKey) {
      navigate('/owner/login');
      return;
    }

    setRefreshing(true);
    try {
      await fetchData(apiKey);
    } catch (error) {
      console.error('Error refreshing data:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('owner_api_key');
    localStorage.removeItem('owner_subdomain');
    navigate('/owner/login');
  };

  const handleEditStation = (station: Station) => {
    setEditingStation(station);
    setShowEditModal(true);
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleUpdateStation = async (updatedData: Partial<Station>) => {
    const apiKey = getApiKey();
    const subdomain = getSubdomain() || '';

    if (!apiKey || !editingStation) {
      showToast('API key or station data not found', 'error');
      return;
    }

    setSavingStation(true);

    try {
      showToast('Saving changes...', 'info');
      
      // Strip fuel_prices from station update data - prices are handled separately
      const { fuel_prices, ...stationData } = updatedData as any;
      
      // Only call updateStation if there are non-price fields to update
      if (Object.keys(stationData).length > 0) {
        await ownerApi.updateStation(editingStation.id, stationData, apiKey, subdomain);
      }

      if (updatedData.fuel_prices) {
        for (const fuelPrice of updatedData.fuel_prices) {
          await ownerApi.updateFuelPrice(
            editingStation.id,
            fuelPrice.fuel_type,
            fuelPrice.price,
            apiKey,
            subdomain,
          );
        }
      }

      showToast('✓ Station updated successfully!', 'success');
      setShowEditModal(false);
      setEditingStation(null);
      await fetchData(apiKey);
    } catch (error: any) {
      console.error('Error updating station:', error);
      showToast(`Failed to update station: ${error.message || 'Unknown error'}`, 'error');
    } finally {
      setSavingStation(false);
    }
  };

  const handleVerifyReport = async (reportId: number, action: 'verify' | 'reject') => {
    const apiKey = getApiKey();
    const subdomain = getSubdomain();

    if (!apiKey) {
      alert('API key not found. Please login again.');
      navigate('/owner/login');
      return;
    }

    // Prevent double-clicks
    if (processingReportId !== null) {
      console.log('⏳ Already processing another report...');
      return;
    }

    setProcessingReportId(reportId);

    try {
      const result =
        action === 'verify'
          ? await ownerApi.verifyReport(reportId, apiKey, subdomain || '')
          : await ownerApi.rejectReport(reportId, apiKey, subdomain || '');

      // Show success message immediately
      alert(result.message || `Price report ${action === 'verify' ? 'approved' : 'rejected'} successfully!`);

      // Refresh data after showing success
      try {
        await fetchData(apiKey);
      } catch (refreshError) {
        console.error('Error refreshing data:', refreshError);
        // Don't show error to user since the action itself succeeded
      }
    } catch (error: any) {
      console.error(`❌ Error during ${action}:`, error);
      alert(`Failed to ${action} report: ${error.message || 'Unknown error'}`);
    } finally {
      setProcessingReportId(null);
    }
  };

  const handleMarkRead = async (id: string) => {
    const apiKey = getApiKey();
    const subdomain = getSubdomain();
    if (!apiKey) return;
    try {
      await ownerApi.markNotificationRead(id, apiKey, subdomain || '');
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (e) {
      console.error('Failed to mark read', e);
    }
  };

  if (loading) {
    return (
      <div className="owner-dashboard loading">
        <div className="spinner-large"></div>
        <p>Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="owner-dashboard error">
        <div className="error-content">
          <h2>⚠️ Dashboard Error</h2>
          <p>{error}</p>
          <div className="error-actions">
            <button onClick={() => fetchData(getApiKey()!)} className="retry-button">
              🔄 Retry
            </button>
            <button onClick={() => navigate('/owner/login')} className="logout-button">
              🔐 Return to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="owner-dashboard error">
        <div className="error-content">
          <h2>📊 No Dashboard Data</h2>
          <p>Unable to load dashboard statistics. This might be because:</p>
          <ul>
            <li>No stations are assigned to your account</li>
            <li>Database view is not created</li>
            <li>API key is invalid</li>
          </ul>
          <div className="error-actions">
            <button onClick={() => fetchData(getApiKey()!)} className="retry-button">
              🔄 Retry
            </button>
            <button onClick={() => navigate('/owner/login')} className="logout-button">
              🔐 Return to Login
            </button>
          </div>
        </div>
      </div>
    );
  }


  return (
    <div className="owner-dashboard">
      {/* Header */}
      <header className="dashboard-header">
        <div className="header-content">
          <div>
            <h1>{stats.owner_name}</h1>
          </div>
          <div className="header-actions">
            <div className="notifications-container">
              <button 
                className="notification-bell-btn" 
                onClick={() => setShowNotificationsList(!showNotificationsList)}
                title="Notifications"
              >
                🔔
                {unreadCount > 0 && (
                  <span className="notification-badge">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotificationsList && (
                <div className="notifications-dropdown">
                  <div className="notifications-dropdown-header">Notifications</div>
                  {notifications.length === 0 ? (
                    <div className="notifications-empty">No notifications</div>
                  ) : (
                    notifications.map(n => (
                      <div key={n.id} className={`notification-item ${!n.is_read ? 'unread' : ''}`}>
                        <div className="notification-title">{n.title}</div>
                        <div className="notification-message">{n.message}</div>
                        <div className="notification-meta">
                          <span>{new Date(n.created_at).toLocaleDateString()}</span>
                          {!n.is_read && (
                            <button onClick={() => handleMarkRead(n.id)} className="mark-read-btn">Mark read</button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
            <button 
              onClick={handleRefresh} 
              className="refresh-button"
              disabled={refreshing}
              title="Refresh dashboard data"
            >
              {refreshing ? '⏳ Refreshing...' : '🔄 Refresh'}
            </button>
            <button onClick={handleLogout} className="logout-button">
              🚪 Logout
            </button>
          </div>
        </div>
      </header>

      {doePrice && (
        <div className="doe-banner" style={{ background: '#e6f7ff', border: '1px solid #91d5ff', borderRadius: '8px', padding: '15px', margin: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: '0 0 5px 0', color: '#0050b3' }}>
              📢 Latest DOE Fuel Price Updates ({new Date(doePrice.date).toLocaleDateString()})
              {doePrice.pdf_url && (
                <a href={doePrice.pdf_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.85rem', marginLeft: '10px', color: '#1890ff', textDecoration: 'underline' }}>
                  View Source Document
                </a>
              )}
            </h3>
            <div style={{ margin: 0, fontSize: '0.9rem', color: '#003a8c' }}>
              <p style={{ margin: '0 0 4px 0' }}>
                <strong>Prices:</strong> Gasoline: ₱{doePrice.gasoline_price} | Diesel: ₱{doePrice.diesel_price} | Kerosene: ₱{doePrice.kerosene_price}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Adjustments:</strong> Gasoline: {doePrice.gasoline_adjustment > 0 ? '+' : ''}{doePrice.gasoline_adjustment} |{' '}
                Diesel: {doePrice.diesel_adjustment > 0 ? '+' : ''}{doePrice.diesel_adjustment} |{' '}
                Kerosene: {doePrice.kerosene_adjustment > 0 ? '+' : ''}{doePrice.kerosene_adjustment}
              </p>
            </div>
          </div>
          <div>
            <button onClick={() => setActiveTab('stations')} style={{ background: '#1890ff', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '4px', cursor: 'pointer' }}>
              Update Prices
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="dashboard-tabs">
        <button
          className={activeTab === 'overview' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('overview')}
        >
          📊 Overview
        </button>
        <button
          className={activeTab === 'stations' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('stations')}
        >
          🏪 Stations ({stations.length})
        </button>
        <button
          className={activeTab === 'reports' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('reports')}
        >
          ⏳ Pending Reports ({pendingReports.length})
        </button>
        <button
          className={activeTab === 'reviews' ? 'tab active' : 'tab'}
          onClick={() => setActiveTab('reviews')}
        >
          ⭐ Reviews ({reviews.length})
        </button>
      </div>

      {/* Content */}
      <div className="dashboard-content">
        {activeTab === 'overview' && (
          <div className="overview-tab">
            <div className="stats-grid">
              <StatCard
                title="Total Stations"
                value={stats.total_stations}
                icon="🏪"
                color="blue"
              />
              <StatCard
                title="Pending Reports"
                value={stats.pending_reports}
                icon="⏳"
                color="orange"
              />
              <StatCard
                title="Verified Reports"
                value={stats.verified_reports}
                icon="✅"
                color="green"
              />
              <StatCard
                title="Total Actions"
                value={stats.total_actions}
                icon="📈"
                color="purple"
              />
            </div>

            {stats.last_activity && (
              <div className="last-activity">
                <p>
                  <strong>Last Activity:</strong>{' '}
                  {new Date(stats.last_activity).toLocaleString()}
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'stations' && (
          <div className="stations-tab">
            <h2>Your Stations</h2>
            {stations.length === 0 ? (
              <div className="empty-state">
                <p>No stations assigned yet</p>
              </div>
            ) : (
              <div className="stations-list">
                {stations.map((station) => (
                  <div key={station.id} className="station-card">
                    <div className="station-header">
                      <h3>{station.name}</h3>
                      {station.brand && <span className="brand-badge">{station.brand}</span>}
                    </div>
                    <p className="station-address">📍 {station.address}</p>
                    {station.phone && (
                      <p className="station-phone">📞 {station.phone}</p>
                    )}
                    {station.operating_hours && (
                      <p className="station-hours">
                        🕐 {station.operating_hours.open} - {station.operating_hours.close}
                      </p>
                    )}
                    
                    {/* Fuel Prices Section */}
                    {station.fuel_prices && station.fuel_prices.length > 0 && (
                      <div className="fuel-prices-section">
                        <h4>Current Prices</h4>
                        <div className="fuel-prices-grid">
                          {station.fuel_prices.map((fuelPrice) => (
                            <div key={fuelPrice.id} className="fuel-price-item">
                              <div className="fuel-type">{fuelPrice.fuel_type}</div>
                              <div className="fuel-price">₱{Number(fuelPrice.price).toFixed(2)}</div>
                              <div className="fuel-status">
                                {fuelPrice.is_community ? '👥 Community' : '✓ Verified'}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    <div className="station-coords">
                      <small>
                        {station.location.lat.toFixed(6)}, {station.location.lng.toFixed(6)}
                      </small>
                    </div>

                    {/* Action Buttons */}
                    <div className="station-actions">
                      <button 
                        onClick={() => handleEditStation(station)}
                        className="action-button edit-button"
                      >
                        ✏️ Edit Station
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="reports-tab">
            <h2>Pending Price Reports</h2>
            {pendingReports.length === 0 ? (
              <div className="empty-state">
                <p>✅ No pending reports to review</p>
              </div>
            ) : (
              <div className="reports-list">
                {pendingReports.map((report) => (
                  <div key={report.id} className="report-card">
                    <div className="report-header">
                      <h3>{report.station_name}</h3>
                      <span className="fuel-type-badge">{report.fuel_type}</span>
                    </div>
                    <div className="report-price">
                      ₱{Number(report.price).toFixed(2)}
                    </div>
                    <div className="report-details">
                      <p>
                        <strong>Reporter:</strong> {report.reporter_name || 'Anonymous'}
                      </p>
                      {report.notes && (
                        <p>
                          <strong>Notes:</strong> {report.notes}
                        </p>
                      )}
                      <p className="report-time">
                        {new Date(report.created_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="report-actions">
                      <button
                        onClick={() => handleVerifyReport(report.id, 'verify')}
                        className="verify-button"
                        disabled={processingReportId === report.id}
                      >
                        {processingReportId === report.id ? '⏳ Processing...' : '✅ Approve'}
                      </button>
                      <button
                        onClick={() => handleVerifyReport(report.id, 'reject')}
                        className="reject-button"
                        disabled={processingReportId === report.id}
                      >
                        {processingReportId === report.id ? '⏳ Processing...' : '❌ Reject'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="reviews-tab">
            <div className="reviews-header-section">
              <h2>⭐ Station Reviews</h2>
              <div className="reviews-stats-badge">
                Total: {reviews.length}
              </div>
            </div>

            {/* Filters Section */}
            <div className="reviews-filters">
              <div className="filter-group">
                <label htmlFor="status-filter">Status:</label>
                <select 
                  id="status-filter"
                  value={reviewsFilter} 
                  onChange={(e) => {
                    setReviewsFilter(e.target.value);
                    setReviewsPage(1);
                  }}
                  className="filter-select"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="station-filter">Station:</label>
                <select 
                  id="station-filter"
                  value={reviewsStationFilter} 
                  onChange={(e) => {
                    setReviewsStationFilter(e.target.value === 'all' ? 'all' : parseInt(e.target.value));
                    setReviewsPage(1);
                  }}
                  className="filter-select"
                >
                  <option value="all">All Stations</option>
                  {stations.map(station => (
                    <option key={station.id} value={station.id}>
                      {station.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="filter-group search-group">
                <label htmlFor="search-input">Search:</label>
                <input
                  id="search-input"
                  type="text"
                  placeholder="Search comments or names..."
                  value={reviewsSearch}
                  onChange={(e) => setReviewsSearch(e.target.value)}
                  className="search-input"
                />
              </div>
            </div>

            {/* Reviews List */}
            {loading ? (
              <div className="loading-state">
                <div className="spinner"></div>
                <p>Loading reviews...</p>
              </div>
            ) : reviews.length === 0 ? (
              <div className="empty-state">
                <p>📝 No reviews found matching your criteria</p>
              </div>
            ) : (
              <>
                <div className="reviews-list">
                  {reviews
                    .filter(review => {
                      // Client-side search filtering
                      if (!reviewsSearch.trim()) return true;
                      const searchLower = reviewsSearch.toLowerCase();
                      return (
                        (review.comment && review.comment.toLowerCase().includes(searchLower)) ||
                        (review.display_name && review.display_name.toLowerCase().includes(searchLower)) ||
                        (review.station_name && review.station_name.toLowerCase().includes(searchLower))
                      );
                    })
                    .map(review => (
                      <div key={review.id} className="review-card">
                        <div className="review-header">
                          <div className="review-meta">
                            <h3>{review.station_name || `Station #${review.target_id}`}</h3>
                            <span className="review-author">
                              👤 {review.display_name || 'Anonymous'}
                            </span>
                          </div>
                          <div className="review-rating">
                            <span className="stars">
                              {[1, 2, 3, 4, 5].map(star => (
                                <span key={star} className={star <= review.rating ? 'star filled' : 'star'}>
                                  ★
                                </span>
                              ))}
                            </span>
                            <span className="rating-number">{review.rating}/5</span>
                          </div>
                        </div>
                        {review.comment && (
                          <p className="review-comment">"{review.comment}"</p>
                        )}
                        <div className="review-footer">
                          <span className="review-date">
                            📅 {new Date(review.created_at).toLocaleString()}
                          </span>
                          <div className="review-actions">
                            {review.status === 'published' && (
                              <button
                                className="action-btn reject-btn"
                                onClick={async () => {
                                  if (!confirm('Hide this review from public display?')) return;
                                  const apiKey = getApiKey();
                                  const subdomain = getSubdomain();
                                  try {
                                    const res = await ownerApi.updateReview(review.id, apiKey || '', subdomain || '', { status: 'rejected' });
                                    if (res) {
                                      showToast('✓ Review hidden successfully', 'success');
                                      handleRefresh();
                                    } else {
                                      showToast('Failed to hide review', 'error');
                                    }
                                  } catch (err) {
                                    showToast('Error hiding review', 'error');
                                  }
                                }}
                                title="Hide this review"
                              >
                                ✕ Hide
                              </button>
                            )}
                            {review.status === 'rejected' && (
                              <button
                                className="action-btn publish-btn"
                                onClick={async () => {
                                  if (!confirm('Show this review publicly?')) return;
                                  const apiKey = getApiKey();
                                  const subdomain = getSubdomain();
                                  try {
                                    const res = await ownerApi.updateReview(review.id, apiKey || '', subdomain || '', { status: 'published' });
                                    if (res) {
                                      showToast('✓ Review published successfully', 'success');
                                      handleRefresh();
                                    } else {
                                      showToast('Failed to publish review', 'error');
                                    }
                                  } catch (err) {
                                    showToast('Error publishing review', 'error');
                                  }
                                }}
                                title="Publish this review"
                              >
                                ✓ Publish
                              </button>
                            )}
                            <span className={`status-badge status-${review.status}`}>
                              {review.status === 'published' ? '👁️ Visible' : '🔒 Hidden'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>

                {/* Pagination Controls */}
                {reviewsTotalPages > 1 && (
                  <div className="pagination-controls">
                    <button
                      className="pagination-btn"
                      disabled={reviewsPage === 1}
                      onClick={() => setReviewsPage(prev => Math.max(1, prev - 1))}
                    >
                      ← Previous
                    </button>
                    <span className="pagination-info">
                      Page {reviewsPage} of {reviewsTotalPages}
                    </span>
                    <button
                      className="pagination-btn"
                      disabled={reviewsPage >= reviewsTotalPages}
                      onClick={() => setReviewsPage(prev => Math.min(reviewsTotalPages, prev + 1))}
                    >
                      Next →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className={`toast toast-${toast.type}`}>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Edit Station Modal */}
      {showEditModal && editingStation && (
        <EditStationModal
          station={editingStation}
          onClose={() => {
            setShowEditModal(false);
            setEditingStation(null);
          }}
          onSave={handleUpdateStation}
          isSaving={savingStation}
        />
      )}
    </div>
  );
};

interface StatCardProps {
  title: string;
  value: number;
  icon: string;
  color: 'blue' | 'orange' | 'green' | 'purple';
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, color }) => (
  <div className={`stat-card ${color}`}>
    <div className="stat-icon">{icon}</div>
    <div className="stat-content">
      <div className="stat-value">{value}</div>
      <div className="stat-title">{title}</div>
    </div>
  </div>
);

export default OwnerDashboard;
