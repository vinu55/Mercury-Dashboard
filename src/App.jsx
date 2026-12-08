import {
  getAuthSession,
  onAuthStateChange,
  fetchUserRole,
  signIn,
  signOut,
} from './services/authService.js';

import {
  fetchEnquiries,
  updateEnquiryStatus,
  updateEnquiry,
  deleteEnquiry as deleteEnquiryService,
  updateAnalysisReport as updateAnalysisReportService,
} from './services/enquiryService.js';
import { retrySavedIntakeAnalysis } from './services/intakeService.js';

import {
  createMarineWorkflow,
  deleteMarineWorkflow,
  fetchMarineWorkflows,
  updateMarineWorkflow,
} from './services/marineWorkflowService.js';

import {
  formatDate,
  localIntakeFileUrl,
  stageIndexFromEnquiryStatus,
  getArea,
  normalizeArea,
  areaColor,
} from './utils/enquiryHelpers.js';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadLetterheadSettings } from './services/letterheadSettingsService.js';
import {
  Anchor,
  Factory,
  Leaf,
  SunMedium,
  Check,
} from 'lucide-react';

import {
  areas,
  serviceCatalogDefaults,
  serviceTabs,
  HOME_STAGE_DB_STATUSES,
  jobTypes,
} from './constants/enquiryConfig.js';
import {
  normalizeMarineProjects,
  MARINE_PHASES,
} from './marineWorkflowUtils.js';

import LoginScreen from './components/auth/LoginScreen';
import Topbar from './components/layout/Topbar';
import Sidebar from './components/layout/Sidebar';
import PageHeading from './components/layout/PageHeading';
import HomeDashboard from './components/dashboard/HomeDashboard';
import IntakeReviewModal from './components/intake/IntakeReviewModal';
import EditEnquiryModal from './components/modals/EditEnquiryModal';
import ServicePageRenderer from './components/layout/ServicePageRenderer.jsx';
import DashboardPageRenderer from './components/layout/DashboardPageRenderer.jsx';
import { HomeCalendarWidget } from './components/CalendarPage.jsx';
import AdminPageRenderer from './components/layout/AdminPageRenderer.jsx';
import { uploadAndProcessDocument } from './services/documentService.js';

import { exportEnquiries } from './utils/exportEnquiries.js';
import {
  prepareIntakeFiles,
  prepareIntakeNote,
  prepareIntakeLink,
  removeIntakeStorageFile,
  analyzeIntake,
  saveIntakeRecords,
} from './services/intakeService.js';

const homeStageLabel = (index) => `${index + 1}. ${MARINE_PHASES[index]?.label || MARINE_PHASES[0].label}`;
const defaultCatalog = () => JSON.parse(JSON.stringify(serviceCatalogDefaults));
const serviceIcon = (icon, size = 18) => {
  const common = { size, strokeWidth: 1.8 };
  if (icon === 'marine') return <Anchor {...common} />;
  if (icon === 'land') return <Factory {...common} />;
  if (icon === 'bio') return <Leaf {...common} />;
  return <SunMedium {...common} />;
};




export default function App() {
  const [rows, setRows] = useState([]);
  const [activeDashboardSection, setActiveDashboardSection] = useState(() => window.location.pathname.startsWith('/projects/') ? 'Marine' : 'home');
  const [homeEnquiryTarget, setHomeEnquiryTarget] = useState(null);
  const [calendarEvents, setCalendarEvents] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mercury-calendar-notes') || '[]'); }
    catch { return []; }
  });
  const [activeTab, setActiveTab] = useState('Services');
  const [catalog, setCatalog] = useState(() => {
    try { return { ...defaultCatalog(), ...JSON.parse(localStorage.getItem('mercury-service-catalog') || '{}') }; }
    catch { return defaultCatalog(); }
  });
  const [newService, setNewService] = useState('');
