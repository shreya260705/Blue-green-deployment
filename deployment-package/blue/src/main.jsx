import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Cloud,
  LayoutDashboard,
  Files,
  Clock3,
  HardDrive,
  Upload,
  Search,
  Bell,
  FileText,
  Image as ImageIcon,
  Film,
  File,
  Download,
  Trash2,
  Edit2,
  ArrowUpRight,
  Plus,
  Check,
  X,
  Menu,
  FolderOpen,
  Shield,
  Zap,
  Layers,
  ArrowRight,
  Activity,
  ChevronRight
} from 'lucide-react';
import './style.css';

const formatSize = (bytes) => {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const getCategory = (file) => {
  const ext = (file.original_name || '').split('.').pop().toLowerCase();
  const mime = file.mime_type || '';
  if (/^(png|jpe?g|gif|svg|webp|avif)$/.test(ext) || mime.startsWith('image/')) return 'Images';
  if (/^(mp4|mov|mkv|webm|avi)$/.test(ext) || mime.startsWith('video/')) return 'Videos';
  if (/^(pdf|docx?|txt|xlsx?|pptx?|csv)$/.test(ext) || mime.includes('pdf') || mime.includes('document') || mime.includes('sheet') || mime.includes('text')) return 'Documents';
  return 'Others';
};

const getCategoryIcon = (cat) => {
  switch (cat) {
    case 'Images': return ImageIcon;
    case 'Videos': return Film;
    case 'Documents': return FileText;
    default: return File;
  }
};

const categoryTheme = {
  Documents: { color: 'lavender', label: 'Documents' },
  Images: { color: 'peach', label: 'Images' },
  Videos: { color: 'blue', label: 'Videos' },
  Others: { color: 'mint', label: 'Others' }
};

export default function App() {
  const [view, setView] = useState('landing'); // 'landing' or 'dashboard'
  const [activeTab, setActiveTab] = useState('Overview');
  const [files, setFiles] = useState([]);
  const [releaseInfo, setReleaseInfo] = useState({ release: 'BLUE', version: '1.0.0', environment: 'stable' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [healthStatus, setHealthStatus] = useState(null);

  // Rename modal state
  const [renameTarget, setRenameTarget] = useState(null);
  const [newFileName, setNewFileName] = useState('');

  const fileInputRef = useRef(null);

  async function fetchData() {
    setLoading(true);
    try {
      const [filesRes, verRes, healthRes] = await Promise.all([
        fetch('/api/files'),
        fetch('/api/version'),
        fetch('/health')
      ]);
      if (filesRes.ok) {
        const fileList = await filesRes.json();
        setFiles(fileList);
      }
      if (verRes.ok) {
        setReleaseInfo(await verRes.json());
      }
      if (healthRes.ok) {
        setHealthStatus(await healthRes.json());
      }
    } catch (err) {
      console.error(err);
      setToast('Network error: Unable to fetch data from CloudVault server.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const totalBytes = useMemo(() => files.reduce((acc, f) => acc + (f.size || 0), 0), [files]);
  const storageLimit = 5 * 1024 * 1024 * 1024; // 5 GB
  const usedPercentage = Math.min(100, Math.max(0.5, (totalBytes / storageLimit) * 100));

  const filteredFiles = useMemo(() => {
    return files
      .filter((file) => {
        const matchesSearch = (file.original_name || '').toLowerCase().includes(searchQuery.toLowerCase());
        const cat = getCategory(file);
        const matchesFilter = selectedFilter === 'All' || cat === selectedFilter;

        if (activeTab === 'Recent') {
          return matchesSearch && matchesFilter;
        }
        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
  }, [files, searchQuery, selectedFilter, activeTab]);

  const categories = ['Documents', 'Images', 'Videos', 'Others'].map((catName) => ({
    name: catName,
    count: files.filter((f) => getCategory(f) === catName).length,
    theme: categoryTheme[catName]
  }));

  async function handleUpload(fileList) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    const formData = new FormData();
    for (let i = 0; i < fileList.length; i++) {
      formData.append('files', fileList[i]);
    }

    try {
      const res = await fetch('/api/files', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      await fetchData();
      setToast(`Uploaded ${data.length} ${data.length === 1 ? 'file' : 'files'} successfully.`);
    } catch (err) {
      setToast(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function openRenameModal(file) {
    setRenameTarget(file);
    setNewFileName(file.original_name);
  }

  async function submitRename(e) {
    e.preventDefault();
    if (!renameTarget || !newFileName.trim()) return;
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(renameTarget.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newFileName.trim() })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Rename failed');
      }
      await fetchData();
      setToast(`Renamed file to "${newFileName.trim()}"`);
      setRenameTarget(null);
    } catch (err) {
      setToast(`Rename error: ${err.message}`);
    }
  }

  async function handleDelete(file) {
    if (!window.confirm(`Are you sure you want to delete "${file.original_name}"?`)) return;
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(file.id)}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Delete failed');
      await fetchData();
      setToast(`Deleted "${file.original_name}"`);
    } catch (err) {
      setToast(`Delete error: ${err.message}`);
    }
  }

  // --- LANDING PAGE VIEW ---
  if (view === 'landing') {
    return (
      <div className="landing-wrap">
        {/* Navigation Bar */}
        <header className="landing-nav">
          <div className="landing-nav-inner">
            <div className="brand" onClick={() => setView('landing')}>
              <div className="brand-icon">
                <Cloud size={22} fill="white" strokeWidth={2.5} />
              </div>
              <span className="brand-text">CloudVault</span>
              <span className="brand-badge blue-badge">BLUE V1.0 · STABLE</span>
            </div>

            <div className="landing-nav-right">
              <div className="status-pill blue">
                <span className="pulse-dot blue" />
                <span>Port 8001 · Active</span>
              </div>
              <button className="primary-btn pulse-glow" onClick={() => setView('dashboard')}>
                Open CloudVault <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="hero-section">
          <div className="hero-badge">
            <Shield size={14} />
            <span>Automated Blue-Green Deployment Target · Stable V1.0.0</span>
          </div>
          <h1 className="hero-title">
            Your files. Your space.<br />
            <span className="gradient-text blue-grad">Your control.</span>
          </h1>
          <p className="hero-sub">
            High-performance cloud file management powered by an enterprise-grade SQLite WAL storage engine.
            Engineered for seamless zero-downtime blue-green deployments and real-time data persistence.
          </p>

          <div className="hero-actions">
            <button className="cta-btn primary" onClick={() => setView('dashboard')}>
              Open CloudVault Dashboard <ArrowRight size={18} />
            </button>
            <a href="/health" target="_blank" rel="noreferrer" className="cta-btn secondary">
              <Activity size={18} /> Check /health Endpoint
            </a>
          </div>

          {/* Interactive Live Preview Box */}
          <div className="preview-container">
            <div className="preview-header">
              <div className="preview-dots">
                <span /><span /><span />
              </div>
              <div className="preview-title">cloudvault-blue.internal:8001 / live-preview</div>
              <div className="preview-status">
                <span className="preview-tag blue">BLUE V1.0.0 STABLE</span>
              </div>
            </div>
            <div className="preview-body">
              <div className="preview-stats">
                <div className="preview-stat-card">
                  <span className="stat-label">Active Storage</span>
                  <strong className="stat-num">{formatSize(totalBytes)}</strong>
                  <span className="stat-meta">{usedPercentage.toFixed(1)}% of 5 GB</span>
                </div>
                <div className="preview-stat-card">
                  <span className="stat-label">Total Files</span>
                  <strong className="stat-num">{files.length}</strong>
                  <span className="stat-meta">Shared SQLite DB</span>
                </div>
                <div className="preview-stat-card">
                  <span className="stat-label">Container</span>
                  <strong className="stat-num">cloudvault-blue</strong>
                  <span className="stat-meta">Production Stable</span>
                </div>
              </div>
              <div className="preview-hint">
                <Zap size={15} />
                <span>Any file uploaded here is instantly readable by Green V2 via persistent Docker volume mounts.</span>
              </div>
            </div>
          </div>
        </section>

        {/* Features Highlights */}
        <section className="features-section">
          <div className="section-header text-center">
            <h2>Engineered for Blue-Green Resilience</h2>
            <p>Every file, rename, and deletion operates on a concurrent, locked-safe SQLite WAL database.</p>
          </div>

          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon blue">
                <Layers size={22} />
              </div>
              <h3>Independent V1 Codebase</h3>
              <p>Completely isolated Blue V1 application logic, served on dedicated port 8001 with production-grade stability.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon purple">
                <HardDrive size={22} />
              </div>
              <h3>Shared Persistent Volume</h3>
              <p>Uploaded binaries and SQLite records persist through container restarts and are instantly synchronized with Green V2.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon mint">
                <Zap size={22} />
              </div>
              <h3>Automated Health Probes</h3>
              <p>RESTful <code>/health</code> and <code>/api/version</code> endpoints ready for Nginx upstream health checking and instant rollback.</p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="landing-footer">
          <div className="footer-content">
            <div className="footer-brand">
              <Cloud size={18} />
              <span>CloudVault Blue V1.0.0</span>
            </div>
            <p className="footer-text">
              Automated Blue-Green Deployment and Rollback Platform · College DevOps Capstone
            </p>
            <div className="footer-links">
              <button onClick={() => setView('dashboard')}>Enter Dashboard</button>
              <a href="/api/version" target="_blank" rel="noreferrer">/api/version</a>
              <a href="/health" target="_blank" rel="noreferrer">/health</a>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // --- DASHBOARD VIEW ---
  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleUpload(e.dataTransfer.files);
      }}
    >
      {/* Sidebar */}
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          <div className="brand" onClick={() => setView('landing')} style={{ cursor: 'pointer' }}>
            <div className="brand-icon">
              <Cloud size={22} fill="white" strokeWidth={2.5} />
            </div>
            <span className="brand-text">CloudVault</span>
          </div>

          <button className="landing-switch-btn" onClick={() => setView('landing')}>
            <ArrowRight size={14} style={{ transform: 'rotate(180deg)' }} /> Back to Landing Page
          </button>

          <div className="nav-group-label">WORKSPACE</div>
          <button
            className={`nav-item ${activeTab === 'Overview' ? 'active' : ''}`}
            onClick={() => { setActiveTab('Overview'); setSelectedFilter('All'); setMobileMenuOpen(false); }}
          >
            <LayoutDashboard size={18} />
            <span>Overview</span>
          </button>
          <button
            className={`nav-item ${activeTab === 'My Files' ? 'active' : ''}`}
            onClick={() => { setActiveTab('My Files'); setSelectedFilter('All'); setMobileMenuOpen(false); }}
          >
            <Files size={18} />
            <span>My Files</span>
            <span className="nav-badge">{files.length}</span>
          </button>
          <button
            className={`nav-item ${activeTab === 'Recent' ? 'active' : ''}`}
            onClick={() => { setActiveTab('Recent'); setMobileMenuOpen(false); }}
          >
            <Clock3 size={18} />
            <span>Recent Files</span>
          </button>
        </div>

        <div className="sidebar-bottom">
          <div className="storage-meter">
            <div className="storage-header">
              <span className="storage-label"><HardDrive size={14} /> Storage</span>
              <span className="storage-val">{formatSize(totalBytes)} / 5 GB</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill blue" style={{ width: `${usedPercentage}%` }} />
            </div>
            <span className="storage-sub">{usedPercentage.toFixed(1)}% used</span>
          </div>

          {/* Release Indicator Card */}
          <div className="release-card blue">
            <div className="release-card-top">
              <span className="release-dot blue" />
              <span className="release-title">BLUE RELEASE</span>
            </div>
            <div className="release-version">V1.0.0</div>
            <div className="release-status-badge">STABLE RELEASE</div>
            <div className="release-port">PORT: 8001</div>
          </div>
        </div>
      </aside>

      {mobileMenuOpen && <div className="backdrop" onClick={() => setMobileMenuOpen(false)} />}

      {/* Main Content Area */}
      <main className="main-content">
        {/* Top Header */}
        <header className="top-header">
          <div className="header-left">
            <button className="mobile-toggle" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              <Menu size={20} />
            </button>
            <div className="breadcrumbs">
              <span onClick={() => setView('landing')} style={{ cursor: 'pointer' }}>CloudVault</span>
              <ChevronRight size={14} />
              <b>{activeTab}</b>
            </div>
          </div>

          <div className="header-right">
            <div className="search-bar">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search files by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button className="clear-search" onClick={() => setSearchQuery('')}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="release-pill-header blue">
              <span className="release-indicator blue" />
              <span>BLUE V1.0.0</span>
            </div>
          </div>
        </header>

        {/* Dashboard Body */}
        <div className="content-body">
          {/* Welcome & Upload Row */}
          <section className="welcome-banner">
            <div>
              <div className="banner-tag">
                <span className="tag-dot blue" /> STABLE PRODUCTION ENVIRONMENT
              </div>
              <h1>
                {activeTab === 'Overview' && 'Welcome to CloudVault'}
                {activeTab === 'My Files' && 'All Uploaded Files'}
                {activeTab === 'Recent' && 'Recently Uploaded'}
              </h1>
              <p className="banner-sub">
                Dual-version Blue/Green demonstration target. Connected to shared SQLite database.
              </p>
            </div>

            <div className="banner-actions">
              <button className="primary-btn blue" onClick={() => fileInputRef.current?.click()}>
                <Upload size={17} /> Upload Files
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                onChange={(e) => handleUpload(e.target.files)}
              />
            </div>
          </section>

          {/* Stats Cards */}
          <section className="stats-row">
            <div className="stat-card">
              <div className="stat-icon-wrap blue">
                <Files size={18} />
              </div>
              <div className="stat-info">
                <span className="stat-title">TOTAL FILES</span>
                <span className="stat-number">{files.length}</span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon-wrap lavender">
                <HardDrive size={18} />
              </div>
              <div className="stat-info">
                <span className="stat-title">STORAGE USED</span>
                <span className="stat-number">{formatSize(totalBytes)}</span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon-wrap mint">
                <Clock3 size={18} />
              </div>
              <div className="stat-info">
                <span className="stat-title">UPLOADED TODAY</span>
                <span className="stat-number">
                  {files.filter((f) => Date.now() - new Date(f.uploaded_at).getTime() < 86400000).length}
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon-wrap peach">
                <Zap size={18} />
              </div>
              <div className="stat-info">
                <span className="stat-title">CATEGORIES</span>
                <span className="stat-number">{categories.filter((c) => c.count > 0).length} / 4</span>
              </div>
            </div>
          </section>

          {/* Categories Filter Cards */}
          <section className="categories-section">
            <div className="section-title-row">
              <h2>Filter by Category</h2>
              {selectedFilter !== 'All' && (
                <button className="reset-filter-btn" onClick={() => setSelectedFilter('All')}>
                  Show All Files
                </button>
              )}
            </div>

            <div className="category-cards-grid">
              {categories.map((cat) => {
                const IconComponent = getCategoryIcon(cat.name);
                const isSelected = selectedFilter === cat.name;
                return (
                  <div
                    key={cat.name}
                    className={`category-item-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedFilter(isSelected ? 'All' : cat.name)}
                  >
                    <div className={`cat-icon-box ${cat.theme.color}`}>
                      <IconComponent size={20} />
                    </div>
                    <div className="cat-details">
                      <span className="cat-name">{cat.name}</span>
                      <span className="cat-count">{cat.count} {cat.count === 1 ? 'file' : 'files'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Files List Table */}
          <section className="files-table-container">
            <div className="table-header-row">
              <div className="table-title">
                <h2>Files in Storage</h2>
                <span className="count-pill">{filteredFiles.length} files</span>
              </div>

              <div className="table-controls">
                <select
                  className="filter-select"
                  value={selectedFilter}
                  onChange={(e) => setSelectedFilter(e.target.value)}
                >
                  <option value="All">All Categories</option>
                  <option value="Documents">Documents</option>
                  <option value="Images">Images</option>
                  <option value="Videos">Videos</option>
                  <option value="Others">Others</option>
                </select>
              </div>
            </div>

            <div className="table-wrapper">
              {filteredFiles.length > 0 ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>FILE NAME</th>
                      <th>CATEGORY</th>
                      <th>SIZE</th>
                      <th>UPLOADED</th>
                      <th className="text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFiles.map((file) => {
                      const cat = getCategory(file);
                      const IconComponent = getCategoryIcon(cat);
                      return (
                        <tr key={file.id}>
                          <td>
                            <div className="file-name-cell">
                              <div className={`file-badge-icon ${categoryTheme[cat].color}`}>
                                <IconComponent size={16} />
                              </div>
                              <div className="name-wrapper">
                                <span className="file-name-text" title={file.original_name}>
                                  {file.original_name}
                                </span>
                                <span className="file-ext">{file.mime_type}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`category-tag ${categoryTheme[cat].color}`}>
                              {cat}
                            </span>
                          </td>
                          <td className="size-cell">{formatSize(file.size)}</td>
                          <td className="date-cell">
                            {new Date(file.uploaded_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric'
                            })}
                          </td>
                          <td>
                            <div className="actions-cell">
                              {/* Download */}
                              <a
                                href={`/api/files/${encodeURIComponent(file.id)}/download`}
                                className="action-btn download"
                                title="Download File"
                              >
                                <Download size={15} />
                              </a>

                              {/* Rename */}
                              <button
                                className="action-btn rename"
                                title="Rename File"
                                onClick={() => openRenameModal(file)}
                              >
                                <Edit2 size={15} />
                              </button>

                              {/* Delete */}
                              <button
                                className="action-btn delete"
                                title="Delete File"
                                onClick={() => handleDelete(file)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state-box">
                  <FolderOpen size={40} className="empty-icon" />
                  <h3>No Files Found</h3>
                  <p>
                    {searchQuery
                      ? `No files matching "${searchQuery}".`
                      : selectedFilter !== 'All'
                      ? `No ${selectedFilter} files uploaded yet.`
                      : 'Upload files through the button above or drag and drop files anywhere.'}
                  </p>
                  <button className="primary-btn blue" onClick={() => fileInputRef.current?.click()}>
                    <Plus size={16} /> Upload First File
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Rename Modal */}
      {renameTarget && (
        <div className="modal-overlay" onClick={() => setRenameTarget(null)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Rename File</h3>
              <button className="close-btn" onClick={() => setRenameTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitRename}>
              <div className="modal-body">
                <label className="input-label">New Filename:</label>
                <input
                  type="text"
                  className="modal-input"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  autoFocus
                  required
                />
                <span className="modal-hint">
                  The updated name will be immediately saved in SQLite and visible across both Blue and Green.
                </span>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setRenameTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary blue">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drag & Drop Overlay */}
      {isDragging && (
        <div className="drag-overlay">
          <div className="drag-box">
            <Upload size={48} className="drag-icon" />
            <h3>Drop Files to Upload to CloudVault</h3>
            <p>Files will be stored in shared persistent Docker storage.</p>
          </div>
        </div>
      )}

      {/* Uploading Spinner Indicator */}
      {uploading && (
        <div className="upload-indicator">
          <div className="spinner" />
          <span>Uploading and persisting file(s)...</span>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="toast-notification">
          <Check size={16} />
          <span>{toast}</span>
          <button onClick={() => setToast('')}><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
