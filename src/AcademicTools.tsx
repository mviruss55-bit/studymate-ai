import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MOTION_TRANSITIONS, useStaggeredEntrance } from './animations/motion-system';
import {
  BookOpen, Brain, CalendarClock, Check, ChevronRight, CircleHelp, FileSearch,
  FileText, Headphones, LoaderCircle, Mic, MicOff, PenLine, Play, Search,
  Sparkles, Volume2, WandSparkles, X
} from 'lucide-react';
import { supabaseUrl, supabaseAnonKey } from './supabase';
import './AcademicTools.css';

type Course = { id: string; title: string; course_code: string | null };
type Assignment = {
  id: string; course_id: string; title: string; description?: string | null;
  due_at: string | null; status: string;
};
type Material = { id: string; course_id: string; title: string; material_type?: string | null; week_label?: string | null };
type Source = {
  id: string; courseId: string; courseTitle: string; courseCode: string | null;
  sourceTitle: string; materialType: string; weekLabel: string | null;
  chunkIndex: number; chunkCount: number; excerpt: string; sourceRef?: string;
};
type QuizQuestion = {
  type: 'multiple_choice' | 'true_false' | 'short_answer';
  question: string; options: string[]; correctAnswer: string;
  explanation: string; topic: string; sourceIds: string[];
};
type QuizAttempt = {
  id: string; courseId: string; courseTitle: string; score: number; total: number;
  completedAt: string; topicResults: { topic: string; correct: number; total: number }[];
  weakTopics: string[];
};
type StudySession = {
  id: string; assignmentId: string; itemType: 'assignment' | 'exam'; courseId: string; title: string;
  courseTitle: string; plannedDate: string; minutes: number;
};
type ExamDeadline = { id: string; courseId: string; title: string; date: string };

type Props = {
  courses: Course[];
  materials: Material[];
  assignments: Assignment[];
  clientId: string;
  selectedCourseId: string;
  onOpenSource: (materialId: string) => void;
};

type ToolName = 'companion' | 'quiz' | 'planner' | 'writing';
type TabName = 'companion' | 'quiz' | 'planner' | 'writing' | 'performance' | 'search' | 'voice';

const tabs: { id: TabName; label: string; icon: React.ElementType }[] = [
  { id: 'companion', label: 'Lecture Companion', icon: Brain },
  { id: 'quiz', label: 'Adaptive Quiz', icon: Sparkles },
  { id: 'planner', label: 'Study Planner', icon: CalendarClock },
  { id: 'writing', label: 'Writing Studio', icon: PenLine },
  { id: 'performance', label: 'Performance', icon: Play },
  { id: 'search', label: 'Lecture Search', icon: FileSearch },
  { id: 'voice', label: 'Voice Study', icon: Headphones },
];

function localDateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}
function dateLabel(value: string) {
  const date = new Date(value + 'T12:00:00');
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
function wordCount(value: string) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}
function safeText(value: unknown, max = 12000) {
  return String(value ?? '').slice(0, max);
}
function normaliseAnswer(value: string) {
  return value.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
}

