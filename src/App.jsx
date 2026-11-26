
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Clock3,
  Download,
  FileText,
  Filter,
  LogOut,
  Moon,
  Pencil,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { supabase } from './supabase.js';

const areas = [
  { name: 'Marine Boiler Solutions', short: 'Marine', color: '#315ba7' },
  { name: 'Land Boiler Solutions', short: 'Land', color: '#d16b43' },
  { name: 'Bioenergy Solutions', short: 'Bioenergy', color: '#278c6d' },
  { name: 'Solar Energy Solutions', short: 'Solar', color: '#d5a12d' },
  { name: 'Spare Parts', short: 'Spare parts', color: '#54828b' },
  { name: 'Other', short: 'Other', color: '#8c83a8' },
];
const jobTypes = [
  'Installation',
  'Inspection',
  'Maintenance',
  'Repair',
  'Overhauling',
  'Spare Parts Requirement',
  'Technical Support',
  'Quotation Request',
  'Consultation',
  'Other',
];
const getArea = (text = '') => {
  const value = text.toLowerCase();

  if (/marine|ship|vessel|naval/.test(value)) return areas[0].name;
  if (/land boiler|industrial boiler|burner|boilers/.test(value)) return areas[1].name;
  if (/bioenergy|biomass|biofuel/.test(value)) return areas[2].name;
  if (/solar|photovoltaic|inverter|pv system/.test(value)) return areas[3].name;
  if (/spare|valve|pump|parts|component/.test(value)) return areas[4].name;

  return areas[5].name;
};

const normalizeArea = (value = '', fallbackText = '') => {
  const text = String(value).toLowerCase();

  if (text.includes('marine')) return areas[0].name;
  if (text.includes('land') || text.includes('boiler') || text === 'industry' || text === 'engineering') return areas[1].name;
  if (text.includes('bio')) return areas[2].name;
  if (text.includes('solar')) return areas[3].name;
  if (text.includes('spare') || text.includes('procurement')) return areas[4].name;
  if (text && text !== 'other') return areas[5].name;

  return getArea(fallbackText);
};

const areaColor = (name) =>
  areas.find((area) => area.name === name)?.color || areas[5].color;

const formatDate = (value) => {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const mapEnquiry = (item) => {
  const searchableText = [
    item.subject,
    item.message,
    item.company,
    item.contact_name,
    item.job_type,
  ].filter(Boolean).join(' ');

  const area = normalizeArea(item.area, searchableText);

  return {
    dbId: item.id,
    documentId: item.document_id,
    id: `ME-${String(item.id).slice(0, 5).toUpperCase()}`,
    date: formatDate(item.enquiry_date || item.created_at),
    client: item.company || item.contact_name || item.email || 'Unknown client',
    area,
    job: item.job_type || item.subject || 'General enquiry',
    urgency: item.urgency || item.priority || 'Normal',
    summary: item.ai_summary || item.message || item.subject || 'No description provided.',
    status: item.status || 'New',
    owner: item.owner || 'Unassigned',
  };
};

export default function App() {
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [areaFilter, setAreaFilter] = useState('All service areas');
  const [query, setQuery] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [role, setRole] = useState('User');
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [toast, setToast] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('mercury-theme') || 'light';
  });

  const [editingRow, setEditingRow] = useState(null);
