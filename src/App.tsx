
import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  FileText,
  GraduationCap,
  Home,
  Library,
  LogIn,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  WifiOff,
  ChevronLeft
} from 'lucide-react';

import { supabase } from './supabase';

type Page =
  | 'Home'
  | 'My Courses'
  | 'Assignments'
  | 'Lecture Library'
  | 'Study Room'
  | 'Settings';

const nav = [
  { name: 'Home', icon: Home },
  { name: 'My Courses', icon: GraduationCap },
  { name: 'Assignments', icon: CalendarDays },
  { name: 'Lecture Library', icon: Library },
  { name: 'Study Room', icon: Sparkles },
  { name: 'Settings', icon: Settings }
] as const;

const mobileNav = nav.slice(0, 5);

function isValidPage(value: unknown): value is Page {
  return (
    typeof value === 'string' &&
    nav.some(item => item.name === value)
  );
}

export default function App() {
  const [page, setPage] = useState<Page>('Home');
  const [dark, setDark] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState(false);
  const [loading, setLoading] = useState(false);

  const mobileIndex = Math.max(
    0,
    mobileNav.findIndex(item => item.name === page)
  );

  // Browser navigation
  useEffect(() => {
    const currentPage = window.history.state?.studyMatePage;

    if (!isValidPage(currentPage)) {
      window.history.replaceState(
        { ...window.history.state, studyMatePage: 'Home' },
        '',
        window.location.href
      );
    } else {
      setPage(currentPage);
    }

    const handlePopState = (event: PopStateEvent) => {
      const previousPage = event.state?.studyMatePage;

      setPage(
        isValidPage(previousPage)
          ? previousPage
          : 'Home'
      );
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Navigate between sections
  function navigate(nextPage: Page) {
    if (nextPage === page) return;

    window.history.pushState(
      { ...window.history.state, studyMatePage: nextPage },
      '',
      window.location.href
    );

    setPage(nextPage);
  }

  // Back navigation
  function goBack() {
    if (page !== 'Home') {
      window.history.back();
    }
  }

  // Supabase authentication
  async function auth(mode: 'in' | 'up') {
    if (!supabase) {
      setMessage(
        'Add your Supabase URL and publishable key in the environment settings first.'
      );
      return;
    }

    if (!email || !password) {
      setMessage('Please enter your email address and password.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const result =
        mode === 'in'
          ? await supabase.auth.signInWithPassword({
              email,
              password
            })
          : await supabase.auth.signUp({
              email,
              password
            });

      setMessage(
        result.error?.message ??
        (mode === 'up'
          ? 'Account created. Check your email if confirmation is enabled.'
          : 'Signed in.')
      );

      if (result.data.session) {
        setSession(true);
      }
    } catch {
      setMessage('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Mobile navigation touch support
  function handleNavTouch(event: React.TouchEvent<HTMLElement>) {
    const touch = event.touches[0];
    const rect = event.currentTarget.getBoundingClientRect();

    if (!touch || rect.width === 0) return;

    const index = Math.max(
      0,
      Math.min(
        4,
        Math.floor(
          ((touch.clientX - rect.left) / rect.width) * 5
        )
      )
    );

    navigate(mobileNav[index].name);
  }

  return (
    <div className={dark ? 'app dark' : 'app'}>

      {/* DESKTOP SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brandmark">
            <GraduationCap />
          </div>

          <div>
            <b>StudyMate AI</b>
            <small>Your learning space</small>
          </div>
        </div>

        <div className="navlabel">WORKSPACE</div>

        {nav.map(item => (
          <button
            key={item.name}
            className={
              page === item.name
                ? 'navitem active'
                : 'navitem'
            }
            onClick={() => navigate(item.name)}
          >
            <item.icon size={18} />
            {item.name}
          </button>
        ))}

        <div className="sidebottom">
          <span className="statusdot" />
          Moodle not connected
          <small>Connect after account setup</small>
        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="main">

        <header>

          <div className="mobilebrand">
            <GraduationCap />
            StudyMate AI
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

          <button className="profile">S</button>

        </header>

        <section className="content" key={page}>

          <div className="page-motion">

            {/* ICON-ONLY IOS STYLE BACK BUTTON */}
            {page !== 'Home' && (
              <div className="back-row">
                <button
                  className="glass-back"
                  onClick={goBack}
                  aria-label="Go back"
                  title="Go back"
                >
                  <ChevronLeft
                    size={25}
                    strokeWidth={2}
                  />
                </button>
              </div>
            )}

            <div className="eyebrow">
              STUDY SMARTER
            </div>

            <h1>
              {page === 'Home'
                ? 'Your learning, in one place'
                : page}
            </h1>

            <p className="sub">
              {page === 'Home'
                ? 'A calmer, more organised way to stay on top of your studies.'
                : 'Your StudyMate workspace.'}
            </p>

            {/* AUTHENTICATION */}
            {!session && (
              <div className="authcard glass-hover">

                <div className="authicon">
                  <LogIn />
                </div>

                <h2>Welcome to StudyMate AI</h2>

                <p>
                  Sign in or create your student account to get started.
                </p>

                <input
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="Email address"
                  type="email"
                  autoComplete="email"
                />

                <input
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  placeholder="Password"
                  type="password"
                  autoComplete="current-password"
                />

                <div className="authactions">

                  <button
                    className="primary"
                    onClick={() => auth('in')}
                    disabled={loading}
                  >
                    {loading ? 'Please wait…' : 'Sign in'}
                  </button>

                  <button
                    className="secondary"
                    onClick={() => auth('up')}
                    disabled={loading}
                  >
                    Create account
                  </button>

                </div>

                {message && (
                  <small className="message">
                    {message}
                  </small>
                )}

                <small className="muted">
                  Supabase connection: {
                    supabase
                      ? 'configured'
                      : 'waiting for environment settings'
                  }
                </small>

              </div>
            )}

            {session && (
              <div className="notice">
                <span className="statusdot" />
                Signed in. Your personal workspace is ready to configure.
              </div>
            )}

            {/* DASHBOARD CARDS */}
            <div className="gridcards">

              <article className="tile glass-hover">
                <div className="tileicon">
                  <GraduationCap />
                </div>

                <h3>My Courses</h3>

                <p>
                  Your enrolled Moodle courses will appear here after secure connection.
                </p>

                <button onClick={() => navigate('My Courses')}>
                  Open courses <span>→</span>
                </button>
              </article>

              <article className="tile glass-hover">
                <div className="tileicon">
                  <CalendarDays />
                </div>

                <h3>Assignments</h3>

                <p>
                  Keep track of due dates, progress and study priorities.
                </p>

                <button onClick={() => navigate('Assignments')}>
                  View assignments <span>→</span>
                </button>
              </article>

              <article className="tile glass-hover">
                <div className="tileicon">
                  <BookOpen />
                </div>

                <h3>Master Notes</h3>

                <p>
                  One continuous, editable notes document for each course.
                </p>

                <button onClick={() => navigate('My Courses')}>
                  Explore notes <span>→</span>
                </button>
              </article>

              <article className="tile glass-hover">
                <div className="tileicon">
                  <Sparkles />
                </div>

                <h3>AI Study Room</h3>

                <p>
                  Summaries, explanations and revision quizzes grounded in your materials.
                </p>

                <button onClick={() => navigate('Study Room')}>
                  Open study room <span>→</span>
                </button>
              </article>

            </div>

            {/* MOODLE CONNECTION */}
            <div className="connect glass-hover">

              <div>
                <div className="connecttitle">
                  <WifiOff size={18} />
                  Moodle connection
                </div>

                <p>
                  Zikura Moodle is not connected yet.
                  No courses or assignments are being shown as real data.
                </p>
              </div>

              <span className="pill">
                Not connected
              </span>

            </div>

            {/* WORKSPACE SECTIONS */}
            <div className="sectionhead">

              <div>
                <h2>
                  {page === 'My Courses'
                    ? 'Course workspace'
                    : page === 'Assignments'
                    ? 'Assignment centre'
                    : page === 'Lecture Library'
                    ? 'Lecture library'
                    : page === 'Study Room'
                    ? 'AI study room'
                    : page === 'Settings'
                    ? 'Account settings'
                    : 'Your workspace'}
                </h2>

                <p>
                  Choose a section to continue building your study space.
                </p>
              </div>

              <button
                className="secondary"
                onClick={() => navigate('My Courses')}
              >
                <Plus size={16} />
                Course sections
              </button>

            </div>

            <div className="sectiongrid">

              <button onClick={() => navigate('Assignments')}>
                <CalendarDays />
                Assignments
                <small>Deadlines and status</small>
              </button>

              <button onClick={() => navigate('Lecture Library')}>
                <Library />
                Tutorials & materials
                <small>Resources and weekly topics</small>
              </button>

              <button onClick={() => navigate('My Courses')}>
                <FileText />
                Notes
                <small>Continuous Master Notes</small>
              </button>

            </div>

            <footer>
              StudyMate AI <span>•</span> Built for focused learning
            </footer>

          </div>

        </section>

      </main>

      {/* FLOATING LIQUID GLASS NAVIGATION */}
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
            className={
              page === item.name ? 'selected' : ''
            }
            aria-current={
              page === item.name ? 'page' : undefined
            }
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