export default function AcademicTools({
  courses, materials, assignments, clientId, selectedCourseId, onOpenSource
}: Props) {
  const [activeTab, setActiveTab] = useState<TabName>('companion');
  const toolsMotionRef = useRef<HTMLElement | null>(null);
  const [courseId, setCourseId] = useState(selectedCourseId || courses[0]?.id || '');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [companionQuestion, setCompanionQuestion] = useState('');
  const [companionAnswer, setCompanionAnswer] = useState('');
  const [companionSources, setCompanionSources] = useState<Source[]>([]);
  const [companionHistory, setCompanionHistory] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizSources, setQuizSources] = useState<Source[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [quizShortAnswers, setQuizShortAnswers] = useState<Record<number, string>>({});
  const [quizShortAnswerReviews, setQuizShortAnswerReviews] = useState<Record<number, { score: number; feedback: string }>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [quizSummary, setQuizSummary] = useState<{ score: number; total: number; weakTopics: string[] } | null>(null);
  const [plannerHours, setPlannerHours] = useState(2);
  const [availableDays, setAvailableDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [completedSessions, setCompletedSessions] = useState<string[]>([]);
  const [examDeadlines, setExamDeadlines] = useState<ExamDeadline[]>([]);
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState('');
  const [writingType, setWritingType] = useState('written report');
  const [writingDraft, setWritingDraft] = useState('');
  const [writingBrief, setWritingBrief] = useState('');
  const [writingRubric, setWritingRubric] = useState('');
  const [writingReview, setWritingReview] = useState<any>(null);
  const [savedDraft, setSavedDraft] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Source[]>([]);
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceMode, setVoiceMode] = useState<'question' | 'explanation'>('question');
  const [voiceTopic, setVoiceTopic] = useState('');
  const [voiceAnswer, setVoiceAnswer] = useState('');
  const [voiceReview, setVoiceReview] = useState<any>(null);
  const [voiceSources, setVoiceSources] = useState<Source[]>([]);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);

  const selectedCourse = courses.find(course => course.id === courseId) || null;
  const courseAssignments = useMemo(
    () => assignments.filter(item => item.course_id === courseId),
    [assignments, courseId]
  );
  const courseMaterials = useMemo(
    () => materials.filter(item => item.course_id === courseId),
    [materials, courseId]
  );

  const requestTool = useCallback(async (payload: Record<string, unknown>) => {
    if (!supabaseUrl || !supabaseAnonKey) throw new Error('StudyMate is not connected to its secure backend.');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(supabaseUrl + '/functions/v1/studymate-academic-tools', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: 'Bearer ' + supabaseAnonKey,
        },
        body: JSON.stringify({ ...payload, clientId }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.error) throw new Error(data?.error || 'StudyMate could not complete this request.');
      return data;
    } catch (error) {
      if (controller.signal.aborted) throw new Error('This request took too long. Try a shorter question or a smaller document topic.');
      throw error;
    } finally {
      window.clearTimeout(timeout);
    }
  }, [clientId]);

  const persist = useCallback(async (toolKey: ToolName, payload: unknown) => {
    setSaving(true);
    try {
      await requestTool({ action: 'save_state', toolKey, scopeKey: courseId || 'global', payload });
      setNotice('Saved to this browser profile.');
    } finally {
      setSaving(false);
    }
  }, [requestTool, courseId]);

  useEffect(() => {
    if (selectedCourseId && courses.some(course => course.id === selectedCourseId)) setCourseId(selectedCourseId);
  }, [selectedCourseId, courses]);

  useEffect(() => {
    if (!clientId || !courseId) return;
    let active = true;
    setCompanionHistory([]); setQuizAttempts([]); setCompletedSessions([]); setExamDeadlines([]);
    setWritingDraft(''); setWritingBrief(''); setWritingRubric(''); setWritingReview(null);
    setPlannerHours(2); setAvailableDays([1, 2, 3, 4, 5]);
    setLoading(true);
    Promise.all(
      (['companion', 'quiz', 'planner', 'writing'] as ToolName[]).map(async toolKey => {
        try {
          const result = await requestTool({ action: 'load_state', toolKey, scopeKey: courseId });
          return { toolKey, payload: result.payload || {} };
        } catch {
          return { toolKey, payload: {} };
        }
      })
    ).then(items => {
      if (!active) return;
      for (const item of items) {
        const value = item.payload || {};
        if (item.toolKey === 'companion') setCompanionHistory(Array.isArray(value.history) ? value.history.slice(-20) : []);
        if (item.toolKey === 'quiz') setQuizAttempts(Array.isArray(value.attempts) ? value.attempts : []);
        if (item.toolKey === 'planner') {
          setPlannerHours(Math.min(8, Math.max(0.5, Number(value.hoursPerDay) || 2)));
          setAvailableDays(Array.isArray(value.availableDays) && value.availableDays.length ? value.availableDays.filter((day: number) => Number.isInteger(day) && day >= 1 && day <= 7) : [1, 2, 3, 4, 5]);
          setCompletedSessions(Array.isArray(value.completedSessions) ? value.completedSessions : []);
          setExamDeadlines(Array.isArray(value.examDeadlines) ? value.examDeadlines : []);
        }
        if (item.toolKey === 'writing') {
          setWritingDraft(safeText(value.draft, 30000));
          setWritingBrief(safeText(value.brief, 8000));
          setWritingRubric(safeText(value.rubric, 8000));
          setWritingType(safeText(value.writingType || 'written report', 60));
          setWritingReview(value.review || null);
        }
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [clientId, courseId, requestTool]);

  useEffect(() => {
    const win = window as any;
    setVoiceSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  const attemptWeakTopics = useMemo(() => {
    const totals = new Map<string, { correct: number; total: number }>();
    for (const attempt of quizAttempts.filter(item => item.courseId === courseId).slice(-10)) {
      for (const item of attempt.topicResults || []) {
        const current = totals.get(item.topic) || { correct: 0, total: 0 };
        current.correct += item.correct;
        current.total += item.total;
        totals.set(item.topic, current);
      }
    }
    return [...totals.entries()]
      .filter(([, value]) => value.total > 0 && value.correct / value.total < 0.7)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)
      .slice(0, 6).map(([topic]) => topic);
  }, [quizAttempts, courseId]);

  const studySessions = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const capacity = Math.max(30, Math.round(plannerHours * 60));
    const occupied = new Map<string, number>();
    const sessions: StudySession[] = [];
    const deadlines = [
      ...courseAssignments.filter(item => item.due_at && !['submitted', 'completed'].includes(String(item.status).toLowerCase()))
        .map(item => ({ id: item.id, courseId: item.course_id, title: item.title, dueDate: new Date(item.due_at as string), itemType: 'assignment' as const })),
      ...examDeadlines.filter(item => item.courseId === courseId)
        .map(item => ({ id: 'exam-' + item.id, courseId: item.courseId, title: item.title, dueDate: new Date(item.date + 'T12:00:00'), itemType: 'exam' as const })),
    ].filter(item => !Number.isNaN(item.dueDate.getTime())).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());

    for (const deadline of deadlines) {
      const due = new Date(deadline.dueDate);
      due.setHours(0, 0, 0, 0);
      const dueKey = localDateKey(due);
      let sessionsAdded = 0;
      for (const offset of [7, 4, 2, 1, 0]) {
        const day = new Date(due);
        day.setDate(day.getDate() - offset);
        if (day < today) continue;
        const key = localDateKey(day);
        const weekday = day.getDay();
        const weekdayNumber = weekday === 0 ? 7 : weekday;
        if (!availableDays.includes(weekdayNumber)) continue;
        const used = occupied.get(key) || 0;
        const remaining = capacity - used;
        if (remaining < 25) continue;
        const minutes = Math.min(45, remaining);
        sessions.push({ id: deadline.id + ':' + key, assignmentId: deadline.id, itemType: deadline.itemType,
          courseId: deadline.courseId, title: deadline.title, courseTitle: selectedCourse?.title || 'Course',
          plannedDate: key, minutes });
        occupied.set(key, used + minutes);
        sessionsAdded++;
        if (sessionsAdded >= 3) break;
      }
      if (!sessionsAdded && dueKey <= localDateKey(today)) {
        const key = localDateKey(today), used = occupied.get(key) || 0;
        if (capacity - used >= 25) {
          const minutes = Math.min(45, capacity - used);
          sessions.push({ id: deadline.id + ':' + key, assignmentId: deadline.id, itemType: deadline.itemType,
            courseId: deadline.courseId, title: deadline.title, courseTitle: selectedCourse?.title || 'Course',
            plannedDate: key, minutes });
          occupied.set(key, used + minutes);
        }
      }
    }
    return sessions.sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
  }, [courseAssignments, examDeadlines, courseId, plannerHours, availableDays, selectedCourse?.title]);

  const performance = useMemo(() => {
    const attempts = quizAttempts.filter(item => item.courseId === courseId);
    const questions = attempts.reduce((sum, item) => sum + item.total, 0);
    const correct = attempts.reduce((sum, item) => sum + item.score, 0);
    const accuracy = questions ? Math.round(correct / questions * 100) : null;
    const finishedAssignments = courseAssignments.filter(item => ['submitted', 'completed'].includes(String(item.status).toLowerCase())).length;
    const assignmentProgress = courseAssignments.length ? Math.round(finishedAssignments / courseAssignments.length * 100) : null;
    const topics = new Map<string, { correct: number; total: number }>();
    attempts.forEach(attempt => (attempt.topicResults || []).forEach(topic => {
      const current = topics.get(topic.topic) || { correct: 0, total: 0 };
      current.correct += topic.correct; current.total += topic.total; topics.set(topic.topic, current);
    }));
    const weakest = [...topics.entries()].filter(([, v]) => v.total > 0)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total).slice(0, 5);
    return { attempts: attempts.length, questions, accuracy, assignmentProgress, finishedAssignments, weakest };
  }, [quizAttempts, courseId, courseAssignments]);

  async function askCompanion(event?: React.FormEvent) {
    event?.preventDefault();
    const question = companionQuestion.trim();
    if (!question || !selectedCourse) return;
    setLoading(true); setNotice('');
    setCompanionHistory(current => [...current, { role: 'user' as const, text: question }].slice(-20));
    setCompanionQuestion('');
    try {
      const result = await requestTool({ action: 'lecture_question', courseId, question });
      const answer = safeText(result.answer, 10000);
      const sources: Source[] = Array.isArray(result.sources) ? result.sources : [];
      setCompanionAnswer(answer); setCompanionSources(sources);
      const nextHistory = [...companionHistory, { role: 'user' as const, text: question }, { role: 'assistant' as const, text: answer }].slice(-20);
      setCompanionHistory(nextHistory);
      await persist('companion', { history: nextHistory });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The Lecture Companion is unavailable.');
    } finally { setLoading(false); }
  }

  async function generateQuiz() {
    if (!selectedCourse) return;
    setLoading(true); setNotice('Building a quiz from your indexed lecturer materials…');
    setQuizQuestions([]); setQuizSources([]); setQuizAnswers({}); setQuizShortAnswers({}); setQuizShortAnswerReviews({}); setQuizSubmitted(false); setQuizSummary(null);
    try {
      const result = await requestTool({
        action: 'generate_quiz', courseId, questionCount: 10,
        weakTopics: attemptWeakTopics,
      });
      const nextQuestions: QuizQuestion[] = Array.isArray(result.questions) ? result.questions : [];
      if (!nextQuestions.length) throw new Error('No quiz questions could be generated from the available lecture content.');
      setQuizQuestions(nextQuestions); setQuizSources(Array.isArray(result.sources) ? result.sources : []); setNotice('Quiz ready. Questions are based on the course source material.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The quiz could not be generated.');
    } finally { setLoading(false); }
  }

  async function finishQuiz() {
    if (!quizQuestions.length || quizSubmitted || !selectedCourse) return;
    setLoading(true); setNotice('');
    let shortReviews: Record<number, { score: number; feedback: string }> = {};
    const shortAnswers = quizQuestions.map((question, index) => ({
      index, question: question.question, modelAnswer: question.correctAnswer,
      studentAnswer: quizShortAnswers[index] || '', topic: question.topic || 'General understanding',
      sourceIds: question.sourceIds || [],
    })).filter(item => item.studentAnswer.trim());
    try {
      if (shortAnswers.length) {
        const result = await requestTool({ action: 'grade_short_answers', courseId, answers: shortAnswers });
        shortReviews = Object.fromEntries((Array.isArray(result.results) ? result.results : []).map((item: any) => [
          Number(item.index), { score: Math.max(0, Math.min(1, Number(item.score) || 0)), feedback: safeText(item.feedback, 900) },
        ]));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Short answers could not be assessed. Your quiz has not been submitted.');
      setLoading(false);
      return;
    }
    const topicMap = new Map<string, { correct: number; total: number }>();
    let score = 0;
    quizQuestions.forEach((question, index) => {
      const correct = question.type === 'short_answer'
        ? (shortReviews[index]?.score || 0) >= 0.65
        : normaliseAnswer(quizAnswers[index] || '') === normaliseAnswer(question.correctAnswer || '');
      if (correct) score++;
      const topic = question.topic || 'General understanding';
      const bucket = topicMap.get(topic) || { correct: 0, total: 0 };
      bucket.total++; if (correct) bucket.correct++;
      topicMap.set(topic, bucket);
    });
    const weakTopics = [...topicMap.entries()].filter(([, value]) => value.correct / value.total < 0.7).map(([topic]) => topic);
    const attempt: QuizAttempt = {
      id: crypto.randomUUID(), courseId, courseTitle: selectedCourse.title,
      score, total: quizQuestions.length, completedAt: new Date().toISOString(),
      topicResults: [...topicMap.entries()].map(([topic, value]) => ({ topic, ...value })), weakTopics,
    };
    const nextAttempts = [...quizAttempts, attempt].slice(-100);
    setQuizShortAnswerReviews(shortReviews);
    setQuizSubmitted(true); setQuizSummary({ score, total: quizQuestions.length, weakTopics });
    setQuizAttempts(nextAttempts);
    try { await persist('quiz', { attempts: nextAttempts }); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Your result could not be saved.'); }
    finally { setLoading(false); }
  }

  async function addExamDeadline(event: React.FormEvent) {
    event.preventDefault();
    if (!examTitle.trim() || !examDate || !selectedCourse) return;
    const next = [...examDeadlines.filter(item => item.courseId !== courseId || item.title !== examTitle.trim()), {
      id: crypto.randomUUID(), courseId, title: examTitle.trim().slice(0, 120), date: examDate,
    }];
    setExamDeadlines(next); setExamTitle(''); setExamDate('');
    try { await persist('planner', { hoursPerDay: plannerHours, daysPerWeek: availableDays.length, availableDays, completedSessions, examDeadlines: next }); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'The exam date could not be saved.'); }
  }
  async function savePlanner() {
    try { await persist('planner', { hoursPerDay: plannerHours, daysPerWeek: availableDays.length, availableDays, completedSessions, examDeadlines }); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Your planner could not be saved.'); }
  }
  async function saveWriting() {
    try {
      await persist('writing', { draft: writingDraft, brief: writingBrief, rubric: writingRubric, writingType, review: writingReview });
      setSavedDraft(true);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Your draft could not be saved.'); }
  }
  async function reviewWriting() {
    if (!selectedCourse || !writingDraft.trim()) return;
    setLoading(true); setNotice('');
    try {
      const result = await requestTool({
        action: 'review_writing', courseId, writingType,
        draft: writingDraft.slice(0, 24000), assignmentBrief: writingBrief.slice(0, 6000),
        rubric: writingRubric.slice(0, 6000),
      });
      setWritingReview(result.review || null);
      await persist('writing', {
        draft: writingDraft, brief: writingBrief, rubric: writingRubric,
        writingType, review: result.review || null,
      });
      setSavedDraft(true);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'The Writing Studio could not review this draft.'); }
    finally { setLoading(false); }
  }
  async function runSearch(event?: React.FormEvent) {
    event?.preventDefault();
    if (!searchQuery.trim()) return;
    setLoading(true); setNotice('');
    try {
      const result = await requestTool({
        action: 'search_lectures', query: searchQuery.trim(),
        courseIds: courses.map(course => course.id).slice(0, 20),
      });
      setSearchResults(Array.isArray(result.results) ? result.results : []);
      if (!result.results?.length) setNotice('No matching lecture passages were found in the selected course library.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Lecture search failed.'); }
    finally { setLoading(false); }
  }
  async function askVoice() {
    const spokenText = voiceInput.trim();
    if (!spokenText || !selectedCourse) return;
    setLoading(true); setVoiceAnswer(''); setVoiceReview(null); setVoiceSources([]); setNotice('');
    try {
      if (voiceMode === 'question') {
        const result = await requestTool({ action: 'lecture_question', courseId, question: spokenText });
        setVoiceAnswer(safeText(result.answer, 10000));
        setVoiceSources(Array.isArray(result.sources) ? result.sources : []);
      } else {
        const result = await requestTool({ action: 'review_explanation', courseId, topic: voiceTopic, explanation: spokenText });
        setVoiceReview(result.review || null);
        setVoiceSources(Array.isArray(result.sources) ? result.sources : []);
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'The Voice Study Assistant could not complete this session.'); }
    finally { setLoading(false); }
  }
  function startVoiceRecognition() {
    const win = window as any;
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) { setNotice('Speech recognition is not supported in this browser. You can type your question instead.'); return; }
    const recognition = new Recognition();
    recognition.lang = 'en-GB';
    recognition.interimResults = true;
    recognition.continuous = false;
    setVoiceListening(true); setNotice('Listening. Speak clearly, then pause.');
    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      if (transcript) setVoiceInput(transcript.trim());
    };
    recognition.onerror = (event: any) => setNotice(event?.error === 'not-allowed'
      ? 'Microphone access was blocked. Allow microphone access in your browser settings.'
      : 'Speech recognition stopped. You can type your question instead.');
    recognition.onend = () => setVoiceListening(false);
    try { recognition.start(); } catch { setVoiceListening(false); setNotice('The microphone could not be started.'); }
  }
  function speak(text: string) {
    if (!('speechSynthesis' in window)) { setNotice('Text-to-speech is not supported in this browser.'); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-GB';
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  }

  const allQuizAttempts = quizAttempts.filter(item => item.courseId === courseId);
  const quizAverage = allQuizAttempts.length
    ? Math.round(allQuizAttempts.reduce((sum, item) => sum + item.score / Math.max(item.total, 1), 0) / allQuizAttempts.length * 100)
    : null;

  function renderSources(sources: Source[]) {
    if (!sources.length) return null;
    return <div className="at-sources">
      <strong>Lecture sources</strong>
      {sources.map(source => <article key={source.id}>
        <div><b>{source.sourceTitle}</b><small>{source.courseCode || source.courseTitle} · {source.weekLabel || 'Week not labelled'} · source segment {source.chunkIndex + 1} of {source.chunkCount}</small></div>
        <p>{source.excerpt}</p>
        <button type="button" className="at-text-button" onClick={() => onOpenSource(source.id)}>Open original document <ChevronRight size={14} /></button>
      </article>)}
      <small>Segment references point to indexed text ranges; the current index does not store exact PDF page or PowerPoint slide numbers.</small>
    </div>;
  }

  useStaggeredEntrance(
    toolsMotionRef,
    `${activeTab}:${courseId}`,
    '.at-panel,.at-empty,.at-notice,.at-progress',
  );

  return <section ref={toolsMotionRef} className="academic-tools">
    <header className="at-header">
      <div className="at-header-copy"><span className="at-eyebrow">STUDYMATE LEARNING TOOLS</span><h2>Make every study session count</h2><p>Seven connected tools, grounded in your course materials and real deadlines.</p></div>
      <div className="at-header-mark"><Sparkles size={22} /></div>
    </header>

    <label className="at-course-picker">Course context
      <select value={courseId} onChange={event => {
        setCourseId(event.target.value); setCompanionAnswer(''); setCompanionSources([]);
        setQuizQuestions([]); setQuizSubmitted(false); setQuizSummary(null); setSearchResults([]);
        setVoiceAnswer('');
      }}>
        <option value="">Choose a course</option>
        {courses.map(course => <option key={course.id} value={course.id}>{course.course_code ? course.course_code + ' · ' : ''}{course.title}</option>)}
      </select>
    </label>

    <nav className="at-tabs" aria-label="Academic tools">
      {tabs.map(tab => <button key={tab.id} type="button" className={activeTab === tab.id ? 'active' : ''} onClick={() => { setActiveTab(tab.id); setNotice(''); }}>
        {activeTab === tab.id && (
          <motion.span
            layoutId="studymate-academic-tools-active"
            className="at-tab-indicator"
            aria-hidden="true"
            transition={MOTION_TRANSITIONS.spring}
          />
        )}
        <tab.icon size={16} /><span>{tab.label}</span>
      </button>)}
    </nav>

    {notice && <div className="at-notice" role="status">{notice}</div>}
    {(loading || saving) && <div className="at-progress"><LoaderCircle size={15} /> {saving ? 'Saving securely…' : 'Working with your course material…'}</div>}

    {!selectedCourse && activeTab !== 'performance' && activeTab !== 'search' &&
      <div className="at-empty"><BookOpen size={22} /><b>Select a course to use this tool</b><span>StudyMate will only use materials from the selected course.</span></div>}

    {activeTab === 'companion' && selectedCourse && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Ask your lecture material</h3><p>Questions are answered using the selected course's indexed lecturer documents.</p></div><span className="at-count">{courseMaterials.length} uploaded files</span></div>
      <form className="at-question-form" onSubmit={askCompanion}>
        <textarea value={companionQuestion} onChange={event => setCompanionQuestion(event.target.value)} placeholder="Ask about a lecture concept, slide, definition or example…" rows={3} maxLength={1500} />
        <button type="submit" disabled={loading || !companionQuestion.trim()}><Sparkles size={16} /> Ask StudyMate</button>
      </form>
      {companionAnswer && <div className="at-answer"><span className="at-answer-label">STUDYMATE EXPLANATION</span><p>{companionAnswer}</p>{renderSources(companionSources)}</div>}
      {companionHistory.length > 0 && <div className="at-history"><b>Recent questions</b>{companionHistory.slice(-6).map((item, index) => <div key={index} className={'at-history-' + item.role}><span>{item.role === 'user' ? 'You' : 'StudyMate'}</span><p>{item.text}</p></div>)}</div>}
      {!courseMaterials.length && <p className="at-hint">This course does not show uploaded source files yet. Add lecture notes or slides in Lecture Library before asking course-specific questions.</p>}
    </div>}

    {activeTab === 'quiz' && selectedCourse && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Adaptive knowledge check</h3><p>Questions are generated from the course lecture index. Weak topics are prioritised on your next quiz.</p></div><span className="at-count">{allQuizAttempts.length} attempts</span></div>
      <div className="at-quiz-toolbar"><div><b>{attemptWeakTopics.length ? 'Focus areas detected' : 'Build your first quiz'}</b><small>{attemptWeakTopics.length ? attemptWeakTopics.join(' · ') : 'A mixed set of multiple choice, true/false and short answers.'}</small></div><button type="button" onClick={generateQuiz} disabled={loading}><WandSparkles size={16} /> {quizQuestions.length ? 'New adaptive quiz' : 'Generate quiz'}</button></div>
      {!!quizQuestions.length && <div className="at-questions">
        {quizQuestions.map((question, index) => <article className="at-question-card" key={index}>
          <div className="at-question-meta"><span>QUESTION {index + 1}</span><small>{question.type.replace('_', ' ')} · {question.topic}</small></div>
          <h4>{question.question}</h4>
          {question.type === 'short_answer' ? <div className="at-self-mark">
            {!quizSubmitted ? <><p>Write your answer below. StudyMate will assess it against the lecturer material.</p>
              <textarea rows={3} value={quizShortAnswers[index] || ''} onChange={event => setQuizShortAnswers(current => ({ ...current, [index]: event.target.value }))} placeholder="Type your short answer…" /></>
              : <><p className="at-correct-answer"><b>AI assessment:</b> {quizShortAnswerReviews[index]?.feedback || 'No separate written assessment was returned.'}</p><p className="at-correct-answer"><b>Model answer:</b> {question.correctAnswer}</p></>}
          </div> : <div className="at-options">
            {(question.options?.length ? question.options : ['True', 'False']).map(option => <button key={option} type="button" disabled={quizSubmitted} className={quizAnswers[index] === option ? 'selected' : ''} onClick={() => setQuizAnswers(current => ({ ...current, [index]: option }))}>{option}</button>)}
            {quizSubmitted && <p className="at-correct-answer"><b>Answer:</b> {question.correctAnswer}</p>}
          </div>}
          {quizSubmitted && <div className="at-explanation"><b>Why:</b> {question.explanation}</div>}
          {question.sourceIds?.length > 0 && renderSources(quizSources.filter(source => question.sourceIds.includes(source.sourceRef || '')))}
        </article>)}
        {!quizSubmitted ? <button className="at-primary-wide" type="button" onClick={finishQuiz} disabled={quizQuestions.some((question, index) => question.type === 'short_answer' ? !(quizShortAnswers[index] || '').trim() : !quizAnswers[index]) || loading}>Submit answers and review</button>
          : <div className="at-result"><strong>{quizSummary?.score} / {quizSummary?.total} correct</strong><span>{quizSummary?.weakTopics.length ? 'Revise: ' + quizSummary.weakTopics.join(', ') : 'No weak topics were identified in this attempt.'}</span></div>}
      </div>}
      <div className="at-quiz-history"><b>Practice history</b>{allQuizAttempts.slice(-5).reverse().map(attempt => <div key={attempt.id}><span>{new Date(attempt.completedAt).toLocaleDateString()}</span><strong>{attempt.score}/{attempt.total}</strong><small>{attempt.weakTopics.length ? 'Needs revision: ' + attempt.weakTopics.join(', ') : 'No weak areas flagged'}</small></div>)}{!allQuizAttempts.length && <small>Your completed quiz results will appear here.</small>}</div>
    </div>}

    {activeTab === 'planner' && selectedCourse && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Deadline-aware study plan</h3><p>Sessions are scheduled from real assignment deadlines in your selected course.</p></div><span className="at-count">{studySessions.length} sessions</span></div>
      <form className="at-exam-form" onSubmit={addExamDeadline}>
        <label>Exam or test name<input value={examTitle} onChange={event => setExamTitle(event.target.value)} placeholder="e.g. HRM101 final examination" maxLength={120} /></label>
        <label>Date<input type="date" value={examDate} onChange={event => setExamDate(event.target.value)} min={localDateKey(new Date())} /></label>
        <button type="submit" disabled={!examTitle.trim() || !examDate || saving}><CalendarClock size={15} /> Add exam date</button>
      </form>
      {!!examDeadlines.filter(item => item.courseId === courseId).length && <div className="at-exam-chips">{examDeadlines.filter(item => item.courseId === courseId).map(item => <span key={item.id}>{item.title} · {dateLabel(item.date)}<button type="button" aria-label={'Remove ' + item.title} onClick={() => setExamDeadlines(current => current.filter(value => value.id !== item.id))}><X size={12} /></button></span>)}</div>}
      <div className="at-planner-settings">
        <label>Study hours per day <select value={plannerHours} onChange={event => setPlannerHours(Number(event.target.value))}>{[0.5,1,1.5,2,2.5,3,4,5,6,8].map(value => <option key={value} value={value}>{value} hours</option>)}</select></label>
        <div className="at-available-days"><span>Available study days</span><div>{[{id:1,label:'Mon'},{id:2,label:'Tue'},{id:3,label:'Wed'},{id:4,label:'Thu'},{id:5,label:'Fri'},{id:6,label:'Sat'},{id:7,label:'Sun'}].map(day => <button key={day.id} type="button" className={availableDays.includes(day.id) ? 'active' : ''} aria-pressed={availableDays.includes(day.id)} onClick={() => setAvailableDays(current => current.includes(day.id) ? current.filter(value => value !== day.id) : [...current, day.id].sort())}>{day.label}</button>)}</div></div>
        <button type="button" onClick={savePlanner} disabled={saving}><Check size={15} /> Save settings</button>
      </div>
      <p className="at-hint">The planner schedules sessions around unfinished assignment deadlines and exam/test dates you add for this course. It spreads work into 25–45 minute sessions within your daily study-hour limit.</p>
      <div className="at-session-list">{studySessions.map(session => <article key={session.id} className={completedSessions.includes(session.id) ? 'completed' : ''}>
        <input type="checkbox" checked={completedSessions.includes(session.id)} aria-label={'Mark ' + session.title + ' completed'} onChange={event => {
          setCompletedSessions(current => event.target.checked ? [...current, session.id] : current.filter(id => id !== session.id));
        }} />
        <div><small>{session.itemType === 'exam' ? 'EXAM / TEST' : 'ASSIGNMENT'} · {dateLabel(session.plannedDate)} · {session.minutes} min</small><b>{session.title}</b><span>{session.courseTitle}</span></div>
        <span className="at-session-status">{completedSessions.includes(session.id) ? 'Done' : 'Planned'}</span>
      </article>)}
      {!studySessions.length && <div className="at-empty"><CalendarClock size={22} /><b>No dated deadlines yet</b><span>Add a due date to an assignment or enter an exam/test date above.</span></div>}</div>
      <button className="at-primary-wide" type="button" onClick={savePlanner} disabled={saving}>Save study plan progress</button>
    </div>}

    {activeTab === 'writing' && selectedCourse && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Academic Writing Studio</h3><p>Check structure, academic clarity, APA 7 and alignment with the supplied brief or rubric.</p></div><span className="at-count">{wordCount(writingDraft)} words</span></div>
      <div className="at-writing-meta">
        <label>Writing type <select value={writingType} onChange={event => setWritingType(event.target.value)}>{['written report','essay','research proposal','literature review','reflective report','presentation script'].map(value => <option key={value}>{value}</option>)}</select></label>
      </div>
      <label className="at-field-label">Your draft<textarea value={writingDraft} onChange={event => { setWritingDraft(event.target.value); setSavedDraft(false); }} rows={10} maxLength={30000} placeholder="Paste your own draft here. StudyMate will review it rather than inventing a submission for you." /></label>
      <label className="at-field-label">Assignment brief (optional)<textarea value={writingBrief} onChange={event => setWritingBrief(event.target.value)} rows={3} maxLength={8000} placeholder="Paste the lecturer's instructions, required structure and word limit…" /></label>
      <label className="at-field-label">Marking rubric (optional)<textarea value={writingRubric} onChange={event => setWritingRubric(event.target.value)} rows={3} maxLength={8000} placeholder="Paste the rubric or marking criteria…" /></label>
      <div className="at-writing-actions"><button type="button" className="at-secondary" onClick={saveWriting} disabled={saving || !writingDraft.trim()}><Check size={15} /> Save draft</button><button type="button" onClick={reviewWriting} disabled={loading || !writingDraft.trim()}><WandSparkles size={15} /> Review my writing</button></div>
      {savedDraft && <p className="at-hint">Draft saved privately.</p>}
      {writingReview && <div className="at-review">
        <h4>Review results</h4>
        {writingReview.overview && <p>{writingReview.overview}</p>}
        {(['strengths','priorityRevisions','structureChecks','apaIssues','rubricChecks','citationWarnings'] as const).map(key => Array.isArray(writingReview[key]) && writingReview[key].length > 0 && <section key={key}><b>{({
          strengths:'What is working',priorityRevisions:'Priority improvements',structureChecks:'Structure checks',apaIssues:'APA 7 checks',rubricChecks:'Rubric alignment',citationWarnings:'Citation and reference warnings'
        } as Record<string,string>)[key]}</b><ul>{writingReview[key].map((item: any, index: number) => <li key={index}>{typeof item === 'string' ? item : item.message || item.issue || JSON.stringify(item)}</li>)}</ul></section>)}
        {writingReview.sampleRewrite && <section><b>Example of clearer wording</b><p>{writingReview.sampleRewrite}</p></section>}
        <p className="at-hint">StudyMate flags citation details that need checking; it does not invent references or certify that a source exists.</p>
      </div>}
    </div>}

    {activeTab === 'performance' && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Academic progress snapshot</h3><p>Built only from your recorded StudyMate practice and assignment statuses.</p></div><span className="at-count">Live data</span></div>
      <div className="at-metric-grid">
        <article><span>Practice accuracy</span><strong>{performance.accuracy === null ? '—' : performance.accuracy + '%'}</strong><small>{performance.questions} answered questions</small></article>
        <article><span>Quiz attempts</span><strong>{performance.attempts}</strong><small>Completed practice sets</small></article>
        <article><span>Assignment progress</span><strong>{performance.assignmentProgress === null ? '—' : performance.assignmentProgress + '%'}</strong><small>{performance.finishedAssignments} of {courseAssignments.length} completed/submitted</small></article>
      </div>
      <div className="at-performance-section"><h4>Topics to revisit</h4>{performance.weakest.length ? performance.weakest.map(([topic, value]) => <div key={topic}><span>{topic}</span><div className="at-bar"><i style={{ width: Math.round(value.correct / value.total * 100) + '%' }} /></div><b>{Math.round(value.correct / value.total * 100)}%</b></div>) : <p>Complete a few adaptive quizzes to identify topics that need more revision.</p>}</div>
      <div className="at-readiness"><b>Revision readiness</b><p>{performance.accuracy === null
        ? 'Not enough practice data yet. Complete quizzes to build a meaningful revision indicator.'
        : performance.accuracy >= 80
          ? 'Your recorded practice accuracy is strong. Keep revising the topics flagged by recent attempts.'
          : performance.accuracy >= 60
            ? 'Your practice results suggest some topics need more work. Use the adaptive quiz to focus your next revision session.'
            : 'Your recent practice shows several knowledge gaps. Start with the weakest topics and use the Lecture Companion for explanations.'}</p>
        <small>This is a study aid, not an official grade, lecturer assessment or guaranteed exam prediction.</small></div>
    </div>}

    {activeTab === 'search' && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Search across your lecture library</h3><p>Search indexed lecture notes, slides and learning resources across your selected course list.</p></div><span className="at-count">{courses.length} courses</span></div>
      <form className="at-search-form" onSubmit={runSearch}><input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search a term, theory, topic or definition…" maxLength={240} /><button type="submit" disabled={loading || !searchQuery.trim()}><Search size={16} /> Search</button></form>
      <div className="at-search-results">{searchResults.map(source => <article key={source.id}>
        <div><span>{source.courseCode || source.courseTitle}</span><small>{source.weekLabel || 'Week not labelled'} · {source.materialType} · segment {source.chunkIndex + 1}</small></div>
        <h4>{source.sourceTitle}</h4><p>{source.excerpt}</p>
        <button type="button" className="at-text-button" onClick={() => onOpenSource(source.id)}>Open source document <ChevronRight size={14} /></button>
      </article>)}{!searchResults.length && <div className="at-empty"><FileSearch size={22} /><b>Find a concept in your course documents</b><span>Results include the course, file, week label and original document link.</span></div>}</div>
      <p className="at-hint">Search visibility follows the course list already selected in StudyMate. Only indexed lecturer materials are returned.</p>
    </div>}

    {activeTab === 'voice' && selectedCourse && <div className="at-panel">
      <div className="at-panel-heading"><div><h3>Speak, listen and practise</h3><p>Ask a spoken question and listen to a course-grounded explanation.</p></div><span className="at-count">Voice tools</span></div>
      <div className="at-voice-mode">
        <button type="button" className={voiceMode === 'question' ? 'active' : ''} onClick={() => { setVoiceMode('question'); setVoiceAnswer(''); setVoiceReview(null); }}>Ask a question</button>
        <button type="button" className={voiceMode === 'explanation' ? 'active' : ''} onClick={() => { setVoiceMode('explanation'); setVoiceAnswer(''); setVoiceReview(null); }}>Practise explaining</button>
      </div>
      <div className="at-voice-card">
        <div className="at-voice-orb"><Headphones size={28} /></div>
        <h4>{voiceMode === 'question' ? 'Ask your course a question' : 'Explain the topic in your own words'}</h4>
        <p>{voiceMode === 'question' ? 'Speak or type a question, then listen to a source-grounded answer.' : 'Choose a topic, explain it aloud, and StudyMate will compare your explanation with the lecturer material and point out gaps.'}</p>
        {voiceMode === 'explanation' && <input className="at-voice-topic" value={voiceTopic} onChange={event => setVoiceTopic(event.target.value)} placeholder="Topic to practise (e.g. motivation theories)" maxLength={160} />}
        <button type="button" className="at-mic-button" onClick={startVoiceRecognition} disabled={voiceListening || !voiceSupported}>{voiceListening ? <MicOff size={18} /> : <Mic size={18} />}{voiceListening ? 'Listening…' : 'Start voice input'}</button>
        <textarea rows={4} value={voiceInput} onChange={event => setVoiceInput(event.target.value)} placeholder={voiceMode === 'question' ? 'Your question…' : 'Your spoken or written explanation…'} />
        <button type="button" onClick={askVoice} disabled={loading || !voiceInput.trim() || (voiceMode === 'explanation' && !voiceTopic.trim())}><Sparkles size={16} /> {voiceMode === 'question' ? 'Ask StudyMate' : 'Review my explanation'}</button>
      </div>
      {voiceAnswer && <div className="at-answer"><span className="at-answer-label">STUDYMATE RESPONSE</span><p>{voiceAnswer}</p><button className="at-secondary" type="button" onClick={() => speak(voiceAnswer)}><Volume2 size={16} /> Read aloud</button>{renderSources(voiceSources)}</div>}
      {voiceReview && <div className="at-review">
        <h4>Explanation practice feedback</h4><p>{voiceReview.overallFeedback}</p>
        {(['strengths','gaps','corrections'] as const).map(key => Array.isArray(voiceReview[key]) && voiceReview[key].length > 0 && <section key={key}><b>{{strengths:'What you explained well',gaps:'What you missed',corrections:'Clarifications to learn'}[key]}</b><ul>{voiceReview[key].map((item:string,index:number)=><li key={index}>{item}</li>)}</ul></section>)}
        {voiceReview.nextQuestion && <section><b>Try this next</b><p>{voiceReview.nextQuestion}</p></section>}
        <button className="at-secondary" type="button" onClick={() => speak(voiceReview.overallFeedback + ' ' + (voiceReview.nextQuestion || ''))}><Volume2 size={16} /> Read feedback aloud</button>
        {renderSources(voiceSources)}
      </div>}
      <p className="at-hint">Speech recognition depends on browser support and microphone permission. Audio is transcribed by your browser; only the text you submit is sent to StudyMate.</p>
    </div>}
    <footer className="at-footer"><span><ShieldCheckIcon /> Browser-profile study data</span><span>{saving ? 'Saving' : 'Progress is scoped to this browser profile'}</span></footer>
  </section>;
}

function ShieldCheckIcon() {
  return <Check size={14} aria-hidden="true" />;
}