const [editForm, setEditForm] = useState({
  client: '',
  area: '',
  job: '',
  urgency: 'Normal',
  summary: '',
  status: 'New',
});
const [savingEdit, setSavingEdit] = useState(false);

  const fileRef = useRef(null);
  const isAdmin = role === 'Admin';

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3200);
  };

  const changeTheme = (nextTheme) => {
    setTheme(nextTheme);
    localStorage.setItem('mercury-theme', nextTheme);
  };

  // Authentication
  useEffect(() => {
    let mounted = true;

    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error) {
        console.error('Session error:', error);
        setAuthReady(true);
        return;
      }

      setUser(data.session?.user || null);

      if (!data.session?.user) {
        setRole('User');
        setAuthReady(true);
      }
    };

    loadSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      setUser(session?.user || null);

      if (!session?.user) {
        setRole('User');
        setRows([]);
        setAuthReady(true);
      } else {
        setAuthReady(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load verified role
  useEffect(() => {
    let mounted = true;

    const loadProfile = async () => {
      if (!user) return;

      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, role')
          .eq('id', user.id)
          .single();

        if (error) throw error;
        if (!mounted) return;

        setRole(data.role === 'admin' ? 'Admin' : 'User');
      } catch (error) {
        console.error('Profile loading error:', error);

        if (mounted) {
          setRole('User');
          notify('Could not verify your role. Read-only access enabled.');
        }
      } finally {
        if (mounted) setAuthReady(true);
      }
    };

    if (user) loadProfile();

    return () => {
      mounted = false;
    };
  }, [user]);

  // Load enquiries
  const loadEnquiries = async () => {
    if (!user) return;

    setLoadingRows(true);

    const { data, error } = await supabase
      .from('enquiries')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Enquiry loading error:', error);
      notify('Could not load enquiries. Check your Supabase policies.');
      setLoadingRows(false);
      return;
    }

    setRows((data || []).map(mapEnquiry));
    setLoadingRows(false);
  };

  useEffect(() => {
    if (user) loadEnquiries();
  }, [user]);

  // Filtered enquiries
  const filtered = useMemo(() => {
    return rows.filter((row) => {
      const matchesStatus =
        statusFilter === 'All statuses' || row.status === statusFilter;

      const matchesArea =
        areaFilter === 'All service areas' || row.area === areaFilter;

      const searchText = [
        row.id,
        row.client,
        row.summary,
        row.owner,
        row.job,
        row.area,
      ].join(' ').toLowerCase();

      return matchesStatus && matchesArea && searchText.includes(query.toLowerCase());
    });
  }, [rows, statusFilter, areaFilter, query]);

  const chartData = areas.map((area) => ({
    name: area.short,
    area: area.name,
    total: rows.filter((row) => row.area === area.name).length,
    color: area.color,
  }));

  const handleChartClick = (entry) => {
    const selectedArea = entry?.area;
    if (!selectedArea) return;

    setAreaFilter((current) =>
      current === selectedArea ? 'All service areas' : selectedArea
    );
  };

  // Excel export
  const exportExcel = async () => {
    if (!rows.length) {
      notify('There are no enquiries to export.');
      return;
    }

    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Enquiries');

      sheet.columns = [
        { header: 'Sr. No.', key: 'serialNo', width: 10 },
        { header: 'Enquiry ID', key: 'id', width: 16 },
        { header: 'Date', key: 'date', width: 16 },
        { header: 'Client / Vessel', key: 'client', width: 28 },
        { header: 'Service area', key: 'area', width: 28 },
        { header: 'Job type', key: 'job', width: 22 },
        { header: 'Urgency', key: 'urgency', width: 14 },
        { header: 'Summary', key: 'summary', width: 55 },
        { header: 'Status', key: 'status', width: 16 },
      ];

      sheet.addRows(
  rows.map((row, index) => ({
    serialNo: index + 1,
    id: row.id,
    date: row.date,
    client: row.client,
    area: row.area,
    job: row.job,
    urgency: row.urgency,
    summary: row.summary,
    status: row.status,
  }))
);

      sheet.getRow(1).font = {
        bold: true,
        color: { argb: 'FFFFFFFF' },
      };

      sheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF193663' },
      };

      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = 'A1:I1';
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));

      const link = document.createElement('a');
      link.href = url;
      link.download = 'mercury-enquiries.xlsx';
      link.click();
      URL.revokeObjectURL(url);

      notify('Excel file downloaded.');
    } catch (error) {
      console.error('Excel export error:', error);
      notify('Could not export enquiries.');
    }
  };

  // Upload and process document using Gemini Edge Function
  
