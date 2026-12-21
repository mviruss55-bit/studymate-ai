
import { useEffect, useRef, useState } from 'react';
import {
  BookOpen, CalendarDays, FileText, GraduationCap,
  Home, Library, LogIn, Moon, Plus, Search,
  Settings, Sparkles, Sun, WifiOff, ChevronLeft,
  Clock, RefreshCw, NotebookPen, AlarmClock, UserRound, Mail, Save, ShieldCheck, LogOut
} from 'lucide-react';

import { supabase } from './supabase';

type Page =
  | 'Home'
  | 'My Courses'
  | 'Assignments'
  | 'Lecture Library'
  | 'Study Room'
  | 'Settings'
  | 'Course Workspace';

type Course = {
  id: string;
  title: string;
  course_code: string | null;
  description: string | null;
  source: string;
  last_synced_at: string | null;
};

type CourseSection = 'overview' | 'assignments' | 'tutorials' | 'notes';

const nav = [
  { name: 'Home' as Page, icon: Home },
  { name: 'My Courses' as Page, icon: GraduationCap },
  { name: 'Assignments' as Page, icon: CalendarDays },
  { name: 'Lecture Library' as Page, icon: Library },
  { name: 'Study Room' as Page, icon: Sparkles },
  { name: 'Settings' as Page, icon: Settings }
];

const mobileNav = nav.slice(0, 5);

function safeMoodleResourceUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === 'https://moodle.zikura.edu.mv'
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function isValidPage(value: unknown): value is Page {
  return [
    ...nav.map(item => item.name),
    'Course Workspace'
  ].includes(value as Page);
}