const [marineWorkflowProjects, setMarineWorkflowProjects] = useState(() => {
  try {
    const saved = JSON.parse(
      localStorage.getItem('mercury-marine-workflow-projects') || '[]'
    );

    return Array.isArray(saved)
  ? normalizeMarineProjects(saved)
  : [];
  } catch {
    return [];
  }
});
  const [statusFilter, setStatusFilter] = useState('All stages');
  const [areaFilter, setAreaFilter] = useState('All service areas');
  const [query, setQuery] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [role, setRole] = useState('User');
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadText, setUploadText] = useState('');
  const [intakeQueue, setIntakeQueue] = useState([]);
  const [intakeNoteDraft, setIntakeNoteDraft] = useState('');
  const [intakeLinkDraft, setIntakeLinkDraft] = useState('');
  const [intakeAnalyzing, setIntakeAnalyzing] = useState(false);
  const [intakeAnalysisError, setIntakeAnalysisError] = useState('');
  const [intakeMasterId, setIntakeMasterId] = useState('');
  const [intakeRetryAvailable, setIntakeRetryAvailable] = useState(false);
  const [intakeSaving, setIntakeSaving] = useState(false);
  const [intakeReview, setIntakeReview] = useState(null);
  const [intakeReviewOpen, setIntakeReviewOpen] = useState(false);
  const intakeFileRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [toast, setToast] = useState('');
  const [confirmDialog, setConfirmDialog] = useState(null);
  const confirmResolverRef = useRef(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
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
  useEffect(() => {
    if (/^\/updates\/?$/.test(window.location.pathname)) {
      window.history.replaceState({}, '', '/');
    }
  }, []);
  useEffect(() => { loadLetterheadSettings(); }, []);
  useEffect(() => { localStorage.setItem('mercury-calendar-notes', JSON.stringify(calendarEvents)); }, [calendarEvents]);
  useEffect(() => { localStorage.setItem('mercury-marine-workflow-projects', JSON.stringify(marineWorkflowProjects)); }, [marineWorkflowProjects]);
  useEffect(() => { document.body.classList.toggle('dark', theme === 'dark'); }, [theme]);
  const saveCatalog = (next) => {
    setCatalog(next);
    localStorage.setItem('mercury-service-catalog', JSON.stringify(next));
  };
  const activeService = Object.prototype.hasOwnProperty.call(catalog, activeDashboardSection) ? activeDashboardSection : null;
  const openDivisionEnquiry = (row) => {
    const division = String(row.area || '').toLowerCase();
    const section = division.includes('marine') ? 'Marine'
      : division.includes('land') ? 'Land'
        : division.includes('bioenergy') ? 'Bioenergy'
          : division.includes('solar') ? 'Solar Energy' : null;
    if (!section) {
      notify('No division page is configured for this enquiry.');
      return;
    }
    setHomeEnquiryTarget({ id: row.id, token: Date.now() });
    setActiveDashboardSection(section);
  };

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3200);
  };

  const requestConfirmation = (message, { title = 'Confirm action', confirmLabel = 'Confirm', danger = false } = {}) => new Promise((resolve) => {
    confirmResolverRef.current = resolve;
    setConfirmDialog({ message, title, confirmLabel, danger });
  });
  const resolveConfirmation = (confirmed) => {
    setConfirmDialog(null);
    const resolve = confirmResolverRef.current;
    confirmResolverRef.current = null;
    resolve?.(confirmed);
  };

  const changeTheme = (nextTheme) => {
    setTheme(nextTheme);
    localStorage.setItem('mercury-theme', nextTheme);
  };

  useEffect(() => {
    const closeTransientUi = (event) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        setSettingsOpen(false);
        if (confirmResolverRef.current) resolveConfirmation(false);
      }
    };
    window.addEventListener('keydown', closeTransientUi);
    return () => window.removeEventListener('keydown', closeTransientUi);
  }, []);

  // Authentication