const classifyFile = async (file) => {
  if (!file) return;

  if (!isAdmin) {
    notify('Only administrators can upload documents.');
    return;
  }

  // The current Gemini Edge Function supports PDF files only.
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    notify('Please upload a PDF. Word document support is not connected yet.');
    return;
  }

  if (file.size > 20 * 1024 * 1024) {
    notify('File size must be 20 MB or less.');
    return;
  }

  setUploading(true);

  let documentId = null;
  let enquiryId = null;

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectPath = `${user.id}/${Date.now()}-${safeName}`;

    // 1. Upload file to Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from('mercury-documents')
      .upload(objectPath, file, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) throw uploadError;

    // 2. Create document record
    const { data: document, error: documentError } = await supabase
      .from('documents')
      .insert({
        file_name: file.name,
        file_path: objectPath,
        category: 'Other',
        summary: 'AI analysis in progress.',
        extracted_text: null,
        tags: [],
        processing_status: 'pending',
        uploaded_by: user.id,
      })
      .select('id')
      .single();

    if (documentError) throw documentError;

    documentId = document.id;

    // 3. Immediately create a separate enquiry row
    const { data: enquiry, error: enquiryError } = await supabase
      .from('enquiries')
      .insert({
        document_id: document.id,
        subject: file.name,
        message: 'Document uploaded. AI analysis is pending.',
        ai_summary: 'AI analysis in progress.',
        area: 'Other',
        job_type: 'Document review',
        status: 'New',
        priority: 'Normal',
        urgency: 'Normal',
        created_by: user.id,
      })
      .select('id')
      .single();

    if (enquiryError) throw enquiryError;

    enquiryId = enquiry.id;

    // 4. Show the new row before calling Gemini
    await loadEnquiries();
    notify('File uploaded. Enquiry added. AI analysis started.');

    // 5. Process the same document using Gemini
    const { data: processed, error: processError } =
      await supabase.functions.invoke('process-enquiry', {
        body: { document_id: document.id },
      });

    if (processError) throw processError;

    if (!processed?.success) {
      throw new Error(processed?.error || 'AI processing failed.');
    }

    await loadEnquiries();
    notify('AI analysis completed. Enquiry updated successfully.');

  } catch (error) {
    console.error('Document processing error:', error);

    // Keep the enquiry row even when Gemini fails
    if (documentId) {
      await supabase
        .from('documents')
        .update({ processing_status: 'failed' })
        .eq('id', documentId);
    }

    if (enquiryId) {
      await supabase
        .from('enquiries')
        .update({
          status: 'Processing Failed',
          ai_summary: 'AI processing failed. Admin review required.',
        })
        .eq('id', enquiryId);
    }

    await loadEnquiries();

    notify(
      enquiryId
        ? 'Enquiry saved, but AI processing failed. Admin review required.'
        : error.message || 'Document upload failed.'
    );
  } finally {
    setUploading(false);
  }
};


  // Update status
  const updateStatus = async (id, status) => {
    if (!isAdmin) {
      notify('You have read-only access.');
      return;
    }

    const previousRows = rows;

    setRows((current) =>
      current.map((row) => row.dbId === id ? { ...row, status } : row)
    );

    const { error } = await supabase
      .from('enquiries')
      .update({ status })
      .eq('id', id);

    if (error) {
      console.error('Status update error:', error);
      setRows(previousRows);
      notify('Could not update enquiry status.');
      return;
    }

    notify('Enquiry status updated.');
  };

  // Open edit window
const openEdit = (row) => {
  if (!isAdmin) {
    notify('You have read-only access.');
    return;
  }

  setEditingRow(row);

  setEditForm({
    client: row.client === 'Unknown client' ? '' : row.client,
    area: row.area,
    job: row.job,
    urgency: row.urgency,
    summary: row.summary,
    status: row.status,
  });
};

// Save edited enquiry
const saveEdit = async (event) => {
  event.preventDefault();

  if (!isAdmin || !editingRow) return;

  if (!editForm.client.trim() || !editForm.job.trim()) {
    notify('Client / Vessel and Job Type are required.');
    return;
  }

  setSavingEdit(true);

  try {
    const { error } = await supabase
      .from('enquiries')
      .update({
        company: editForm.client.trim(),
        area: editForm.area,
        job_type: editForm.job.trim(),
        urgency: editForm.urgency,
        priority: editForm.urgency,
        ai_summary: editForm.summary.trim(),
        status: editForm.status,
      })
      .eq('id', editingRow.dbId);

    if (error) throw error;

    await loadEnquiries();

    setEditingRow(null);
    notify('Enquiry updated successfully.');
  } catch (error) {
    console.error('Edit enquiry error:', error);
    notify(error.message || 'Could not update enquiry.');
  } finally {
    setSavingEdit(false);
  }
};