export default function App() {
  const [page, setPage] = useState<Page>('Home');
  const [dark, setDark] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<'in' | 'up'>('in');
  const [authNotification, setAuthNotification] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileAreaRef = useRef<HTMLDivElement | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');

  const [moodleToken, setMoodleToken] = useState('');
  const [moodleConnecting, setMoodleConnecting] = useState(false);
  const [moodleConnected, setMoodleConnected] = useState(false);
  const [moodleMessage, setMoodleMessage] = useState('');
  const [moodleLastSync, setMoodleLastSync] = useState<string | null>(null);
  const [moodleSyncing, setMoodleSyncing] = useState(false);
  const syncInProgressRef = useRef(false);
  const [syncRevision, setSyncRevision] = useState(0);

  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState('');

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [courseSection, setCourseSection] = useState<CourseSection>('overview');

  const [assignments, setAssignments] = useState<any[]>([]);
  const [tutorials, setTutorials] = useState<any[]>([]);
  const [masterNotes, setMasterNotes] = useState<any | null>(null);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [allAssignments, setAllAssignments] = useState<any[]>([]);
  const [libraryMaterials, setLibraryMaterials] = useState<any[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');

  const mobileIndex = Math.max(
    0,
    mobileNav.findIndex(item => item.name === page)
  );

  const selectedCourse =
    courses.find(course => course.id === selectedCourseId) ?? null;

  // Restore and monitor the Supabase login session.
  useEffect(() => {
    if (!supabase) return;

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;

      setSession(!!data.session);
      setUserId(data.session?.user.id ?? null);
      setUserEmail(data.session?.user.email ?? '');
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(!!currentSession);
        setUserId(currentSession?.user.id ?? null);
        setUserEmail(currentSession?.user.email ?? '');
        setProfileOpen(false);
        setAuthReady(true);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Close the profile menu when the user taps outside it or presses Escape.
  useEffect(() => {
    if (!profileOpen) return;

    const handleOutsidePress = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !profileAreaRef.current?.contains(target)) {
        setProfileOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileOpen(false);
    };

    document.addEventListener('pointerdown', handleOutsidePress);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePress);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [profileOpen]);

  // Dismiss the iOS-style confirmation notification automatically.
  useEffect(() => {
    if (!authNotification) return;
    const timer = window.setTimeout(() => setAuthNotification(false), 5200);
    return () => window.clearTimeout(timer);
  }, [authNotification]);

  // Load only the signed-in student's courses.
  // Supabase RLS enforces ownership.
  useEffect(() => {
    if (!supabase || !userId) {
      setCourses([]);
      return;
    }

    let cancelled = false;

    async function loadCourses() {
      if (!supabase) return;

      setCoursesLoading(true);
      setCoursesError('');

      const { data, error } = await supabase
        .from('courses')
        .select(
          'id, title, course_code, description, source, last_synced_at'
        )
        .order('title', { ascending: true });

      if (cancelled) return;

      if (error) {
        setCoursesError(error.message);
        setCourses([]);
      } else {
        setCourses(data ?? []);
      }

      setCoursesLoading(false);
    }

    loadCourses();

    return () => {
      cancelled = true;
    };
  }, [userId, syncRevision]);

  // Load the signed-in student's editable profile.
  useEffect(() => {
    if (!supabase || !userId) {
      setProfileName('');
      return;
    }
    let cancelled = false;
    async function loadProfile() {
      if (!supabase) return;
      const { data } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', userId)
        .maybeSingle();
      if (!cancelled) {
        setProfileName(data?.display_name ?? '');
      }
    }
    loadProfile();
    return () => { cancelled = true; };
  }, [userId]);

  // Read only the current student's Moodle connection status.
  useEffect(() => {
    if (!supabase || !userId) {
      setMoodleConnected(false);
      setMoodleLastSync(null);
      return;
    }

    let cancelled = false;

    async function loadMoodleConnection() {
      if (!supabase) return;
      const { data } = await supabase
        .from('moodle_connections')
        .select('connection_status, last_sync_at')
        .maybeSingle();

      if (cancelled) return;
      setMoodleConnected(data?.connection_status === 'connected');
      setMoodleLastSync(data?.last_sync_at ?? null);
    }

    loadMoodleConnection();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function syncMoodle() {
    if (!supabase || !userId || syncInProgressRef.current) return;
    syncInProgressRef.current = true;
    setMoodleSyncing(true);
    setMoodleMessage('');
    try {
      const { data, error } = await supabase.functions.invoke('moodle-sync', { body: {} });
      if (error) {
        let detail = error.message;
        const context = (error as any).context;
        if (context instanceof Response) {
          const payload = await context.clone().json().catch(() => null);
          if (typeof payload?.error === 'string') detail = payload.error;
        }
        setMoodleMessage('Sync could not finish: ' + detail);
        return;
      }
      if (!data?.success) {
        setMoodleMessage(data?.error || 'Moodle sync could not finish.');
        return;
      }
      setMoodleLastSync(data.synced_at || new Date().toISOString());
      setMoodleMessage('Synced ' + data.courses + ' courses, ' + data.materials + ' learning items and ' + data.assignments + ' assignments.');
      setSyncRevision(value => value + 1);
    } catch {
      setMoodleMessage('A connection problem interrupted Moodle sync. Please try again.');
    } finally {
      syncInProgressRef.current = false;
      setMoodleSyncing(false);
    }
  }

  // Refresh Moodle data every 15 minutes while StudyMate is open.
  useEffect(() => {
    if (!userId || !moodleConnected) return;
    const isStale = () => !moodleLastSync || Date.now() - new Date(moodleLastSync).getTime() >= 15 * 60 * 1000;
    if (isStale()) void syncMoodle();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && isStale()) void syncMoodle();
    }, 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && isStale()) void syncMoodle();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId, moodleConnected, moodleLastSync]);

  async function connectMoodle() {
    if (!supabase) {
      setMoodleMessage('StudyMate backend is not configured.');
      return;
    }

    const token = moodleToken.trim();
    if (!token) {
      setMoodleMessage('Enter your Moodle security token first.');
      return;
    }

    setMoodleConnecting(true);
    setMoodleMessage('');

    const { data, error } = await supabase.functions.invoke('moodle-connect', {
      body: { token },
    });

    if (error) {
      let detail = error.message;
      const context = (error as any).context;
      if (context instanceof Response) {
        const payload = await context.clone().json().catch(() => null);
        if (typeof payload?.error === 'string') detail = payload.error;
      }
      setMoodleMessage(detail);
      setMoodleConnecting(false);
      return;
    }

    if (data?.connected) {
      setMoodleConnected(true);
      setMoodleToken('');
      setMoodleMessage(data.message || 'Moodle connected successfully.');
      await syncMoodle();
    } else {
      setMoodleMessage(data?.error || 'Moodle could not be connected.');
    }

    setMoodleConnecting(false);
  }

  // Load the selected course's own content.
  useEffect(() => {
    if (!supabase || !userId || !selectedCourseId) return;

    let cancelled = false;

    async function loadCourseContent() {
      if (!supabase || !selectedCourseId) return;

      setSectionLoading(true);

      const [assignmentResult, tutorialResult, notesResult] =
        await Promise.all([
          supabase
            .from('assignments')
            .select('id, title, description, due_at, status')
            .eq('course_id', selectedCourseId)
            .order('due_at', { ascending: true }),

          supabase
            .from('tutorials')
            .select('id, title, instructions, week_label, due_at, status')
            .eq('course_id', selectedCourseId)
            .order('created_at', { ascending: true }),

          supabase
            .from('master_notes')
            .select('id, title, body, revision, updated_at')
            .eq('course_id', selectedCourseId)
            .maybeSingle()
        ]);

      if (cancelled) return;

      setAssignments(assignmentResult.data ?? []);
      setTutorials(tutorialResult.data ?? []);
      setMasterNotes(notesResult.data ?? null);
      setSectionLoading(false);
    }

    loadCourseContent();

    return () => {
      cancelled = true;
    };
  }, [userId, selectedCourseId, syncRevision]);

  // Load real assignment and lecture-library records for the current student.
  useEffect(() => {
    if (!supabase || !userId || !['Home', 'Assignments', 'Lecture Library'].includes(page)) return;
    let cancelled = false;
    async function loadWorkspacePage() {
      if (!supabase) return;
      setWorkspaceLoading(true);
      setWorkspaceError('');
      if (page === 'Assignments' || page === 'Home') {
        const { data, error } = await supabase
          .from('assignments')
          .select('id, title, description, due_at, status, personal_notes, course_id, courses(title)')
          .order('due_at', { ascending: true, nullsFirst: false });
        if (cancelled) return;
        if (error) setWorkspaceError(error.message);
        setAllAssignments(data ?? []);
      } else {
        const { data, error } = await supabase
          .from('course_materials')
          .select('id, title, material_type, week_label, source_url, content_text, course_id, courses(title)')
          .order('created_at', { ascending: false });
        if (cancelled) return;
        if (error) setWorkspaceError(error.message);
        setLibraryMaterials(data ?? []);
      }
      setWorkspaceLoading(false);
    }
    loadWorkspacePage();
    return () => { cancelled = true; };
  }, [userId, page, syncRevision]);

  // Browser navigation.
  useEffect(() => {
    const currentPage = window.history.state?.studyMatePage;

    if (!isValidPage(currentPage)) {
      window.history.replaceState(
        {
          ...window.history.state,
          studyMatePage: 'Home',
          studyMateCourseId: null
        },
        '',
        window.location.href
      );
    } else {
      setPage(currentPage);
      setSelectedCourseId(
        window.history.state?.studyMateCourseId ?? null
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      const previousPage = event.state?.studyMatePage;

      setPage(
        isValidPage(previousPage) ? previousPage : 'Home'
      );

      setSelectedCourseId(
        event.state?.studyMateCourseId ?? null
      );

      setCourseSection('overview');
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  function navigate(nextPage: Page) {
    if (nextPage === page && nextPage !== 'Course Workspace') return;

    window.history.pushState(
      {
        ...window.history.state,
        studyMatePage: nextPage,
        studyMateCourseId: null
      },
      '',
      window.location.href
    );

    setPage(nextPage);
    setSelectedCourseId(null);
  }

  function openCourse(course: Course) {
    window.history.pushState(
      {
        ...window.history.state,
        studyMatePage: 'Course Workspace',
        studyMateCourseId: course.id
      },
      '',
      window.location.href
    );

    setSelectedCourseId(course.id);
    setCourseSection('overview');
    setPage('Course Workspace');
  }

  function goBack() {
    if (page !== 'Home') {
      window.history.back();
    }
  }

  async function auth(mode: 'in' | 'up') {
    if (!supabase) {
      setMessage('Supabase is not configured yet.');
      return;
    }

    if (!email || !password) {
      setMessage('Please enter your email and password.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const result =
        mode === 'in'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });

      if (result.error) {
        setMessage(result.error.message);
        return;
      }

      if (mode === 'up') {
        // Always return newly registered students to the sign-in screen.
        // If email confirmation is disabled and Supabase creates a session,
        // sign out so registration does not skip the sign-in step.
        if (result.data.session) {
          await supabase.auth.signOut();
        }

        setSession(false);
        setUserId(null);
        setAuthMode('in');
        setPassword('');
        const confirmationRequested =
          !!result.data.user &&
          !result.data.session &&
          (result.data.user.identities === undefined || result.data.user.identities.length > 0);

        setMessage(
          confirmationRequested
            ? 'Account created! Please check your email to verify your account, then sign in.'
            : 'Account created successfully. Please sign in with your new account.'
        );
        if (confirmationRequested) setAuthNotification(true);
      } else {
        setMessage('Signed in successfully.');
      }
    } catch {
      setMessage('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function updateAssignmentStatus(id: string, status: string) {
    if (!supabase) return;
    const { error } = await supabase.from('assignments').update({ status }).eq('id', id);
    if (error) {
      setWorkspaceError(`Could not update assignment: ${error.message}`);
      return;
    }
    setAllAssignments(current => current.map(item => item.id === id ? { ...item, status } : item));
  }

  async function saveProfile() {
    if (!supabase || !userId) return;
    setProfileSaving(true);
    setProfileMessage('');
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      display_name: profileName.trim() || null,
      updated_at: new Date().toISOString()
    });
    setProfileMessage(error ? `Could not save profile: ${error.message}` : 'Profile saved successfully.');
    setProfileSaving(false);
  }

  async function updatePassword() {
    if (!supabase) return;
    if (newPassword.length < 8) {
      setPasswordMessage('Use at least 8 characters for your new password.');
      return;
    }
    setPasswordSaving(true);
    setPasswordMessage('');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPasswordMessage(error ? `Could not update password: ${error.message}` : 'Password updated successfully.');
    if (!error) setNewPassword('');
    setPasswordSaving(false);
  }

  async function signOut() {
    if (!supabase) return;

    await supabase.auth.signOut();
    setPage('Home');
    setSelectedCourseId(null);
  }

  function handleNavTouch(event: React.TouchEvent<HTMLElement>) {
    const touch = event.touches[0];
    const rect = event.currentTarget.getBoundingClientRect();

    if (!touch || rect.width === 0) return;

    const index = Math.max(
      0,
      Math.min(
        4,
        Math.floor(((touch.clientX - rect.left) / rect.width) * 5)
      )
    );

    navigate(mobileNav[index].name);
  }

  function formatDate(value: string | null) {
    if (!value) return 'No due date';

    return new Date(value).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  const upcomingReminders = allAssignments
    .filter(item => item.due_at && new Date(item.due_at).getTime() >= Date.now() && !['completed', 'submitted'].includes(String(item.status || '').toLowerCase()))
    .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());

  if (!authReady) {
    return (
      <div className="auth-screen">
        <div className="auth-loading">
          <div className="auth-brandmark"><GraduationCap size={27} /></div>
          <b>StudyMate AI</b>
          <span>Preparing your learning space…</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="auth-screen">
        {authNotification && (
          <button
            type="button"
            className="ios-auth-notification"
            onClick={() => setAuthNotification(false)}
            role="status"
            aria-live="polite"
            aria-label="Confirmation email notification. Dismiss."
          >
            <span className="ios-notification-icon"><GraduationCap size={21} /></span>
            <span className="ios-notification-copy">
              <span className="ios-notification-topline">
                <b>StudyMate AI</b><small>NOW</small>
              </span>
              <strong>Confirmation email sent</strong>
              <span>Check your inbox and confirm your email address to activate your account.</span>
            </span>
            <span className="ios-notification-check">✓</span>
          </button>
        )}
        <div className="auth-glow auth-glow-one" />
        <div className="auth-glow auth-glow-two" />
        <div className="auth-layout">
          <section className="auth-welcome">
            <div className="auth-brand">
              <div className="auth-brandmark"><GraduationCap size={27} /></div>
              <span>StudyMate <b>AI</b></span>
            </div>
            <div className="auth-welcome-copy">
              <span className="auth-kicker">YOUR PERSONAL LEARNING SPACE</span>
              <h1>Make every study session<br /><em>count.</em></h1>
              <p>Bring your courses, assignments and study tools together in one calm, organised space.</p>
              <div className="auth-feature"><BookOpen size={17} /> Your courses, all in one place</div>
              <div className="auth-feature"><Sparkles size={17} /> A smarter way to study</div>
            </div>
            <span className="auth-footnote">Built for focused learning · Zikura students</span>
          </section>

          <section className="auth-panel-wrap">
            <div className="auth-panel">
              <div className="auth-panel-heading">
                <span className="auth-panel-icon"><LogIn size={21} /></span>
                <div>
                  <h2>{authMode === 'in' ? 'Welcome back' : 'Create your account'}</h2>
                  <p>{authMode === 'in' ? 'Sign in to continue to StudyMate AI.' : 'Set up your personal StudyMate account.'}</p>
                </div>
              </div>

              <div className="auth-tabs" role="tablist" aria-label="Account access">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'in'}
                  className={authMode === 'in' ? 'active' : ''}
                  onClick={() => { setAuthMode('in'); setMessage(''); }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'up'}
                  className={authMode === 'up' ? 'active' : ''}
                  onClick={() => { setAuthMode('up'); setMessage(''); }}
                >
                  Create account
                </button>
              </div>

              <form className="auth-form" onSubmit={event => { event.preventDefault(); auth(authMode); }}>
                <label htmlFor="study-email">Email address</label>
                <input
                  id="study-email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  type="email"
                  autoComplete="email"
                  required
                />

                <div className="auth-password-label">
                  <label htmlFor="study-password">Password</label>
                </div>
                <input
                  id="study-password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  type="password"
                  autoComplete={authMode === 'in' ? 'current-password' : 'new-password'}
                  minLength={6}
                  required
                />

                <button className="auth-submit" type="submit" disabled={loading}>
                  {loading
                    ? 'Please wait…'
                    : authMode === 'in'
                    ? 'Sign in'
                    : 'Create account'}
                  {!loading && <span>→</span>}
                </button>
              </form>

              {message && <div className="auth-message" role="status">{message}</div>}

              <p className="auth-switch">
                {authMode === 'in' ? "Don't have an account?" : 'Already have an account?'}
                <button
                  type="button"
                  onClick={() => { setAuthMode(authMode === 'in' ? 'up' : 'in'); setMessage(''); }}
                >
                  {authMode === 'in' ? 'Create account' : 'Sign in'}
                </button>
              </p>
              <p className="auth-privacy">Your account and study data are private to you.</p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={dark ? 'app dark' : 'app'}>

      {/* DESKTOP SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brandmark"><GraduationCap /></div>
          <div>
            <b>StudyMate AI</b>
            <small>Your learning space</small>
          </div>
        </div>

        <div className="navlabel">WORKSPACE</div>

        {nav.map(item => (
          <button
            key={item.name}
            className={page === item.name ? 'navitem active' : 'navitem'}
            onClick={() => navigate(item.name)}
          >
            <item.icon size={18} />
            {item.name}
          </button>
        ))}

        <div className="sidebottom">
          <span className="statusdot" />
          {session ? 'Student account active' : 'Not signed in'}
          <small>Zikura Moodle workspace</small>
        </div>

      </aside>

      {/* MAIN */}
      <main className="main">

        <header>
          <div className="mobilebrand">
            <GraduationCap /> StudyMate AI
          </div>

          <div className="search">
            <Search size={17} />
            <span>Search courses, notes and materials</span>
          </div>

          <button
            className="iconbtn"
            onClick={() => setDark(!dark)}
            aria-label="Toggle theme"
          >
            {dark ? <Sun /> : <Moon />}
          </button>

          <div className="profile-area" ref={profileAreaRef}>
            <button
              className="profile"
              type="button"
              onClick={() => setProfileOpen(open => !open)}
              aria-label="Open profile menu"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              title="My profile"
            >
              {(profileName || userEmail || 'S').charAt(0).toUpperCase()}
            </button>
            {profileOpen && (
              <div className="profile-menu" role="menu">
                <div className="profile-menu-heading">
                  <span className="profile-menu-avatar">{(profileName || userEmail || 'S').charAt(0).toUpperCase()}</span>
                  <span><strong>{profileName || 'Student account'}</strong><small>{userEmail}</small></span>
                </div>
                <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); setProfileMessage(''); navigate('Settings'); }}>
                  <UserRound size={16} /> My profile & settings
                </button>
                <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); signOut(); }}>
                  <LogOut size={16} /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <section className="content" key={`${page}-${selectedCourseId ?? ''}`}>
          <div className="page-motion">

            {/* ICON-ONLY BACK CONTROL */}
            {page !== 'Home' && (
              <div className="back-row">
                <button
                  className="glass-back"
                  onClick={goBack}
                  aria-label="Go back"
                  title="Go back"
                >
                  <ChevronLeft size={25} strokeWidth={2} />
                </button>
              </div>
            )}

            <div className="eyebrow">STUDY SMARTER</div>

            <h1>
              {page === 'Home'
                ? 'Your learning, in one place'
                : page === 'Course Workspace'
                ? selectedCourse?.title ?? 'Course Workspace'
                : page}
            </h1>

            <p className="sub">
              {page === 'Home'
                ? 'A calmer, more organised way to stay on top of your studies.'
                : page === 'Course Workspace'
                ? selectedCourse?.course_code ?? 'Your individual course workspace.'
                : 'Your StudyMate workspace.'}
            </p>

            {/* AUTHENTICATION IS SHOWN ON ITS OWN SCREEN BEFORE THE APP */}

            {/* HOME */}
            {page === 'Home' && (
              <>
                <div className={`moodle-home-layout${moodleConnected ? " is-connected" : " needs-connection"}`}>
                  <div className="connect glass-hover moodle-key-card">
                  <div>
                    <div className="connecttitle">
                      {moodleConnected ? <GraduationCap size={18} /> : <WifiOff size={18} />}
                      Moodle connection
                    </div>
                    <p>
                      {moodleConnected
                        ? 'Your authorised Zikura Moodle account is connected.'
                        : 'Connect with the Personal Access Token generated inside your own Moodle account.'}
                    </p>
                    {moodleConnected && (
                      <small className="muted">
                        {moodleLastSync ? 'Last synced: ' + formatDate(moodleLastSync) : 'First sync pending'}
                      </small>
                    )}
                  </div>
                  <span className="pill">{moodleConnected ? 'Connected' : 'Not connected'}</span>
                  {!moodleConnected && (
                    <div className="moodle-connect-form">
                      <input
                        type="password"
                        value={moodleToken}
                        onChange={event => setMoodleToken(event.target.value)}
                        placeholder="Paste your Moodle security token"
                        autoComplete="off"
                        aria-label="Moodle security token"
                      />
                      <button className="primary" onClick={connectMoodle} disabled={moodleConnecting || !moodleToken.trim()}>
                        {moodleConnecting ? 'Verifying…' : 'Connect Moodle'}
                      </button>
                    </div>
                  )}
                  {moodleConnected && (
                    <button className="secondary" type="button" onClick={syncMoodle} disabled={moodleSyncing}>
                      <RefreshCw size={16} />
                      {moodleSyncing ? 'Syncing Moodle…' : 'Sync now'}
                    </button>
                  )}
                  {moodleMessage && <small className="message" role="status">{moodleMessage}</small>}
                  <small className="muted">Your token is sent directly to StudyMate’s secure backend and is never displayed or saved in the browser.</small>
                </div>
                </div>

                <section className="reminders-panel expanded" aria-label="Upcoming reminders">
                  <div className="reminders-panel-toggle">
                    <span className="reminders-panel-icon"><AlarmClock size={22} /></span>
                    <span className="reminders-panel-heading">
                      <strong>Upcoming reminders</strong>
                      <small>{upcomingReminders.length ? `${upcomingReminders.length} upcoming deadline${upcomingReminders.length === 1 ? '' : 's'} · Stay on track` : 'Your upcoming deadlines will appear here'}</small>
                    </span>
                    <span className="reminders-panel-count">{upcomingReminders.length}</span>
                  </div>
                  <div className="reminders-glance">
                    {workspaceLoading && <p>Loading your reminders…</p>}
                    {!workspaceLoading && upcomingReminders.length === 0 && (
                      <p>{allAssignments.length === 0 ? 'Connect and sync Moodle to see your assignment deadlines.' : 'You are all caught up. No upcoming deadlines.'}</p>
                    )}
                    {!workspaceLoading && upcomingReminders.slice(0, 2).map(item => (
                      <div className="reminder-glance-item" key={item.id}>
                        <span className="reminder-dot" />
                        <span><strong>{item.title}</strong><small>{item.courses?.title || 'Course'} · Due {formatDate(item.due_at)}</small></span>
                      </div>
                    ))}
                  </div>
                  <div className="reminders-expanded-list">
                    {upcomingReminders.slice(2).map(item => (
                      <div className="reminder-expanded-item" key={item.id}>
                        <div><strong>{item.title}</strong><small>{item.courses?.title || 'Course'}</small></div>
                        <span>{formatDate(item.due_at)}</span>
                      </div>
                    ))}
                    {upcomingReminders.length > 0 && <button type="button" className="reminders-view-all" onClick={() => navigate('Assignments')}>View all assignments <span>→</span></button>}
                  </div>
                </section>

                <details className="moodle-guide-disclosure">
                  <summary>
                    <span className="moodle-guide-summary-icon"><BookOpen size={20} /></span>
                    <span className="moodle-guide-summary-copy">
                      <strong>How to get your Moodle security token</strong>
                      <small>Open these step-by-step instructions before connecting your account.</small>
                    </span>
                    <span className="moodle-guide-summary-mark">＋</span>
                  </summary>
                  <div className="moodle-steps moodle-guide-wide">
                      <h4>Connect StudyMate AI to Zikura Moodle</h4>
                      <ol>
                        <li>Open <a href="https://moodle.zikura.edu.mv/" target="_blank" rel="noopener noreferrer">Zikura Moodle</a> and sign in with your own student username and password.</li>
                        <li>On this page, tap <strong>Open Moodle token settings</strong> below. It opens the token page in Moodle.</li>
                        <li>On the token page, tap <strong>Create token</strong> (or the equivalent button shown by Moodle).</li>
                        <li>For the token name, enter <strong>StudyMate AI</strong>.</li>
                        <li>In the <strong>Service</strong> list, select <strong>StudyMate AI</strong>. Do not choose a different service.</li>
                        <li>Save/create the token. Copy the token Moodle displays, return to StudyMate, paste it into the Moodle connection box above, then tap <strong>Connect Moodle</strong>.</li>
                      </ol>
                      <div className="moodle-permissions">
                        <h4>What must be enabled for StudyMate AI</h4>
                        <p><strong>When creating your token:</strong> select the <strong>StudyMate AI</strong> service from the Service list. You do not need to tick individual functions on the student token screen.</p>
                        <p><strong>Zikura Moodle administrator:</strong> make sure the StudyMate AI external service has these functions enabled:</p>
                        <ul>
                          <li><code>core_webservice_get_site_info</code> — verify the Moodle account.</li>
                          <li><code>core_enrol_get_users_courses</code> — read the student's enrolled courses.</li>
                          <li><code>core_course_get_contents</code> — read course sections and learning materials.</li>
                          <li><code>mod_assign_get_assignments</code> — read assignment details and due dates.</li>
                        </ul>
                        <p className="moodle-security-note">If StudyMate AI is missing from the Service list, or Moodle says a required function is not authorised, the Moodle administrator must configure the external service and enable the functions above. Students cannot enable these permissions themselves.</p>
                      </div>
                      <a className="moodle-token-link" href="https://moodle.zikura.edu.mv/user/managetoken.php" target="_blank" rel="noopener noreferrer">
                        Open Moodle token settings ↗
                      </a>
                      <p className="moodle-security-note">Keep your token private. Never send it to another person or paste it into a message. If the StudyMate AI service is not listed, contact the Zikura Moodle administrator before creating a token.</p>
                  </div>
                </details>

                <div className="gridcards">

                  <article className="tile glass-hover">
                    <div className="tileicon"><GraduationCap /></div>
                    <h3>My Courses</h3>
                    <p>Open your individual course workspaces.</p>
                    <button onClick={() => navigate('My Courses')}>
                      Open courses <span>→</span>
                    </button>
                  </article>

                  <article className="tile glass-hover">
                    <div className="tileicon"><CalendarDays /></div>
                    <h3>Assignments</h3>
                    <p>Keep track of deadlines and progress.</p>
                    <button onClick={() => navigate('Assignments')}>
                      View assignments <span>→</span>
                    </button>
                  </article>

                  <article className="tile glass-hover">
                    <div className="tileicon"><NotebookPen /></div>
                    <h3>Master Notes</h3>
                    <p>One continuous document for each course.</p>
                    <button onClick={() => navigate('My Courses')}>
                      Explore notes <span>→</span>
                    </button>
                  </article>

                  <article className="tile glass-hover">
                    <div className="tileicon"><Sparkles /></div>
                    <h3>AI Study Room</h3>
                    <p>Study explanations, summaries and revision.</p>
                    <button onClick={() => navigate('Study Room')}>
                      Open study room <span>→</span>
                    </button>
                  </article>

                </div>
              </>
            )}

            {/* MY COURSES */}
            {page === 'My Courses' && (
              <>
                <div className="sectionhead">
                  <div>
                    <h2>Your enrolled courses</h2>
                    <p>Choose a course to open its workspace.</p>
                  </div>

                  <button
                    className="secondary"
                    onClick={() => window.location.reload()}
                  >
                    <RefreshCw size={16} /> Refresh
                  </button>
                </div>

                {coursesLoading && (
                  <div className="notice">
                    <RefreshCw size={18} />
                    Loading your courses...
                  </div>
                )}

                {coursesError && (
                  <div className="notice">
                    Could not load courses: {coursesError}
                  </div>
                )}

                {!coursesLoading && !coursesError && courses.length === 0 && (
                  <div className="authcard glass-hover">
                    <div className="authicon"><GraduationCap /></div>
                    <h2>No courses available yet</h2>
                    <p>
                      Your course list will appear here after your
                      authorised Moodle connection and first sync.
                    </p>
                    <small className="muted">
                      No sample or invented courses are being displayed.
                    </small>
                  </div>
                )}

                <div className="gridcards">
                  {courses.map(course => (
                    <article className="tile glass-hover" key={course.id}>
                      <div className="tileicon"><BookOpen /></div>
                      <h3>{course.title}</h3>

                      <p>
                        {course.course_code || 'Course'}
                        {course.description
                          ? ` · ${course.description}`
                          : ''}
                      </p>

                      <small className="muted">
                        {course.last_synced_at
                          ? `Synced ${formatDate(course.last_synced_at)}`
                          : 'Waiting for sync'}
                      </small>

                      <button onClick={() => openCourse(course)}>
                        Open workspace <span>→</span>
                      </button>
                    </article>
                  ))}
                </div>
              </>
            )}

            {/* COURSE WORKSPACE */}
            {page === 'Course Workspace' && selectedCourse && (
              <>
                <div className="connect glass-hover">
                  <div>
                    <div className="connecttitle">
                      <GraduationCap size={18} />
                      {selectedCourse.title}
                    </div>
                    <p>
                      {selectedCourse.description ||
                        'Your personal workspace for this course.'}
                    </p>
                  </div>
                  <span className="pill">
                    {selectedCourse.source === 'moodle'
                      ? 'Moodle'
                      : 'Personal course'}
                  </span>
                </div>

                <div className="sectiongrid">
                  <button onClick={() => setCourseSection('assignments')}>
                    <CalendarDays />
                    Assignments
                    <small>{assignments.length} available</small>
                  </button>

                  <button onClick={() => setCourseSection('tutorials')}>
                    <Library />
                    Tutorials
                    <small>{tutorials.length} available</small>
                  </button>

                  <button onClick={() => setCourseSection('notes')}>
                    <NotebookPen />
                    Master Notes
                    <small>Continuous course document</small>
                  </button>
                </div>

                <div className="sectionhead">
                  <div>
                    <h2>
                      {courseSection === 'overview'
                        ? 'Course overview'
                        : courseSection === 'assignments'
                        ? 'Course assignments'
                        : courseSection === 'tutorials'
                        ? 'Course tutorials'
                        : 'Master Notes'}
                    </h2>
                    <p>
                      All information is scoped to this course.
                    </p>
                  </div>
                </div>

                {sectionLoading && (
                  <div className="notice">
                    <RefreshCw size={18} /> Loading course content...
                  </div>
                )}

                {!sectionLoading && courseSection === 'overview' && (
                  <div className="gridcards">
                    <article className="tile glass-hover">
                      <div className="tileicon"><CalendarDays /></div>
                      <h3>Assignments</h3>
                      <p>{assignments.length} course assignments.</p>
                      <button onClick={() => setCourseSection('assignments')}>
                        Open assignments →
                      </button>
                    </article>

                    <article className="tile glass-hover">
                      <div className="tileicon"><Library /></div>
                      <h3>Tutorials</h3>
                      <p>{tutorials.length} course tutorials.</p>
                      <button onClick={() => setCourseSection('tutorials')}>
                        Open tutorials →
                      </button>
                    </article>

                    <article className="tile glass-hover">
                      <div className="tileicon"><NotebookPen /></div>
                      <h3>Master Notes</h3>
                      <p>One continuous document for this course.</p>
                      <button onClick={() => setCourseSection('notes')}>
                        Open notes →
                      </button>
                    </article>
                  </div>
                )}

                {!sectionLoading && courseSection === 'assignments' && (
                  <div className="gridcards">
                    {assignments.length === 0 && (
                      <div className="authcard">
                        <h3>No assignments synced</h3>
                        <p>Assignments will appear after Moodle sync.</p>
                      </div>
                    )}

                    {assignments.map(item => (
                      <article className="tile glass-hover" key={item.id}>
                        <h3>{item.title}</h3>
                        <p>{item.description || 'No description available.'}</p>
                        <small className="muted">
                          <Clock size={13} /> Due: {formatDate(item.due_at)}
                        </small>
                        <span className="pill">{item.status}</span>
                      </article>
                    ))}
                  </div>
                )}

                {!sectionLoading && courseSection === 'tutorials' && (
                  <div className="gridcards">
                    {tutorials.length === 0 && (
                      <div className="authcard">
                        <h3>No tutorials synced</h3>
                        <p>Weekly tutorials will appear after Moodle sync.</p>
                      </div>
                    )}

                    {tutorials.map(item => (
                      <article className="tile glass-hover" key={item.id}>
                        <div className="tileicon"><BookOpen /></div>
                        <h3>{item.title}</h3>
                        <p>{item.instructions || 'Tutorial material.'}</p>
                        <small className="muted">
                          {item.week_label || 'Course tutorial'}
                        </small>
                      </article>
                    ))}
                  </div>
                )}

                {!sectionLoading && courseSection === 'notes' && (
                  <div className="authcard glass-hover">
                    <div className="authicon"><NotebookPen /></div>
                    <h2>{masterNotes?.title || 'Master Notes'}</h2>

                    <p>
                      {masterNotes
                        ? 'Your continuous course notes document is available.'
                        : 'Your single continuous Master Notes document will be created for this course.'}
                    </p>

                    {masterNotes && (
                      <small className="muted">
                        Revision {masterNotes.revision} · Updated{' '}
                        {formatDate(masterNotes.updated_at)}
                      </small>
                    )}

                    <small className="muted">
                      Notes editing and approved AI additions are the next
                      implementation stage.
                    </small>
                  </div>
                )}

                {courseSection !== 'overview' && (
                  <button
                    className="secondary"
                    onClick={() => setCourseSection('overview')}
                  >
                    <ChevronLeft size={17} /> Course overview
                  </button>
                )}
              </>
            )}

            {page === 'Course Workspace' && !selectedCourse && (
              <div className="notice">
                Course not found. Return to My Courses and select a course.
              </div>
            )}

            {/* OTHER WORKSPACE PAGES */}
            {page === 'Settings' && (
              <div className="settings-stack">
                <section className="authcard glass-hover settings-card">
                  <div className="settings-card-heading">
                    <div className="authicon"><UserRound /></div>
                    <div><h2>Personal profile</h2><p>Manage the name shown in your StudyMate account.</p></div>
                  </div>
                  <label className="settings-label" htmlFor="profile-display-name">Display name</label>
                  <input id="profile-display-name" className="settings-input" value={profileName} onChange={event => setProfileName(event.target.value)} placeholder="Enter your name" maxLength={80} />
                  <label className="settings-label" htmlFor="profile-email">Account email</label>
                  <div className="settings-readonly" id="profile-email"><Mail size={16} /> {userEmail || 'Email unavailable'}</div>
                  <button className="primary settings-save" type="button" onClick={saveProfile} disabled={profileSaving}>
                    <Save size={16} /> {profileSaving ? 'Saving…' : 'Save profile'}
                  </button>
                  {profileMessage && <p className="settings-feedback" role="status">{profileMessage}</p>}
                </section>
                <section className="authcard glass-hover settings-card">
                  <div className="settings-card-heading">
                    <div className="authicon"><ShieldCheck /></div>
                    <div><h2>Security</h2><p>Change your StudyMate account password.</p></div>
                  </div>
                  <label className="settings-label" htmlFor="new-account-password">New password</label>
                  <input id="new-account-password" className="settings-input" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="At least 8 characters" />
                  <button className="secondary settings-save" type="button" onClick={updatePassword} disabled={passwordSaving || !newPassword}>
                    {passwordSaving ? 'Updating…' : 'Update password'}
                  </button>
                  {passwordMessage && <p className="settings-feedback" role="status">{passwordMessage}</p>}
                </section>
                <section className="authcard glass-hover settings-card settings-signout">
                  <div><h2>Sign out</h2><p>End this session on this device.</p></div>
                  <button className="secondary" type="button" onClick={signOut}>Sign out</button>
                </section>
              </div>
            )}

            {page === 'Assignments' && (
              <>
                <div className="sectionhead">
                  <div><h2>Your assignments</h2><p>Deadlines and progress saved to your StudyMate account.</p></div>
                  <span className="pill">{allAssignments.length} total</span>
                </div>
                {workspaceLoading && <div className="notice"><RefreshCw size={17} /> Loading assignments…</div>}
                {workspaceError && <div className="notice">{workspaceError}</div>}
                {!workspaceLoading && !workspaceError && allAssignments.length === 0 && (
                  <div className="authcard glass-hover"><div className="authicon"><CalendarDays /></div><h2>No assignments yet</h2><p>Assignments will appear here after they are synced from your Moodle courses.</p></div>
                )}
                <div className="gridcards">
                  {allAssignments.map(item => (
                    <article className="tile glass-hover" key={item.id}>
                      <div className="tileicon"><CalendarDays /></div>
                      <h3>{item.title}</h3>
                      <p>{item.courses?.title || 'Course'}{item.description ? ` · ${item.description}` : ''}</p>
                      <small className="muted">Due: {formatDate(item.due_at)}</small>
                      <label className="settings-label" htmlFor={`assignment-${item.id}`}>Progress</label>
                      <select id={`assignment-${item.id}`} className="settings-input assignment-status" value={item.status || 'not_started'} onChange={event => updateAssignmentStatus(item.id, event.target.value)}>
                        <option value="not_started">Not started</option>
                        <option value="in_progress">In progress</option>
                        <option value="submitted">Submitted</option>
                        <option value="completed">Completed</option>
                      </select>
                    </article>
                  ))}
                </div>
              </>
            )}

            {page === 'Lecture Library' && (
              <>
                <div className="sectionhead">
                  <div><h2>Your lecture materials</h2><p>Resources organised by the course they belong to.</p></div>
                  <span className="pill">{libraryMaterials.length} materials</span>
                </div>
                {workspaceLoading && <div className="notice"><RefreshCw size={17} /> Loading lecture materials…</div>}
                {workspaceError && <div className="notice">{workspaceError}</div>}
                {!workspaceLoading && !workspaceError && libraryMaterials.length === 0 && (
                  <div className="authcard glass-hover"><div className="authicon"><Library /></div><h2>Your library is ready</h2><p>Lecture files and resources will appear here when Moodle course materials are synced.</p></div>
                )}
                <div className="gridcards">
                  {libraryMaterials.map(item => {
                    const resourceUrl = safeMoodleResourceUrl(item.source_url);
                    return (
                      <article className="tile glass-hover" key={item.id}>
                        <div className="tileicon"><FileText /></div>
                        <h3>{item.title}</h3>
                        <p>{item.courses?.title || 'Course'} · {item.week_label || item.material_type || 'Learning material'}</p>
                        {item.content_text && <small className="muted">{item.content_text.slice(0, 220)}{item.content_text.length > 220 ? '…' : ''}</small>}
                        {resourceUrl && <a className="material-link" href={resourceUrl} target="_blank" rel="noopener noreferrer">Open Moodle resource ↗</a>}
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {page === 'Study Room' && (
              <div className="authcard glass-hover">
                <div className="authicon"><Sparkles /></div>
                <h2>Your study room is being prepared</h2>
                <p>AI explanations, summaries and revision tools will be enabled once the StudyMate AI service is connected. Your course content will remain private.</p>
              </div>
            )}

            <footer>
              StudyMate AI <span>•</span> Built for focused learning
            </footer>

          </div>
        </section>
      </main>

      {/* MOBILE LIQUID GLASS NAVIGATION */}
      <nav
        className="mobile-nav liquid-nav"
        onTouchStart={handleNavTouch}
        onTouchMove={handleNavTouch}
      >
        <span
          className="nav-glider"
          style={{ left: `${mobileIndex * 20}%` }}
        />

        {mobileNav.map(item => (
          <button
            key={item.name}
            onClick={() => navigate(item.name)}
            className={page === item.name ? 'selected' : ''}
            aria-current={page === item.name ? 'page' : undefined}
          >
            <item.icon size={19} />
            <small>
              {item.name === 'My Courses'
                ? 'Courses'
                : item.name === 'Lecture Library'
                ? 'Library'
                : item.name === 'Study Room'
                ? 'Study'
                : item.name}
            </small>
          </button>
        ))}
      </nav>

    </div>
  );
}

            )}

            {/* MY COURSES */}
            {page === 'My Courses' && (
              <>
                <div className="sectionhead">
                  <div>
                    <h2>Your enrolled courses</h2>
                    <p>Choose a course to open its workspace.</p>
                  </div>

                  <button
                    className="secondary"
                    onClick={() => window.location.reload()}
                  >
                    <RefreshCw size={16} /> Refresh
                  </button>
                </div>

                {coursesLoading && (
                  <div className="notice">
                    <RefreshCw size={18} />
                    Loading your courses...
                  </div>
                )}

                {coursesError && (
                  <div className="notice">
                    Could not load courses: {coursesError}
                  </div>
                )}

                {!coursesLoading && !coursesError && courses.length === 0 && (
                  <div className="authcard glass-hover">
                    <div className="authicon"><GraduationCap /></div>
                    <h2>No courses available yet</h2>
                    <p>
                      Your course list will appear here after your
                      authorised Moodle connection and first sync.
                    </p>
                    <small className="muted">
                      No sample or invented courses are being displayed.
                    </small>
                  </div>
                )}

                <div className="gridcards">
                  {courses.map(course => (
                    <article className="tile glass-hover" key={course.id}>
                      <div className="tileicon"><BookOpen /></div>
                      <h3>{course.title}</h3>

                      <p>
                        {course.course_code || 'Course'}
                        {course.description
                          ? ` · ${course.description}`
                          : ''}
                      </p>

                      <small className="muted">
                        {course.last_synced_at
                          ? `Synced ${formatDate(course.last_synced_at)}`
                          : 'Waiting for sync'}
                      </small>

                      <button onClick={() => openCourse(course)}>
                        Open workspace <span>→</span>
                      </button>
                    </article>
                  ))}
                </div>
              </>
            )}

            {/* COURSE WORKSPACE */}
            {page === 'Course Workspace' && selectedCourse && (
              <>
                <div className="connect glass-hover">
                  <div>
                    <div className="connecttitle">
                      <GraduationCap size={18} />
                      {selectedCourse.title}
                    </div>
                    <p>
                      {selectedCourse.description ||
                        'Your personal workspace for this course.'}
                    </p>
                  </div>
                  <span className="pill">
                    {selectedCourse.source === 'moodle'
                      ? 'Moodle'
                      : 'Personal course'}
                  </span>
                </div>

                <div className="sectiongrid">
                  <button onClick={() => setCourseSection('assignments')}>
                    <CalendarDays />
                    Assignments
                    <small>{assignments.length} available</small>
                  </button>

                  <button onClick={() => setCourseSection('tutorials')}>
                    <Library />
                    Tutorials
                    <small>{tutorials.length} available</small>
                  </button>

                  <button onClick={() => setCourseSection('notes')}>
                    <NotebookPen />
                    Master Notes
                    <small>Continuous course document</small>
                  </button>
                </div>

                <div className="sectionhead">
                  <div>
                    <h2>
                      {courseSection === 'overview'
                        ? 'Course overview'
                        : courseSection === 'assignments'
                        ? 'Course assignments'
                        : courseSection === 'tutorials'
                        ? 'Course tutorials'
                        : 'Master Notes'}
                    </h2>
                    <p>
                      All information is scoped to this course.
                    </p>
                  </div>
                </div>

                {sectionLoading && (
                  <div className="notice">
                    <RefreshCw size={18} /> Loading course content...
                  </div>
                )}

                {!sectionLoading && courseSection === 'overview' && (
                  <div className="gridcards">
                    <article className="tile glass-hover">
                      <div className="tileicon"><CalendarDays /></div>
                      <h3>Assignments</h3>
                      <p>{assignments.length} course assignments.</p>
                      <button onClick={() => setCourseSection('assignments')}>
                        Open assignments →
                      </button>
                    </article>

                    <article className="tile glass-hover">
                      <div className="tileicon"><Library /></div>
                      <h3>Tutorials</h3>
                      <p>{tutorials.length} course tutorials.</p>
                      <button onClick={() => setCourseSection('tutorials')}>
                        Open tutorials →
                      </button>
                    </article>

                    <article className="tile glass-hover">
                      <div className="tileicon"><NotebookPen /></div>
                      <h3>Master Notes</h3>
                      <p>One continuous document for this course.</p>
                      <button onClick={() => setCourseSection('notes')}>
                        Open notes →
                      </button>
                    </article>
                  </div>
                )}

                {!sectionLoading && courseSection === 'assignments' && (
                  <div className="gridcards">
                    {assignments.length === 0 && (
                      <div className="authcard">
                        <h3>No assignments synced</h3>
                        <p>Assignments will appear after Moodle sync.</p>
                      </div>
                    )}

                    {assignments.map(item => (
                      <article className="tile glass-hover" key={item.id}>
                        <h3>{item.title}</h3>
                        <p>{item.description || 'No description available.'}</p>
                        <small className="muted">
                          <Clock size={13} /> Due: {formatDate(item.due_at)}
                        </small>
                        <span className="pill">{item.status}</span>
                      </article>
                    ))}
                  </div>
                )}

                {!sectionLoading && courseSection === 'tutorials' && (
                  <div className="gridcards">
                    {tutorials.length === 0 && (
                      <div className="authcard">
                        <h3>No tutorials synced</h3>
                        <p>Weekly tutorials will appear after Moodle sync.</p>
                      </div>
                    )}

                    {tutorials.map(item => (
                      <article className="tile glass-hover" key={item.id}>
                        <div className="tileicon"><BookOpen /></div>
                        <h3>{item.title}</h3>
                        <p>{item.instructions || 'Tutorial material.'}</p>
                        <small className="muted">
                          {item.week_label || 'Course tutorial'}
                        </small>
                      </article>
                    ))}
                  </div>
                )}

                {!sectionLoading && courseSection === 'notes' && (
                  <div className="authcard glass-hover">
                    <div className="authicon"><NotebookPen /></div>
                    <h2>{masterNotes?.title || 'Master Notes'}</h2>

                    <p>
                      {masterNotes
                        ? 'Your continuous course notes document is available.'
                        : 'Your single continuous Master Notes document will be created for this course.'}
                    </p>

                    {masterNotes && (
                      <small className="muted">
                        Revision {masterNotes.revision} · Updated{' '}
                        {formatDate(masterNotes.updated_at)}
                      </small>
                    )}

                    <small className="muted">
                      Notes editing and approved AI additions are the next
                      implementation stage.
                    </small>
                  </div>
                )}

                {courseSection !== 'overview' && (
                  <button
                    className="secondary"
                    onClick={() => setCourseSection('overview')}
                  >
                    <ChevronLeft size={17} /> Course overview
                  </button>
                )}
              </>
            )}

            {page === 'Course Workspace' && !selectedCourse && (
              <div className="notice">
                Course not found. Return to My Courses and select a course.
              </div>
            )}

            {/* OTHER WORKSPACE PAGES */}
            {page === 'Settings' && (
              <div className="settings-stack">
                <section className="authcard glass-hover settings-card">
                  <div className="settings-card-heading">
                    <div className="authicon"><UserRound /></div>
                    <div><h2>Personal profile</h2><p>Manage the name shown in your StudyMate account.</p></div>
                  </div>
                  <label className="settings-label" htmlFor="profile-display-name">Display name</label>
                  <input id="profile-display-name" className="settings-input" value={profileName} onChange={event => setProfileName(event.target.value)} placeholder="Enter your name" maxLength={80} />
                  <label className="settings-label" htmlFor="profile-email">Account email</label>
                  <div className="settings-readonly" id="profile-email"><Mail size={16} /> {userEmail || 'Email unavailable'}</div>
                  <button className="primary settings-save" type="button" onClick={saveProfile} disabled={profileSaving}>
                    <Save size={16} /> {profileSaving ? 'Saving…' : 'Save profile'}
                  </button>
                  {profileMessage && <p className="settings-feedback" role="status">{profileMessage}</p>}
                </section>
                <section className="authcard glass-hover settings-card">
                  <div className="settings-card-heading">
                    <div className="authicon"><ShieldCheck /></div>
                    <div><h2>Security</h2><p>Change your StudyMate account password.</p></div>
                  </div>
                  <label className="settings-label" htmlFor="new-account-password">New password</label>
                  <input id="new-account-password" className="settings-input" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="At least 8 characters" />
                  <button className="secondary settings-save" type="button" onClick={updatePassword} disabled={passwordSaving || !newPassword}>
                    {passwordSaving ? 'Updating…' : 'Update password'}
                  </button>
                  {passwordMessage && <p className="settings-feedback" role="status">{passwordMessage}</p>}
                </section>
                <section className="authcard glass-hover settings-card settings-signout">
                  <div><h2>Sign out</h2><p>End this session on this device.</p></div>
                  <button className="secondary" type="button" onClick={signOut}>Sign out</button>
                </section>
              </div>
            )}

            {page === 'Assignments' && (
              <>
                <div className="sectionhead">
                  <div><h2>Your assignments</h2><p>Deadlines and progress saved to your StudyMate account.</p></div>
                  <span className="pill">{allAssignments.length} total</span>
                </div>
                {workspaceLoading && <div className="notice"><RefreshCw size={17} /> Loading assignments…</div>}
                {workspaceError && <div className="notice">{workspaceError}</div>}
                {!workspaceLoading && !workspaceError && allAssignments.length === 0 && (
                  <div className="authcard glass-hover"><div className="authicon"><CalendarDays /></div><h2>No assignments yet</h2><p>Assignments will appear here after they are synced from your Moodle courses.</p></div>
                )}
                <div className="gridcards">
                  {allAssignments.map(item => (
                    <article className="tile glass-hover" key={item.id}>
                      <div className="tileicon"><CalendarDays /></div>
                      <h3>{item.title}</h3>
                      <p>{item.courses?.title || 'Course'}{item.description ? ` · ${item.description}` : ''}</p>
                      <small className="muted">Due: {formatDate(item.due_at)}</small>
                      <label className="settings-label" htmlFor={`assignment-${item.id}`}>Progress</label>
                      <select id={`assignment-${item.id}`} className="settings-input assignment-status" value={item.status || 'not_started'} onChange={event => updateAssignmentStatus(item.id, event.target.value)}>
                        <option value="not_started">Not started</option>
                        <option value="in_progress">In progress</option>
                        <option value="submitted">Submitted</option>
                        <option value="completed">Completed</option>
                      </select>
                    </article>
                  ))}
                </div>
              </>
            )}

            {page === 'Lecture Library' && (
              <>
                <div className="sectionhead">
                  <div><h2>Your lecture materials</h2><p>Resources organised by the course they belong to.</p></div>
                  <span className="pill">{libraryMaterials.length} materials</span>
                </div>
                {workspaceLoading && <div className="notice"><RefreshCw size={17} /> Loading lecture materials…</div>}
                {workspaceError && <div className="notice">{workspaceError}</div>}
                {!workspaceLoading && !workspaceError && libraryMaterials.length === 0 && (
                  <div className="authcard glass-hover"><div className="authicon"><Library /></div><h2>Your library is ready</h2><p>Lecture files and resources will appear here when Moodle course materials are synced.</p></div>
                )}
                <div className="gridcards">
                  {libraryMaterials.map(item => {
                    const resourceUrl = safeMoodleResourceUrl(item.source_url);
                    return (
                      <article className="tile glass-hover" key={item.id}>
                        <div className="tileicon"><FileText /></div>
                        <h3>{item.title}</h3>
                        <p>{item.courses?.title || 'Course'} · {item.week_label || item.material_type || 'Learning material'}</p>
                        {item.content_text && <small className="muted">{item.content_text.slice(0, 220)}{item.content_text.length > 220 ? '…' : ''}</small>}
                        {resourceUrl && <a className="material-link" href={resourceUrl} target="_blank" rel="noopener noreferrer">Open Moodle resource ↗</a>}
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {page === 'Study Room' && (
              <div className="authcard glass-hover">
                <div className="authicon"><Sparkles /></div>
                <h2>Your study room is being prepared</h2>
                <p>AI explanations, summaries and revision tools will be enabled once the StudyMate AI service is connected. Your course content will remain private.</p>
              </div>
            )}

            <footer>
              StudyMate AI <span>•</span> Built for focused learning
            </footer>

          </div>
        </section>
      </main>

      {/* MOBILE LIQUID GLASS NAVIGATION */}
      <nav
        className="mobile-nav liquid-nav"
        onTouchStart={handleNavTouch}
        onTouchMove={handleNavTouch}
      >
        <span
          className="nav-glider"
          style={{ left: `${mobileIndex * 20}%` }}
        />

        {mobileNav.map(item => (
          <button
            key={item.name}
            onClick={() => navigate(item.name)}
            className={page === item.name ? 'selected' : ''}
            aria-current={page === item.name ? 'page' : undefined}
          >
            <item.icon size={19} />
            <small>
              {item.name === 'My Courses'
                ? 'Courses'
                : item.name === 'Lecture Library'
                ? 'Library'
                : item.name === 'Study Room'
                ? 'Study'
                : item.name}
            </small>
          </button>
        ))}
      </nav>

    </div>
  );
}