useEffect(() => {
  let mounted = true;

  const loadSession = async () => {
    const { data, error } = await getAuthSession();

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
  } = onAuthStateChange((_event, session) => {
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
      const userRole = await fetchUserRole(user.id);

      if (!mounted) return;

      setRole(userRole);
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

  try {
    const enquiries = await fetchEnquiries();
    setRows(enquiries);
  } catch (error) {
    console.error('Enquiry loading error:', error);
    notify('Could not load enquiries. Check your Supabase policies.');
  } finally {
    setLoadingRows(false);
  }
};

  useEffect(() => {
    if (user) loadEnquiries();
  }, [user]);

  const loadMarineWorkflows = async () => {
  if (!user) return;

  try {
    const projects = await fetchMarineWorkflows();

    setMarineWorkflowProjects((current) => {
      const databaseIds = new Set(projects.map((project) => project.id));

      // Preserve older local projects until we migrate them.
      const localOnlyProjects = current.filter(
        (project) => !databaseIds.has(project.id)
      );

      return normalizeMarineProjects([
        ...projects,
        ...localOnlyProjects,
      ]);
    });
  } catch (error) {
    console.error('Marine workflow loading error:', error);
    notify('Could not load Marine workflows from Supabase.');
  }
};

useEffect(() => {
  if (user) loadMarineWorkflows();
}, [user]);

  // Filtered enquiries
  const dashboardRows = useMemo(() => {
  const rowIds = new Set(rows.map((row) => row.id));

  const enquiryRows = rows.map((row) => {
    const project = marineWorkflowProjects.find(
      (item) => item.dbId === row.dbId || item.id === row.id
    );

    return {
      ...row,
      stageIndex: project?.stageIndex ?? stageIndexFromEnquiryStatus(row.status),
      advanceStatus: project?.advanceStatus ?? row.advanceStatus ?? '',
      advanceDetails: project?.advanceDetails ?? row.advanceDetails ?? {},
      commercialStatus: project?.commercialStatus ?? row.commercialStatus ?? '',
      clientPoDocumentId: project?.clientPoDocumentId ?? row.clientPoDocumentId ?? null,
    };
  });

  const workflowRows = marineWorkflowProjects
    .filter(
      (project) =>
        !project.archived &&
        !rowIds.has(project.id)
    )
    .map((project) => ({
      dbId: project.dbId || `workflow-${project.id}`,
      id: project.id,
      date: formatDate(project.createdAt),
      client: project.client,
      vessel: project.vessel,
      area: 'Marine Boiler Solutions',
      service: project.service || project.itemService || project.item,
      job: project.jobType || project.job || 'Marine project',
      urgency: project.urgency || 'Normal',
      summary: project.summary || 'Marine workflow project',
      status: project.status || 'In progress',
      workflowProject: true,
      stageIndex: project.stageIndex,
      advanceStatus: project.advanceStatus || '',
      advanceDetails: project.advanceDetails || {},
      commercialStatus: project.commercialStatus || '',
      documentId: project.documents?.length
        ? `workflow-docs-${project.id}`
        : null,
    }));

  return [...enquiryRows, ...workflowRows];
}, [rows, marineWorkflowProjects]);

  const filtered = useMemo(() => {
    return dashboardRows.filter((row) => {
      const matchesStatus = statusFilter === 'All stages' || homeStageLabel(row.stageIndex) === statusFilter;

      const matchesArea =
        areaFilter === 'All service areas' || row.area === areaFilter;

      const searchText = [
        row.id,
        row.client,
        row.summary,
        row.owner,
        row.job,
        row.service,
        row.vessel,
        row.area,
      ].join(' ').toLowerCase();

      return matchesStatus && matchesArea && searchText.includes(query.toLowerCase());
    });
  }, [dashboardRows, statusFilter, areaFilter, query]);

  const chartData = areas.filter((area) => ['Marine', 'Land', 'Bioenergy', 'Solar'].includes(area.short)).map((area) => ({
    name: area.short,
    area: area.name,
    total: rows.filter((row) => row.area === area.name).length,
    color: area.color,
  }));
  const activeMarineProjects = marineWorkflowProjects.filter((project) => !project.archived && !project.executionActive && (project.division === 'Marine' || /marine/i.test(project.area || '')));
  const marineStageColors = ['#5b64c8', '#e49a38', '#3098c7', '#9866c6', '#36a477'];
  const projectActivityData = MARINE_PHASES.map((phase, index) => ({
    label: `${index + 1}. ${phase.label}`,
    count: activeMarineProjects.filter((project) => project.stageIndex === index).length,
    color: marineStageColors[index],
  }));
  const projectActivityTotal = projectActivityData.reduce((total, item) => total + item.count, 0);
  let activityStop = 0;
  const activityGradient = projectActivityTotal
    ? `conic-gradient(${projectActivityData.map((item) => { const start = activityStop; activityStop += (item.count / projectActivityTotal) * 100; return `${item.color} ${start}% ${activityStop}%`; }).join(', ')})`
    : 'conic-gradient(#e5e7eb 0% 100%)';

  const handleChartClick = (entry) => {
    const selectedArea = entry?.area;
    if (!selectedArea) return;

    setAreaFilter((current) =>
      current === selectedArea ? 'All service areas' : selectedArea
    );
  };

  // Excel export
  const exportExcel = async () => {
  try {
    await exportEnquiries(rows);
    notify('Excel file downloaded.');
  } catch (error) {
    console.error('Excel export error:', error);
    notify(error.message || 'Could not export enquiries.');
  }
};

  // Upload and process document using the secure AI Edge Function
  

const classifyFile = async (file, targetArea = 'Other', batchMode = false) => {
  if (!file) return false;

  if (!isAdmin) {
    notify('Only administrators can upload documents.');
    return false;
  }

  const supportedFile = /\.(pdf|doc|docx|ppt|pptx|xls|xlsx|csv|png|jpe?g|webp|txt|md)$/i.test(file.name);

  if (!supportedFile) {
    if (!batchMode) notify('Choose a PDF, Word, PowerPoint, spreadsheet, image, CSV, TXT, or Markdown file.');
    return false;
  }

  if (file.size > 20 * 1024 * 1024) {
    if (!batchMode) notify(`${file.name} is larger than the 20 MB limit.`);
    return false;
  }

  if (!batchMode) setUploading(true);

  try {
    const result = await uploadAndProcessDocument({
      file,
      targetArea,
      userId: user.id,
      onEnquiryCreated: loadEnquiries,
    });

    if (result.error) {
      await loadEnquiries();

      if (!batchMode) {
        notify(
          result.enquiryCreated
            ? 'Enquiry saved, but AI processing failed. Admin review required.'
            : result.error.message || 'Document upload failed.'
        );
      }

      return result.enquiryCreated;
    }

    if (!batchMode) {
      notify(
        result.aiProcessed
          ? 'AI analysis completed. Enquiry updated successfully.'
          : 'File uploaded. Enquiry added for admin review.'
      );
    }

    return result.enquiryCreated;
  } catch (error) {
    console.error('Document upload error:', error);
    if (!batchMode) notify(error.message || 'Document upload failed.');
    return false;
  } finally {
    if (!batchMode) setUploading(false);
  }
};


const classifyFiles = async (inputFiles, targetArea = 'Other') => {
  if (!isAdmin) { notify('Only administrators can upload documents.'); return; }
  const files = Array.from(inputFiles || []);
  if (!files.length) { notify('Select files or enter enquiry text first.'); return; }
  setUploading(true);
  let uploaded = 0;
  const notAdded = [];
  try {
    for (const file of files) {
      if (await classifyFile(file, targetArea, true)) uploaded += 1;
      else notAdded.push(file.name);
    }
    await loadEnquiries();
    notify(`${uploaded} of ${files.length} files added.${notAdded.length ? ` Not added: ${notAdded.join(', ')}.` : ''} PDFs are sent for AI extraction; other formats are saved for admin review.`);
  } finally { setUploading(false); }
};

const handleHomeUploads = (inputFiles, targetArea = 'Other') => {
  const files = Array.from(inputFiles || []);
  const note = uploadText.trim();
  if (note) files.push(new File([note], `Pasted_Enquiry_${new Date().toISOString().slice(0, 10)}.txt`, { type: 'text/plain' }));
  setUploadText('');
  return classifyFiles(files, targetArea);
};


const addIntakeFiles = (inputFiles) => {
  if (!isAdmin) {
    notify('Only administrators can create enquiries.');
    return;
  }

  const { additions, errors } = prepareIntakeFiles(inputFiles);

  errors.forEach((message) => notify(message));

  if (additions.length) {
    setIntakeReview(null);
    setIntakeReviewOpen(false);
    setIntakeAnalysisError('');
    setIntakeMasterId('');
    setIntakeRetryAvailable(false);
    setIntakeQueue((current) => [...current, ...additions]);
  }
};



const addIntakeNote = () => {
  const note = prepareIntakeNote(intakeNoteDraft);
  if (!note) return;

  setIntakeReview(null);
  setIntakeReviewOpen(false);
  setIntakeAnalysisError('');
  setIntakeMasterId('');
  setIntakeRetryAvailable(false);
  setIntakeQueue((current) => [...current, note]);
  setIntakeNoteDraft('');
};

const addIntakeLink = () => {
  try {
    const link = prepareIntakeLink(intakeLinkDraft);
    if (!link) return;
    setIntakeReview(null);
    setIntakeReviewOpen(false);
    setIntakeAnalysisError('');
    setIntakeMasterId('');
    setIntakeRetryAvailable(false);
    setIntakeQueue((current) => [...current, link]);
    setIntakeLinkDraft('');
  } catch (error) {
    notify(error.message || 'Enter a valid website link.');
  }
};



const removeIntakeItem = async (id) => {
  const item = intakeQueue.find((queued) => queued.id === id);

  try {
    if (item?.storagePath) {
      await removeIntakeStorageFile(item.storagePath);
    }

    setIntakeReview(null);
    setIntakeReviewOpen(false);
    setIntakeAnalysisError('');
    setIntakeMasterId('');
    setIntakeRetryAvailable(false);
    setIntakeQueue((current) =>
      current.filter((queued) => queued.id !== id)
    );
  } catch (error) {
    console.error('Intake file removal error:', error);
    notify(error.message || 'Could not remove the intake file.');
  }
};



const analyzeIntakeQueue = async ({ retrySaved = false } = {}) => {
  if (!isAdmin || (!retrySaved && !intakeQueue.length) || intakeAnalyzing) return;
  if (retrySaved && !intakeMasterId) return;

  setIntakeAnalyzing(true);
  setIntakeAnalysisError('');

  try {
  let vendorProfiles = [];

  try {
    const savedVendors = JSON.parse(
      localStorage.getItem('mercury-vendors') || '[]'
    );

    vendorProfiles = Array.isArray(savedVendors)
      ? savedVendors.filter((vendor) => vendor?.status === 'Active')
      : [];
  } catch {
    vendorProfiles = [];
  }

  const review = retrySaved
    ? await retrySavedIntakeAnalysis({ intakeMasterId, areas })
    : await analyzeIntake({ intakeQueue, intakeMasterId, areas, vendorProfiles });

    setIntakeMasterId(review.masterId);
    setIntakeRetryAvailable(false);
    setIntakeReview(review);
    setIntakeReviewOpen(true);
  } catch (error) {
    console.error('Local AI intake error:', error);
    if (error.masterId) setIntakeMasterId(error.masterId);
    setIntakeRetryAvailable(Boolean(error.canRetrySaved));
    setIntakeAnalysisError(
      error.message || 'Could not analyze the queued documents.'
    );
    notify(error.message || 'Could not analyze the queued documents.');
  } finally {
    setIntakeAnalyzing(false);
  }
};


const updateIntakeReview = (field, value) => setIntakeReview((current) => ({ ...current, [field]: value }));


const saveIntakeEnquiry = async (event) => {
  event.preventDefault();

  if (!isAdmin || !intakeReview || intakeSaving) return;

  if (
    !intakeReview.client.trim() ||
    !intakeReview.itemService.trim()
  ) {
    notify('Client and item/service are required.');
    return;
  }

  setIntakeSaving(true);

  try {
    let savedVendors = [];

try {
  const parsedVendors = JSON.parse(
    localStorage.getItem('mercury-vendors') || '[]'
  );

  savedVendors = Array.isArray(parsedVendors) ? parsedVendors : [];
} catch {
  savedVendors = [];
}

const result = await saveIntakeRecords({
  intakeReview,
  intakeQueue,
  userId: user.id,
  savedVendors,
});

const divisionShort = areas.find((area) => area.name === intakeReview.division)?.short || intakeReview.division;
const workflowDivisionLabel = divisionShort === 'Solar' ? 'Solar Energy' : divisionShort;
const divisionEntityLabel = divisionShort === 'Marine' ? 'Client / Vessel' : divisionShort === 'Land' ? 'Client / Site' : divisionShort === 'Solar' ? 'Client / Site' : 'Client / Facility';
const hasDivisionWorkflow = ['Marine', 'Land', 'Bioenergy', 'Solar'].includes(divisionShort);

if (hasDivisionWorkflow) {
  await createMarineWorkflow({
    enquiryId: result.enquiryId,
    masterId: result.masterId,
    projectData: {
      division: workflowDivisionLabel,
      area: intakeReview.division,
      entityLabel: divisionEntityLabel,
      client: intakeReview.client.trim(),
      vessel: intakeReview.vessel?.trim() || '',
      site: divisionShort === 'Marine' ? '' : intakeReview.vessel?.trim() || '',
      itemService: intakeReview.itemService.trim(),
      service: intakeReview.itemService.trim(),
      item: intakeReview.itemService.trim(),
      jobType: intakeReview.jobType,
      category: intakeReview.jobType,
      urgency: intakeReview.urgency,
      summary: intakeReview.summary.trim(),
      createdAt: intakeReview.enquiryDate,
      analysisReport: result.analysisReport,
      intakeSources: result.intakeSources,
      analysisReportDocumentId: result.savedDocuments.find((document) => document.isReport)?.id || null,
      documents: result.savedDocuments.map((document) => ({
        id: `intake-document-${document.id}`,
        dbDocumentId: document.id,
        name: document.file_name,
        kind: document.kind,
        source: document.isReport ? 'AI' : 'Client',
        stage: 0,
        stageName: 'Intake Review',
        date: intakeReview.enquiryDate,
        uploadedAt: new Date().toISOString(),
        size: document.size,
        type: document.type,
        extension: `.${String(document.file_name).split('.').pop()}`,
        localPath: document.path,
        externalUrl: document.externalUrl,
        content: document.extractedText || '',
        textExtract: document.extractedText || '',
        isReport: document.isReport,
      })),
      documentAnalysis: {
        analyzedAt: new Date().toISOString(),
        fileCount: result.savedDocuments.length,
        extractedText: result.savedDocuments.map((document) => document.extractedText).filter(Boolean).join('\n\n').slice(0, 12000),
        highlights: [intakeReview.summary.trim(), ...result.savedDocuments.map((document) => document.file_name)].filter(Boolean).slice(0, 4),
      },
      extractedDetails: {
        requestedWork: intakeReview.summary.trim(),
        equipment: intakeReview.itemService.trim(),
        technicalSpecs: intakeReview.specs.trim(),
        clientReference: intakeReview.clientReference.trim(),
      },
    },
  });
}

    await loadEnquiries();

    setIntakeQueue([]);
    setIntakeReview(null);
    setIntakeReviewOpen(false);
    setIntakeNoteDraft('');
    setIntakeLinkDraft('');
    setIntakeMasterId('');
    setIntakeRetryAvailable(false);
    setIntakeAnalysisError('');

    notify(
      `Enquiry ${result.masterId} created. Files and AI report are stored locally at ${intakeReview.localDirectoryPath}.`
    );
  } catch (error) {
    console.error('Intake save error:', error);
    notify(error.message || 'Could not create the enquiry. Your queue is still available.');
  } finally {
    setIntakeSaving(false);
  }
};


const closeIntakeReview = () => { setIntakeReviewOpen(false); setIntakeReview(null); };


  // Update status
  const updateStatus = async (id, status) => {
  if (!isAdmin) {
    notify('You have read-only access.');
    return false;
  }

  const previousRows = rows;

  setRows((current) =>
    current.map((row) => row.dbId === id ? { ...row, status } : row)
  );

  try {
    await updateEnquiryStatus(id, status);
    notify('Enquiry status updated.');
    return true;
  } catch (error) {
    console.error('Status update error:', error);
    setRows(previousRows);
    notify('Could not update enquiry status.');
    return false;
  }
};

  const updateWorkflowStage = async (row, stageIndex) => {
  if (!isAdmin) {
    notify('You have read-only access.');
    return;
  }

  const index = Math.max(0, Math.min(4, Number(stageIndex)));
  const now = new Date().toISOString();

  const project = marineWorkflowProjects.find(
    (item) =>
      (item.dbId === row.dbId || item.id === row.id) &&
      !item.archived
  );

  const internalStatuses = [
    'Awaiting admin review',
    'Proposal approved',
    'Client order confirmed',
    'Vendor fulfilment confirmed',
    'Ready for invoicing & closing',
  ];

  const nextHistory = project
    ? [
        ...(project.history || []),
        {
          date: now.slice(0, 10),
          timestamp: now,
          title: `Stage changed from Home to ${homeStageLabel(index)}`,
          description:
            'Admin updated the workflow stage from the Home enquiries table.',
        },
      ]
    : [];

  try {
    // Update the original enquiry status.
    if (row.dbId && !String(row.dbId).startsWith('workflow-')) {
      const saved = await updateStatus(
        row.dbId,
        HOME_STAGE_DB_STATUSES[index]
      );

      if (!saved) return;
    }

    // Save Marine workflow changes in Supabase.
    if (project?.dbId) {
      const {
        dbId,
        id,
        stageIndex: previousStage,
        status: previousStatus,
        history,
        createdAt,
        ...projectData
      } = project;

      await updateMarineWorkflow(project.dbId, {
        stage_index: index,
        status: internalStatuses[index],
        project_data: projectData,
        history: nextHistory,
      });
    }

    // Update local state after successful database updates.
    if (project) {
      setMarineWorkflowProjects((current) =>
        current.map((item) =>
          item.id !== project.id || item.archived
            ? item
            : {
                ...item,
                stageIndex: index,
                status: internalStatuses[index],
                history: nextHistory,
              }
        )
      );
    }

    notify('Marine workflow stage updated successfully.');
  } catch (error) {
    console.error('Marine workflow stage update error:', error);
    notify('Could not update the Marine workflow stage.');
  }
};

  // Open edit window


const handleMarineProjectsChange = async (nextProjects) => {
  const previousProjects = marineWorkflowProjects;
  const persistExistingOrCreate = async (project, dbId, projectData) => {
    const updates = {
      stage_index: project.stageIndex ?? 0,
      status: project.status || 'Active',
      project_data: projectData,
      history: project.history || [],
    };
    try {
      await updateMarineWorkflow(dbId, updates, project.workflowRowId);
      return { ...project, dbId };
    } catch (error) {
      if (error?.code !== 'PGRST116') throw error;
      const record = await createMarineWorkflow({
        enquiryId: dbId,
        masterId: project.id,
        stageIndex: updates.stage_index,
        status: updates.status,
        history: updates.history,
        projectData,
      });
      return { ...project, dbId: record.enquiry_id || dbId, workflowRowId: record.id };
    }
  };

  try {
    const saved = await Promise.all(nextProjects.map(async (project) => {
      const previousProject = previousProjects.find((item) => item.id === project.id);
      if (previousProject && JSON.stringify(previousProject) === JSON.stringify(project)) return project;
      // Intake upload already inserts its marine_workflows row. A row-derived
      // project may not yet be in React state, so update that row by enquiry_id
      // instead of trying to insert a duplicate on the first stage change.
      if (!previousProject && project.dbId && !String(project.dbId).startsWith('workflow-')) {
        const { dbId, workflowRowId, id, stageIndex, status, history, createdAt, workflowManaged, ...projectData } = project;
        return persistExistingOrCreate({ ...project, stageIndex, status, history }, dbId, { ...projectData, createdAt });
      }
      if (project.workflowRowId) {
        const { dbId, workflowRowId, id, stageIndex, status, history, createdAt, workflowManaged, ...projectData } = project;
        return persistExistingOrCreate({ ...project, stageIndex, status, history }, dbId, { ...projectData, createdAt });
      }
      if (!previousProject || !project.dbId) {
        const { dbId, workflowRowId, id, stageIndex, status, history, createdAt, workflowManaged, ...projectData } = project;
        const record = await createMarineWorkflow({ enquiryId: dbId || null, masterId: id, projectData: { ...projectData, createdAt } });
        return { ...project, dbId: record.enquiry_id || null, workflowRowId: record.id };
      }
      if (project.dbId) {
        const {
          dbId,
          workflowRowId,
          id,
          stageIndex,
          status,
          history,
          createdAt,
          workflowManaged,
          ...projectData
        } = project;

        return persistExistingOrCreate({ ...project, stageIndex, status, history }, dbId, { ...projectData, createdAt });
      }
      return project;
    }));

    setMarineWorkflowProjects(saved);
  } catch (error) {
    console.error('Marine workflow save error:', error);
    notify(error?.message ? `Could not save workflow changes: ${error.message}` : 'Could not save workflow changes to Supabase.');
  }
};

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
    await updateEnquiry(editingRow.dbId, {
  company: editForm.client.trim(),
  area: editForm.area,
  job_type: editForm.job.trim(),
  urgency: editForm.urgency,
  priority: editForm.urgency,
  ai_summary: editForm.summary.trim(),
  status: editForm.status,
});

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

const saveAnalysisReport = async (report) => {
  if (!isAdmin || !editingRow?.analysisReportDocumentId) throw new Error('Only admins can edit saved analysis reports.');
  try {
    await updateAnalysisReportService(editingRow.analysisReportDocumentId, report);
    setEditingRow((current) => current ? { ...current, analysisReport: report } : current);
    await loadEnquiries();
    notify('AI Analysis Report saved.');
  } catch (error) {
    notify(error.message || 'Could not save the AI Analysis Report.');
    throw error;
  }
};



const deleteEnquiry = async (row) => {
  if (!isAdmin) {
    notify('Only administrators can delete enquiries.');
    return;
  }

  const confirmed = await requestConfirmation(
    `Delete enquiry ${row.id} and its uploaded document permanently?`,
    { title: 'Delete enquiry permanently?', confirmLabel: 'Delete', danger: true }
  );

  if (!confirmed) return;

  setDeletingId(row.dbId);

  try {
    await deleteEnquiryService(row.dbId, row.documentId);

    await loadEnquiries();
    notify('Enquiry and associated document deleted.');
  } catch (error) {
    console.error('Delete enquiry error:', error);
    notify(error.message || 'Could not delete enquiry.');
  } finally {
    setDeletingId(null);
  }
};

const deleteMarineProject = async (project, options = {}) => {
  const divisionName = project.division || (/land/i.test(project.area || '') ? 'Land' : 'Marine');
  if (!isAdmin) {
    notify('Only administrators can delete division enquiries.');
    return false;
  }
  if (!options.confirmed && !await requestConfirmation(`Permanently delete ${divisionName} enquiry ${project.id}? This removes its workflow record and attached project files.`, { title: `Delete ${divisionName} enquiry permanently?`, confirmLabel: 'Delete', danger: true })) return false;
  try {
    const sourceRow = rows.find((row) => row.dbId === project.dbId || row.id === project.id);
    const dbId = project.dbId || sourceRow?.dbId;
    if (dbId && !String(dbId).startsWith('workflow-')) {
      await deleteEnquiryService(dbId, sourceRow?.documentId || project.documentId);
    }
    if (project.workflowRowId || dbId) {
      await deleteMarineWorkflow(dbId || null, project.workflowRowId || null);
    }
    setMarineWorkflowProjects((current) => current.filter((item) => item.id !== project.id));
    await loadEnquiries();
    notify(`${divisionName} enquiry and workflow record permanently deleted.`);
    return true;
  } catch (error) {
    console.error('Delete Marine project error:', error);
    notify(error.message || 'Could not delete the Marine enquiry.');
    return false;
  }
};


  // Login and logout
  const handleLogin = async (event) => {
  event.preventDefault();
  setAuthError('');

  const { error } = await signIn(email.trim(), password);

  if (error) setAuthError(error.message);
};

  const handleLogout = async () => {
  const { error } = await signOut();

  if (error) {
    notify('Could not sign out. Please try again.');
    return;
  }

  setSettingsOpen(false);
};

  const rawGreetingName =
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'there';
  const greetingName = /^bhimreddy$/i.test(rawGreetingName.trim()) ? 'Bhimreddy' : rawGreetingName;

  if (!authReady || !user) {
  return (
    <LoginScreen
      authReady={authReady}
      user={user}
      handleLogin={handleLogin}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      authError={authError}
    />
  );
}

  return (
    <div className={`app-shell ${theme === 'dark' ? 'dark' : ''}`}>
      <Topbar role={role} mobileNavOpen={mobileNavOpen} setMobileNavOpen={setMobileNavOpen} />
      <div className="workspace-layout">
      <Sidebar
  activeDashboardSection={activeDashboardSection}
  setActiveDashboardSection={setActiveDashboardSection}
  setActiveTab={setActiveTab}
  catalog={catalog}
  serviceIcon={serviceIcon}
  greetingName={greetingName}
  role={role}
  isAdmin={isAdmin}
  theme={theme}
  changeTheme={changeTheme}
  settingsOpen={settingsOpen}
  setSettingsOpen={setSettingsOpen}
  handleLogout={handleLogout}
  mobileNavOpen={mobileNavOpen}
  setMobileNavOpen={setMobileNavOpen}
/>
      <main className="content">
        
<PageHeading
  activeDashboardSection={activeDashboardSection}
  activeService={activeService}
  greetingName={greetingName}
  exportExcel={exportExcel}
  isAdmin={isAdmin}
  intakeFileRef={intakeFileRef}
  fileRef={fileRef}
  handleHomeUploads={handleHomeUploads}
/>


        {activeService && (
  <ServicePageRenderer
    activeService={activeService}
    catalog={catalog}
    activeTab={activeTab}
    setActiveTab={setActiveTab}
    isAdmin={isAdmin}
    rows={rows}
    openEdit={openEdit}
    deleteEnquiry={deleteEnquiry}
  deleteMarineProject={deleteMarineProject}
    notify={notify}
    fileRef={fileRef}
    marineWorkflowProjects={marineWorkflowProjects}
    setMarineWorkflowProjects={handleMarineProjectsChange}
    setActiveDashboardSection={setActiveDashboardSection}
    homeEnquiryTarget={homeEnquiryTarget}
  />
)}

       <DashboardPageRenderer
  activeDashboardSection={activeDashboardSection}
  calendarEvents={calendarEvents}
  setCalendarEvents={setCalendarEvents}
  isAdmin={isAdmin}
  rows={rows}
  catalog={catalog}
  setActiveDashboardSection={setActiveDashboardSection}
  marineWorkflowProjects={marineWorkflowProjects}
  setMarineWorkflowProjects={setMarineWorkflowProjects}
  deleteMarineProject={deleteMarineProject}
  notify={notify}
  requestConfirmation={requestConfirmation}
  openEnquiryDocuments={(project) => {
    const division = project.division || 'Marine';
    setActiveDashboardSection(division);
    setHomeEnquiryTarget({ id: project.id, token: Date.now(), openDocuments: true });
  }}
/>

<AdminPageRenderer
  activeDashboardSection={activeDashboardSection}
  rows={rows}
  areas={areas}
  marineWorkflowProjects={marineWorkflowProjects}
  setMarineWorkflowProjects={setMarineWorkflowProjects}
  isAdmin={isAdmin}
  catalog={catalog}
  serviceTabs={serviceTabs}
  serviceIcon={serviceIcon}
  newService={newService}
  setNewService={setNewService}
  saveCatalog={saveCatalog}
  notify={notify}
  requestConfirmation={requestConfirmation}
/>
        
{activeDashboardSection === "home" && (
  <HomeDashboard
    intakeQueue={intakeQueue}
    intakeFileRef={intakeFileRef}
    addIntakeFiles={addIntakeFiles}
    isAdmin={isAdmin}
    intakeAnalyzing={intakeAnalyzing}
    intakeNoteDraft={intakeNoteDraft}
    setIntakeNoteDraft={setIntakeNoteDraft}
    intakeLinkDraft={intakeLinkDraft}
    setIntakeLinkDraft={setIntakeLinkDraft}
    addIntakeLink={addIntakeLink}
    addIntakeNote={addIntakeNote}
    removeIntakeItem={removeIntakeItem}
    intakeAnalysisError={intakeAnalysisError}
    intakeRetryAvailable={intakeRetryAvailable}
    analyzeIntakeQueue={analyzeIntakeQueue}
    rows={rows}
    areaFilter={areaFilter}
    setAreaFilter={setAreaFilter}
    chartData={chartData}
    handleChartClick={handleChartClick}
    projectActivityTotal={projectActivityTotal}
    activityGradient={activityGradient}
    projectActivityData={projectActivityData}
    calendarEvents={calendarEvents}
    setActiveDashboardSection={setActiveDashboardSection}
    openDivisionEnquiry={openDivisionEnquiry}
    HomeCalendarWidget={HomeCalendarWidget}
    filtered={filtered}
    query={query}
    setQuery={setQuery}
    statusFilter={statusFilter}
    setStatusFilter={setStatusFilter}
    areas={areas}
    MARINE_PHASES={MARINE_PHASES}
    homeStageLabel={homeStageLabel}
    marineWorkflowProjects={marineWorkflowProjects}
    areaColor={areaColor}
    loadingRows={loadingRows}
  />
)}

        <footer className="footer">
          <span>© 2026 Mercury Energy Solutions</span>
          <span>Enquiry Desk · Secure workspace</span>
        </footer>
      </main>
      </div>
      <IntakeReviewModal
  intakeReviewOpen={intakeReviewOpen}
  intakeReview={intakeReview}
  isAdmin={isAdmin}
  closeIntakeReview={closeIntakeReview}
  saveIntakeEnquiry={saveIntakeEnquiry}
  localIntakeFileUrl={localIntakeFileUrl}
  updateIntakeReview={updateIntakeReview}
  areas={areas}
  serviceTabs={serviceTabs}
  vendors={JSON.parse(localStorage.getItem('mercury-vendors') || '[]')}
  intakeSaving={intakeSaving}
/>
      
<EditEnquiryModal
  editingRow={editingRow}
  isAdmin={isAdmin}
  savingEdit={savingEdit}
  setEditingRow={setEditingRow}
  saveEdit={saveEdit}
  editForm={editForm}
  setEditForm={setEditForm}
  areas={areas}
  jobTypes={jobTypes}
  saveAnalysisReport={saveAnalysisReport}
/>


      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
      {confirmDialog && <div className="workspace-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) resolveConfirmation(false); }}><section className="workspace-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="workspace-confirm-title" aria-describedby="workspace-confirm-message" onKeyDown={(event) => { if (event.key !== 'Tab') return; const buttons = event.currentTarget.querySelectorAll('button:not([disabled])'); const first = buttons[0]; const last = buttons[buttons.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }}><h2 id="workspace-confirm-title">{confirmDialog.title}</h2><p id="workspace-confirm-message">{confirmDialog.message}</p><footer><button autoFocus type="button" onClick={() => resolveConfirmation(false)}>Cancel</button><button type="button" className={confirmDialog.danger ? 'danger' : 'primary'} onClick={() => resolveConfirmation(true)}>{confirmDialog.confirmLabel}</button></footer></section></div>}
    </div>
  );
}