const deleteEnquiry = async (row) => {
  if (!isAdmin) {
    notify('Only administrators can delete enquiries.');
    return;
  }

  const confirmed = window.confirm(
    `Delete enquiry ${row.id} and its uploaded document permanently?`
  );

  if (!confirmed) return;

  setDeletingId(row.dbId);

  try {
    // Find the uploaded file path
    if (row.documentId) {
      const { data: document, error: fetchError } = await supabase
        .from('documents')
        .select('file_path')
        .eq('id', row.documentId)
        .maybeSingle();

      if (fetchError) throw fetchError;

      // Delete the actual file from Storage
      if (document?.file_path) {
        const { error: storageError } = await supabase.storage
          .from('mercury-documents')
          .remove([document.file_path]);

        if (storageError) throw storageError;
      }
    }

    // Delete the enquiry row
    const { error: enquiryError } = await supabase
      .from('enquiries')
      .delete()
      .eq('id', row.dbId);

    if (enquiryError) throw enquiryError;

    // Delete the document record
    if (row.documentId) {
      const { error: documentError } = await supabase
        .from('documents')
        .delete()
        .eq('id', row.documentId);

      if (documentError) throw documentError;
    }

    await loadEnquiries();
    notify('Enquiry and associated document deleted.');

  } catch (error) {
    console.error('Delete enquiry error:', error);
    notify(error.message || 'Could not delete enquiry.');
  } finally {
    setDeletingId(null);
  }
};


  // Login and logout
  const handleLogin = async (event) => {
    event.preventDefault();
    setAuthError('');

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) setAuthError(error.message);
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      notify('Could not sign out. Please try again.');
      return;
    }

    setSettingsOpen(false);
  };

  const greetingName =
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'there';

  if (!authReady) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <img className="login-logo" src="/mercury-logo.png" alt="Mercury Energy Solutions" />
          <h1>Mercury Enquiry Desk</h1>
          <p>Checking your secure workspace…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={handleLogin}>
          <img className="login-logo" src="/mercury-logo.png" alt="Mercury Energy Solutions" />
          <h1>Welcome</h1>
          <p>Sign in to manage your service enquiries.</p>

          <label>
            Email address
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {authError && <div className="auth-error">{authError}</div>}

          <button type="submit" className="button button-primary login-submit">
            Sign in
          </button>

          <small>Access is assigned by your Mercury workspace administrator.</small>
        </form>
      </div>
    );
  }

  return (
    <div className={`app-shell ${theme === 'dark' ? 'dark' : ''}`}>
      <header className="topbar">
        <div className="topbar-brand">
          <img src="/mercury-logo.png" alt="Mercury Energy Solutions" />
          <span>Enquiry Dashboard</span>
        </div>

        <div className="topbar-right">
          <span className="connection-label">
            <i /> Connected
          </span>

          <span className="role-label">
            <ShieldCheck size={15} />
            {role}
          </span>

          <div className="settings-wrap">
            <button
              className={`settings-button ${settingsOpen ? 'selected' : ''}`}
              onClick={() => setSettingsOpen((open) => !open)}
              aria-label="Open settings"
              aria-expanded={settingsOpen}
            >
              <Settings size={17} />
              <span>Settings</span>
              <ChevronDown size={14} />
            </button>

            {settingsOpen && (
              <>
                <button
                  className="settings-dismiss"
                  aria-label="Close settings"
                  onClick={() => setSettingsOpen(false)}
                />

                <div className="settings-menu">
                  <div className="settings-heading">Workspace settings</div>

                  <div className="settings-role">
                    <span className="settings-role-icon">
                      <ShieldCheck size={17} />
                    </span>
                    <div>
                      <b>{role} account</b>
                      <small>{isAdmin ? 'Full access' : 'Read-only access'}</small>
                    </div>
                  </div>

                  <div className="settings-divider" />

                  <span className="settings-label">Appearance</span>
                  <div className="theme-options">
                    <button
                      className={theme === 'light' ? 'active' : ''}
                      onClick={() => changeTheme('light')}
                    >
                      <Sun size={15} /> Light
                    </button>
                    <button
                      className={theme === 'dark' ? 'active' : ''}
                      onClick={() => changeTheme('dark')}
                    >
                      <Moon size={15} /> Dark
                    </button>
                  </div>

                  <div className="settings-divider" />

                  <button className="logout-button" onClick={handleLogout}>
                    <LogOut size={16} />
                    Log out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="content">
        <section className="page-heading">
          <div>
            <div className="eyebrow">
              <span className="live-dot" />
              MERCURY ENERGY SOLUTIONS
            </div>
            <h1>Welcome, {greetingName}</h1>
            <p>Manage and review your incoming service enquiries.</p>
          </div>

          <div className="heading-actions">
            <button className="button button-secondary" onClick={exportExcel}>
              <Download size={16} />
              Export Excel
            </button>

            {isAdmin && (
              <button
                className="button button-primary"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <UploadCloud size={16} />
                Upload enquiry
              </button>
            )}

            <input
              ref={fileRef}
              type="file"
              accept=".pdf,application/pdf"
              hidden
              onChange={(event) => {
                classifyFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
        </section>

        <section className="stats-grid">
          <article className="stat-card">
            <div className="stat-top">
              <span>Total enquiries</span>
              <BriefcaseBusiness size={18} />
            </div>
            <div className="stat-value">{rows.length}</div>
            <div className="stat-foot">Across all service areas</div>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Needs attention</span>
              <Clock3 size={18} />
            </div>
            <div className="stat-value">
              {rows.filter((row) => row.status === 'New' || row.urgency === 'High').length}
            </div>
            <div className="stat-foot">
              {rows.filter((row) => row.urgency === 'High').length} high-priority enquiries
            </div>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>In progress</span>
              <Activity size={18} />
            </div>
            <div className="stat-value">
              {rows.filter((row) => row.status === 'In progress').length}
            </div>
            <div className="stat-foot">Currently being handled</div>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Closed enquiries</span>
              <Check size={18} />
            </div>
            <div className="stat-value">
              {rows.filter((row) => row.status === 'Closed').length}
            </div>
            <div className="stat-foot">Successfully completed</div>
          </article>
        </section>

        <section className="insights-grid">
          <article className="panel chart-panel">
            <div className="panel-heading">
              <div>
                <h2>Enquiries by service area</h2>
                <p>Click a bar to view enquiries for that service area</p>
              </div>
              {areaFilter !== 'All service areas' && (
                <button
                  className="clear-chart-filter"
                  onClick={() => setAreaFilter('All service areas')}
                >
                  Clear filter <X size={13} />
                </button>
              )}
            </div>

            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 12, right: 12, left: -18, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--chart-text)', fontSize: 11 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--chart-text)', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--chart-hover)' }}
                    contentStyle={{
                      background: 'var(--panel)',
                      border: '1px solid var(--line)',
                      borderRadius: 9,
                      color: 'var(--text)',
                    }}
                  />
                  <Bar
                    dataKey="total"
                    radius={[5, 5, 0, 0]}
                    barSize={38}
                    cursor="pointer"
                    onClick={handleChartClick}
                  >
                    {chartData.map((item) => (
                      <Cell
                        key={item.name}
                        fill={item.color}
                        opacity={
                          areaFilter === 'All service areas' || areaFilter === item.area
                            ? 1
                            : 0.3
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="chart-legend">
              {chartData.map((item) => (
                <button
                  key={item.area}
                  className={areaFilter === item.area ? 'active' : ''}
                  onClick={() => handleChartClick(item)}
                >
                  <i style={{ background: item.color }} />
                  {item.name}
                </button>
              ))}
            </div>
          </article>

          <article className="panel upload-panel">
            <div className="panel-heading">
              <div>
                <h2>Document upload</h2>
                <p>AI-powered enquiry extraction</p>
              </div>
              <span className="ai-spark"><Sparkles size={17} /></span>
            </div>

            <button
              className={`dropzone ${uploading ? 'busy' : ''}`}
              disabled={uploading || !isAdmin}
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                classifyFile(event.dataTransfer.files?.[0]);
              }}
            >
              <span className="upload-icon">
                {uploading ? <span className="spinner" /> : <UploadCloud size={22} />}
              </span>
              <b>
                {uploading
                  ? 'Processing your document…'
                  : isAdmin
                    ? 'Drop your enquiry PDF here'
                    : 'Upload restricted'}
              </b>
              <span>
                {uploading
                  ? 'Gemini is extracting and classifying the enquiry'
                  : isAdmin
                    ? 'or click to browse your files'
                    : 'Your account has read-only access'}
              </span>
              <small>PDF · Maximum file size 20 MB</small>
            </button>

            <div className="ai-note">
              <Sparkles size={14} />
              <span>Each processed document creates one enquiry record.</span>
            </div>
          </article>
        </section>

        <section className="panel table-panel">
          <div className="table-heading">
            <div>
              <div className="table-title">
                <h2>Enquiries</h2>
                <span className="count-pill">{filtered.length}</span>
              </div>
              <p>
                {areaFilter === 'All service areas'
                  ? 'All incoming service enquiries'
                  : `Filtered by ${areaFilter}`}
              </p>
            </div>

            <div className="table-controls">
              <label className="search-box">
                <Search size={15} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search enquiries"
                />
              </label>

              <select
                value={areaFilter}
                onChange={(event) => setAreaFilter(event.target.value)}
              >
                <option>All service areas</option>
                {areas.map((area) => (
                  <option key={area.name}>{area.name}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option>All statuses</option>
                {['New', 'Quoted', 'In progress', 'Closed', 'Processing Failed'].map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>

              <button
                className="reset-button"
                onClick={() => {
                  setQuery('');
                  setAreaFilter('All service areas');
                  setStatusFilter('All statuses');
                }}
              >
                <Filter size={14} />
                Reset
              </button>
            </div>
          </div>

          <div className="table-scroll">
            <table>
              <thead>
  <tr>
    <th>SR. NO.</th>
    <th>ENQUIRY</th>
    <th>CLIENT / VESSEL</th>
    <th>SERVICE AREA</th>
    <th>JOB TYPE</th>
    <th>URGENCY</th>
    <th>SUMMARY</th>
    <th>STATUS</th>
    {isAdmin && <th>ACTIONS</th>}
  </tr>
</thead>

              <tbody>
  {filtered.map((row, index) => (
    <tr key={row.dbId}>
      {/* Serial Number */}
      <td className="serial-cell">{index + 1}</td>

      {/* Enquiry ID and Date */}
      <td>
        <b className="id-text">{row.id}</b>
        <small className="date-text">{row.date}</small>
      </td>

      {/* Client / Vessel */}
      <td>
        <div className="client-cell">
          <span
            className="client-avatar"
            style={{
              color: areaColor(row.area),
              background: `${areaColor(row.area)}18`,
            }}
          >
            {row.client.slice(0, 1).toUpperCase()}
          </span>
          <b>{row.client}</b>
        </div>
      </td>

      {/* Service Area */}
      <td>
        <span className="area-badge">
          <i style={{ background: areaColor(row.area) }} />
          {row.area.replace(' Solutions', '')}
        </span>
      </td>

      {/* Job Type */}
      <td className="job-cell">{row.job}</td>

      {/* Urgency */}
      <td>
        <span className={`urgency ${row.urgency.toLowerCase()}`}>
          <i />
          {row.urgency}
        </span>
      </td>

      {/* Summary */}
      <td className="summary-cell" title={row.summary}>
        {row.summary}
      </td>

      {/* Status */}
      <td>
        {isAdmin ? (
          <select
            className={`status-select ${row.status.toLowerCase().replace(' ', '-')}`}
            value={row.status}
            onChange={(event) =>
              updateStatus(row.dbId, event.target.value)
            }
          >
            {['New', 'Quoted', 'In progress', 'Closed', 'Processing Failed'].map(
              (status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              )
            )}
          </select>
        ) : (
          <span className={`status-select ${row.status.toLowerCase().replace(' ', '-')}`}>
            {row.status}
          </span>
        )}
      </td>

      {/* Actions */}
      {isAdmin && (
        <td>
          <div className="action-buttons">
            <button
              type="button"
              className="edit-button"
              onClick={() => openEdit(row)}
            >
              <Pencil size={15} />
              Edit
            </button>

            <button
              type="button"
              className="delete-button"
              disabled={deletingId === row.dbId}
              onClick={() => deleteEnquiry(row)}
            >
              <Trash2 size={15} />
              {deletingId === row.dbId ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </td>
      )}
    </tr>
  ))}
</tbody>
            </table>

            {loadingRows && (
              <div className="empty-state">
                <span className="spinner" />
                <b>Loading enquiries…</b>
              </div>
            )}

            {!loadingRows && filtered.length === 0 && (
              <div className="empty-state">
                <FileText size={22} />
                <b>No enquiries found</b>
                <span>Try another search or change the filters.</span>
              </div>
            )}
          </div>

          <div className="table-footer">
            Showing <b>{filtered.length}</b> of <b>{rows.length}</b> enquiries
          </div>
        </section>

        <footer className="footer">
          <span>© 2026 Mercury Energy Solutions</span>
          <span>Enquiry Desk · Secure workspace</span>
        </footer>
      </main>
      {editingRow && isAdmin && (
  <div
    className="edit-modal-overlay"
    onClick={() => !savingEdit && setEditingRow(null)}
  >
    <form
      className="edit-modal"
      onSubmit={saveEdit}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="edit-modal-header">
        <div>
          <h2>Edit Enquiry</h2>
          <p>Update enquiry details and save your changes.</p>
        </div>

        <button
          type="button"
          className="edit-close"
          onClick={() => setEditingRow(null)}
          disabled={savingEdit}
        >
          <X size={19} />
        </button>
      </div>

      <div className="edit-form-grid">
        <label>
          Client / Vessel
          <input
            value={editForm.client}
            onChange={(event) =>
              setEditForm({ ...editForm, client: event.target.value })
            }
            placeholder="Enter client or vessel"
            required
          />
        </label>

        <label>
          Service Area
          <select
            value={editForm.area}
            onChange={(event) =>
              setEditForm({ ...editForm, area: event.target.value })
            }
          >
            {areas.map((area) => (
              <option key={area.name} value={area.name}>
                {area.name}
              </option>
            ))}
          </select>
        </label>

        <label>
  Job Type
  <select
    value={editForm.job}
    onChange={(event) =>
      setEditForm({ ...editForm, job: event.target.value })
    }
    required
  >
    {!jobTypes.includes(editForm.job) && editForm.job && (
      <option value={editForm.job}>{editForm.job}</option>
    )}

    {jobTypes.map((value) => (
      <option key={value} value={value}>
        {value}
      </option>
    ))}
  </select>
</label>

        <label>
          Urgency
          <select
            value={editForm.urgency}
            onChange={(event) =>
              setEditForm({ ...editForm, urgency: event.target.value })
            }
          >
            {['Low', 'Normal', 'High', 'Critical'].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="edit-full-width">
          Summary
          <textarea
            value={editForm.summary}
            onChange={(event) =>
              setEditForm({ ...editForm, summary: event.target.value })
            }
            rows={5}
            placeholder="Enter enquiry summary"
          />
        </label>

        <label className="edit-full-width">
          Status
          <select
            value={editForm.status}
            onChange={(event) =>
              setEditForm({ ...editForm, status: event.target.value })
            }
          >
            {['New', 'Quoted', 'In progress', 'Closed', 'Processing Failed'].map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              )
            )}
          </select>
        </label>
      </div>

      <div className="edit-modal-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={() => setEditingRow(null)}
          disabled={savingEdit}
        >
          Cancel
        </button>

        <button
          type="submit"
          className="button button-primary"
          disabled={savingEdit}
        >
          {savingEdit ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </form>
  </div>
)}

      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}
