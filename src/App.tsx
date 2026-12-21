import { useState } from 'react';
import { BookOpen, CalendarDays, FileText, GraduationCap, Home, Library, LogIn, Moon, Plus, Search, Settings, Sparkles, Sun, WifiOff } from 'lucide-react';
import { supabase } from './supabase';

type Page = 'Home'|'My Courses'|'Assignments'|'Lecture Library'|'Study Room'|'Settings';
const nav = [{name:'Home',icon:Home},{name:'My Courses',icon:GraduationCap},{name:'Assignments',icon:CalendarDays},{name:'Lecture Library',icon:Library},{name:'Study Room',icon:Sparkles},{name:'Settings',icon:Settings}] as const;

export default function App() {
 const [page,setPage]=useState<Page>('Home'); const [dark,setDark]=useState(false);
 const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [message,setMessage]=useState('');
 const [session,setSession]=useState(false);
 async function auth(mode:'in'|'up') {
   if(!supabase){setMessage('Add your Supabase URL and publishable key in the .env file first.');return;}
   const result=mode==='in'?await supabase.auth.signInWithPassword({email,password}):await supabase.auth.signUp({email,password});
   setMessage(result.error?.message ?? (mode==='up'?'Account created. Check your email if confirmation is enabled.':'Signed in.'));
   if(result.data.session) setSession(true);
 }
 return <div className={dark?'app dark':'app'}>
  <aside className="sidebar"><div className="brand"><div className="brandmark"><GraduationCap/></div><div><b>StudyMate AI</b><small>Your learning space</small></div></div>
   <div className="navlabel">WORKSPACE</div>{nav.map(n=><button key={n.name} className={page===n.name?'navitem active':'navitem'} onClick={()=>setPage(n.name)}><n.icon size={18}/>{n.name}</button>)}
   <div className="sidebottom"><span className="statusdot"/> Moodle not connected <small>Connect after account setup</small></div>
  </aside>
  <main className="main"><header><div className="mobilebrand"><GraduationCap/> StudyMate AI</div><div className="search"><Search size={17}/><span>Search courses, notes and materials</span></div><button className="iconbtn" onClick={()=>setDark(!dark)} aria-label="Toggle theme">{dark?<Sun/>:<Moon/>}</button><button className="profile">S</button></header>
   <section className="content"><div className="eyebrow">STUDY SMARTER</div><h1>{page==='Home'?'Your learning, in one place':page}</h1><p className="sub">{page==='Home'?'A calmer, more organised way to stay on top of your studies.':'Your StudyMate workspace.'}</p>
   {!session && <div className="authcard"><div className="authicon"><LogIn/></div><h2>Welcome to StudyMate AI</h2><p>Sign in or create your student account to get started.</p><input value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address" type="email"/><input value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password" type="password"/><div className="authactions"><button className="primary" onClick={()=>auth('in')}>Sign in</button><button className="secondary" onClick={()=>auth('up')}>Create account</button></div>{message&&<small className="message">{message}</small>}<small className="muted">Supabase connection: {supabase?'configured':'waiting for environment settings'}</small></div>}
   {session && <div className="notice"><span className="statusdot"/> Signed in. Your personal workspace is ready to configure.</div>}
   <div className="gridcards"><article className="tile"><div className="tileicon"><GraduationCap/></div><h3>My Courses</h3><p>Your enrolled Moodle courses will appear here after secure connection.</p><button onClick={()=>setPage('My Courses')}>Open courses <span>→</span></button></article>
   <article className="tile"><div className="tileicon"><CalendarDays/></div><h3>Assignments</h3><p>Keep track of due dates, progress and study priorities.</p><button onClick={()=>setPage('Assignments')}>View assignments <span>→</span></button></article>
   <article className="tile"><div className="tileicon"><BookOpen/></div><h3>Master Notes</h3><p>One continuous, editable notes document for each course.</p><button onClick={()=>setPage('My Courses')}>Explore notes <span>→</span></button></article>
   <article className="tile"><div className="tileicon"><Sparkles/></div><h3>AI Study Room</h3><p>Summaries, explanations and revision quizzes grounded in your materials.</p><button onClick={()=>setPage('Study Room')}>Open study room <span>→</span></button></article></div>
   <div className="connect"><div><div className="connecttitle"><WifiOff size={18}/> Moodle connection</div><p>Zikura Moodle is not connected yet. No courses or assignments are being shown as real data.</p></div><span className="pill">Not connected</span></div>
   <div className="sectionhead"><div><h2>{page==='My Courses'?'Course workspace':page==='Assignments'?'Assignment centre':page==='Lecture Library'?'Lecture library':page==='Study Room'?'AI study room':page==='Settings'?'Account settings':'Your workspace'}</h2><p>Choose a section to continue building your study space.</p></div><button className="secondary" onClick={()=>setPage('My Courses')}><Plus size={16}/> Course sections</button></div>
   <div className="sectiongrid"><button onClick={()=>setPage('Assignments')}><CalendarDays/>Assignments<small>Deadlines and status</small></button><button onClick={()=>setPage('Lecture Library')}><Library/>Tutorials & materials<small>Resources and weekly topics</small></button><button onClick={()=>setPage('My Courses')}><FileText/>Notes<small>Continuous Master Notes</small></button></div>
   <footer>StudyMate AI <span>•</span> Built for focused learning</footer>
   </section>
  </main>
  <nav className="mobile-nav">{nav.slice(0,5).map(n=><button key={n.name} onClick={()=>setPage(n.name)} className={page===n.name?'selected':''}><n.icon size={19}/><small>{n.name==='My Courses'?'Courses':n.name==='Lecture Library'?'Library':n.name==='Study Room'?'Study':n.name}</small></button>)}</nav>
 </div>
}
