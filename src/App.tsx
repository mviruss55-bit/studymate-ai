
import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { animate as animateMotion } from 'motion';
import { useStaggeredEntrance, MOTION_TRANSITIONS } from './animations/motion-system';
import { createPortal } from 'react-dom';
import {
  BookOpen, CalendarDays, FileText, GraduationCap,
  Home, Library, LogIn, Moon, Plus, Search,
  Settings, Sparkles, Sun, WifiOff, ChevronLeft,
  Clock, RefreshCw, NotebookPen, AlarmClock, UserRound, Mail, Save, ShieldCheck, LogOut, MessageCircle,
  UploadCloud, FolderPlus, Download, ChevronRight, Send, ArrowUp, Trash2, Mic, MicOff, Paperclip, X, Eye, Minus, Maximize2, Minimize2
} from 'lucide-react';

import { supabase, supabaseUrl, supabaseAnonKey } from './supabase';
import { parsePowerPointSlides } from './pptx-utils';
import AcademicTools from './AcademicTools';

type InterfacePreferences = {
  compactLayout: boolean;
  largerText: boolean;
  reduceMotion: boolean;
  reduceTransparency: boolean;
};

const INTERFACE_PREFERENCES_KEY = 'studymate-interface-preferences-v1';
const DEFAULT_INTERFACE_PREFERENCES: InterfacePreferences = {
  compactLayout: false,
  largerText: false,
  reduceMotion: false,
  reduceTransparency: false,
};

function readInterfacePreferences(): InterfacePreferences {
  try {
    const stored = JSON.parse(window.localStorage.getItem(INTERFACE_PREFERENCES_KEY) || '{}') as Partial<InterfacePreferences>;
    return {
      compactLayout: stored.compactLayout === true,
      largerText: stored.largerText === true,
      reduceMotion: stored.reduceMotion === true,
      reduceTransparency: stored.reduceTransparency === true,
    };
  } catch {
    return { ...DEFAULT_INTERFACE_PREFERENCES };
  }
}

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
};

type AiChatExportFormat = 'docx' | 'pdf' | 'pptx';
type AiChatAttachment = {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'document';
  dataUrl?: string;
  extractedText?: string;
  previewUrl?: string;
  sizeBytes?: number;
};
type AiChatAttachmentPreview = Pick<AiChatAttachment, 'id' | 'name' | 'mimeType' | 'kind' | 'previewUrl'> & Pick<AiChatAttachment, 'extractedText'>;
type AiChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  attachments?: AiChatAttachmentPreview[];
  exportFormats?: AiChatExportFormat[];
};

type AiPptTheme = {
  id: string;
  name: string;
  description: string;
  background: string;
  surface: string;
  title: string;
  text: string;
  accent: string;
  accent2: string;
  muted: string;
  style: 'top-band' | 'dark' | 'minimal' | 'left-rail' | 'card' | 'split' | 'frame';
};

const AI_PPT_THEMES: AiPptTheme[] = [
  { id:'ocean-blue', name:'Ocean Blue', description:'Clean corporate blue', background:'F3F7FC', surface:'FFFFFF', title:'183D68', text:'263B55', accent:'2868B2', accent2:'6EACE6', muted:'7890AC', style:'top-band' },
  { id:'midnight-executive', name:'Midnight Executive', description:'Bold navy presentation', background:'101B2D', surface:'1A2A40', title:'F7FAFF', text:'E4EDF8', accent:'4C8FE8', accent2:'79D3E5', muted:'9FB2C9', style:'dark' },
  { id:'minimal-paper', name:'Minimal Paper', description:'Quiet white and charcoal', background:'FFFFFF', surface:'F7F8FA', title:'202B3A', text:'3C4654', accent:'293B52', accent2:'A8B1BC', muted:'84909E', style:'minimal' },
  { id:'emerald-growth', name:'Emerald Growth', description:'Fresh green business style', background:'F2F8F4', surface:'FFFFFF', title:'174B3B', text:'29483D', accent:'18845D', accent2:'8AC7A8', muted:'77978A', style:'left-rail' },
  { id:'royal-purple', name:'Royal Purple', description:'Confident creative purple', background:'F6F3FC', surface:'FFFFFF', title:'43256D', text:'443956', accent:'7044B5', accent2:'B69ADF', muted:'9383AA', style:'card' },
  { id:'coral-creative', name:'Coral Creative', description:'Bright modern warm palette', background:'FFF6F2', surface:'FFFFFF', title:'733B35', text:'51403D', accent:'E66D5C', accent2:'F3B49A', muted:'B18C82', style:'split' },
  { id:'sunset-warm', name:'Sunset Warm', description:'Warm orange and cream', background:'FFF8EE', surface:'FFFFFF', title:'723D1D', text:'5A493D', accent:'D97732', accent2:'EBAE62', muted:'AD9278', style:'top-band' },
  { id:'teal-modern', name:'Teal Modern', description:'Modern teal and slate', background:'F0F8F8', surface:'FFFFFF', title:'164B52', text:'29464A', accent:'16838A', accent2:'75C7C3', muted:'789B9C', style:'left-rail' },
  { id:'monochrome-editorial', name:'Monochrome Editorial', description:'Black, white and grey', background:'F7F7F6', surface:'FFFFFF', title:'17191C', text:'363A3E', accent:'25292D', accent2:'8D949B', muted:'858B91', style:'minimal' },
  { id:'skyline-academic', name:'Skyline Academic', description:'University blue and sky', background:'F1F7FD', surface:'FFFFFF', title:'164A80', text:'2D4661', accent:'2679C8', accent2:'79B9EC', muted:'7794B2', style:'card' },
  { id:'burgundy-classic', name:'Burgundy Classic', description:'Traditional formal style', background:'FAF5F6', surface:'FFFFFF', title:'572537', text:'4D3A40', accent:'8A304D', accent2:'C58B9C', muted:'A58A92', style:'frame' },
  { id:'forest-cream', name:'Forest & Cream', description:'Natural green with ivory', background:'F7F5E9', surface:'FFFEF7', title:'294736', text:'465345', accent:'486B4F', accent2:'B29B65', muted:'8C927D', style:'split' },
  { id:'sandstone-neutral', name:'Sandstone Neutral', description:'Warm beige and graphite', background:'F5F0E7', surface:'FFFDF8', title:'514637', text:'4D4A45', accent:'9A7655', accent2:'C9AB88', muted:'9A8C7C', style:'card' },
  { id:'indigo-future', name:'Indigo Future', description:'Deep indigo and electric blue', background:'17172D', surface:'242442', title:'F1F0FF', text:'E2E4F8', accent:'7774F5', accent2:'46C6DA', muted:'A2A3CB', style:'dark' },
  { id:'black-gold', name:'Black & Gold', description:'Premium dark presentation', background:'171717', surface:'262521', title:'F7E9BF', text:'EEE8D9', accent:'C7A45A', accent2:'E7D39C', muted:'B4A78D', style:'frame' },
];

const DEFAULT_AI_PPT_THEME_ID = 'ocean-blue';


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

const STUDYMATE_PUSH_DEVICE_STORAGE_KEY = 'studymate-push-device-v1';

function getStudyMatePushDeviceId(): string {
  const existing = window.localStorage.getItem(STUDYMATE_PUSH_DEVICE_STORAGE_KEY);
  if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) return existing;
  const created = crypto.randomUUID();
  window.localStorage.setItem(STUDYMATE_PUSH_DEVICE_STORAGE_KEY, created);
  return created;
}

function decodeStudyMateVapidKey(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const decoded = atob(padded);
  return Uint8Array.from(decoded, character => character.charCodeAt(0));
}

async function callStudyMatePushApi<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch(`${supabaseUrl}/functions/v1/studymate-push`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action, ...payload }),
  });
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(typeof result.error === 'string' ? result.error : 'Background notifications are temporarily unavailable.');
  }
  return result as T;
}

async function getStudyMateVapidPublicKey(): Promise<string> {
  const response = await fetch(`${supabaseUrl}/functions/v1/studymate-push/vapid-public-key`, {
    headers: { apikey: supabaseAnonKey },
    cache: 'no-store',
  });
  const result = await response.json().catch(() => ({})) as { publicKey?: string; error?: string };
  if (!response.ok || !result.publicKey) {
    throw new Error(result.error || 'The push notification service is not ready yet.');
  }
  return result.publicKey;
}

type StudyMateAiLogoSize = 'brand' | 'header' | 'launcher' | 'hero';

function StudyMateAiLogo({ size = 'header' }: { size?: StudyMateAiLogoSize }) {
  return (
    <span className={`studymate-ai-logo studymate-ai-logo--${size}`} aria-hidden="true">
      <img
        src="/brand/apple-touch-icon.png"
        alt=""
        draggable={false}
        decoding="async"
      />
    </span>
  );
}

type StudyMateAiChatbotIconSize = 'launcher' | 'header' | 'hero';

function StudyMateAiChatbotIcon({ size = 'header' }: { size?: StudyMateAiChatbotIconSize }) {
  return (
    <span className={`studymate-ai-chatbot-icon studymate-ai-chatbot-icon--${size}`} aria-hidden="true">
      <img
        src="/brand/studymate-chatbot-avatar.webp"
        alt=""
        draggable={false}
        decoding="async"
      />
    </span>
  );
}

type LongPressOptions = {
  holdDelay?: number;
  moveTolerance?: number;
  onLongPress?: (event: PointerEvent) => void;
};

/** Adds Liquid Glass touch/hold feedback without replacing React click handlers. */
function bindLongPress(
  element: HTMLElement,
  { holdDelay = 420, moveTolerance = 10, onLongPress }: LongPressOptions = {}
): () => void {
  let timer = 0;
  let startX = 0;
  let startY = 0;
  let pointerId: number | null = null;
  const reset = () => {
    window.clearTimeout(timer);
    timer = 0;
    pointerId = null;
    element.classList.remove('is-pressing', 'is-holding');
  };
  const onDown = (event: PointerEvent) => {
    if (event.button !== undefined && event.button !== 0) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    const rect = element.getBoundingClientRect();
    element.style.setProperty('--press-x', `${event.clientX - rect.left}px`);
    element.style.setProperty('--press-y', `${event.clientY - rect.top}px`);
    element.classList.remove('is-holding');
    element.classList.add('is-pressing');
    timer = window.setTimeout(() => {
      if (pointerId !== event.pointerId) return;
      element.classList.remove('is-pressing');
      element.classList.add('is-holding');
      if (typeof navigator !== 'undefined') navigator.vibrate?.(12);
      onLongPress?.(event);
    }, holdDelay);
  };
  const onMove = (event: PointerEvent) => {
    if (pointerId !== event.pointerId) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty('--press-x', `${event.clientX - rect.left}px`);
    element.style.setProperty('--press-y', `${event.clientY - rect.top}px`);
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > moveTolerance) reset();
  };
  const onUp = (event: PointerEvent) => {
    if (pointerId === event.pointerId) reset();
  };
  const onCancel = () => reset();
  const blockMenu = (event: Event) => event.preventDefault();
  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove, { passive: true });
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onCancel);
  element.addEventListener('contextmenu', blockMenu);
  return () => {
    reset();
    element.removeEventListener('pointerdown', onDown);
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
    element.removeEventListener('contextmenu', blockMenu);
  };
}


type StudyTopicBlock = { title: string; paragraphs: string[] };
type GeneratedNoteSection = { title: string; sourceTitle: string; materialType: string; weekLabel: string | null; summary: string; content?: string; topicBlocks?: StudyTopicBlock[]; structureVersion?: number; keyPoints: string[]; glossary: { term: string; definition: string }[]; sourceMaterialId: string; createdAt: string; };

// Clean common extraction artefacts without changing the lecturer's wording.
function cleanMasterNoteText(value: unknown): string {
  return String(value ?? '')
    // Remove broken PDF/PPT extraction glyphs (private-use icons, replacement boxes and controls).
    .replace(/[\uE000-\uF8FF\uFFFD\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[□▪▫■]/g, ' ')
    // Remove play-button glyphs commonly inserted between slide headings and text.
    .replace(/[▶►⏵⏯️]/gu, ' ')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*([;:,])\s*/g, '$1 ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}


function summarizeLibraryPreview(value: unknown, title = ''): string {
  const raw = String(value || '').replace(/\f/g, '\n').replace(/\r/g, '\n');
  const lines = raw.split(/\n+/).map(line => line.replace(/[•▪▫□■]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const titleKey = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const useful = lines.filter(line => {
    const key = line.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || key === titleKey) return false;
    if (/^(learning outcomes?|contents?|table of contents|lecture notes?)\b/i.test(line)) return false;
    if (/^[A-Z0-9 /&(),.-]{8,100}$/.test(line) && (line.match(/[A-Z]/g) || []).length / Math.max(1,line.length) > .65) return false;
    if (/^(mariyam|mohamed|ahmed|bci\d|bbm\d|bomx|hrm\d|eng\d|ict\d|eco\d)/i.test(line)) return false;
    return line.length > 28;
  });
  const text = useful.slice(0, 3).join(' ').replace(/\s+/g, ' ').trim();
  if (!text) return 'Lecture material and key course concepts. Open the original slides or notes to read the full content.';
  return text.length > 190 ? text.slice(0, 187).replace(/\s+\S*$/, '') + '…' : text;
}

const studyCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const STUDYMATE_UPLOAD_DB = 'studymate-upload-recovery-v1';
const STUDYMATE_UPLOAD_STORE = 'pending-files';

type PersistedUpload = {
  id: string;
  userId: string;
  name: string;
  size: number;
  lastModified: number;
  type: string;
  blob: Blob;
  status: 'selected' | 'pending';
  savedAt: number;
};

function uploadQueueKey(userId: string, file: File) {
  return [userId, file.name, file.size, file.lastModified].join('::');
}

function openUploadRecoveryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser does not support saved upload recovery.'));
      return;
    }
    const request = indexedDB.open(STUDYMATE_UPLOAD_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STUDYMATE_UPLOAD_STORE)) {
        db.createObjectStore(STUDYMATE_UPLOAD_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open the saved upload queue.'));
  });
}

async function saveUploadForRecovery(userId: string, file: File, status: 'selected' | 'pending' = 'selected') {
  const db = await openUploadRecoveryDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STUDYMATE_UPLOAD_STORE, 'readwrite');
      transaction.objectStore(STUDYMATE_UPLOAD_STORE).put({
        id: uploadQueueKey(userId, file), userId, name: file.name, size: file.size,
        lastModified: file.lastModified, type: file.type, blob: file, status, savedAt: Date.now()
      } satisfies PersistedUpload);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not save this file in the recovery queue.'));
      transaction.onabort = () => reject(transaction.error || new Error('Saving this file was interrupted.'));
    });
  } finally { db.close(); }
}

async function setUploadRecoveryStatus(userId: string, file: File, status: 'selected' | 'pending') {
  const db = await openUploadRecoveryDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STUDYMATE_UPLOAD_STORE, 'readwrite');
      const store = transaction.objectStore(STUDYMATE_UPLOAD_STORE);
      const request = store.get(uploadQueueKey(userId, file));
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, status, savedAt: Date.now() });
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not update the saved upload queue.'));
    });
  } finally { db.close(); }
}

async function removeUploadFromRecovery(userId: string, file: File) {
  const db = await openUploadRecoveryDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STUDYMATE_UPLOAD_STORE, 'readwrite');
      transaction.objectStore(STUDYMATE_UPLOAD_STORE).delete(uploadQueueKey(userId, file));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not clear a completed upload.'));
    });
  } finally { db.close(); }
}

async function restoreUploadRecovery(userId: string): Promise<{ files: File[]; hasPending: boolean }> {
  const db = await openUploadRecoveryDb();
  try {
    // Never repopulate the picker automatically. A file should appear only after
    // the uploader explicitly chooses it in this browser session. Clear any
    // selections or interrupted/failed retry copies left by an older session.
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STUDYMATE_UPLOAD_STORE, 'readwrite');
      const store = transaction.objectStore(STUDYMATE_UPLOAD_STORE);
      const request = store.getAll();
      request.onsuccess = () => {
        (request.result || [])
          .filter((entry: PersistedUpload) => entry.userId === userId)
          .forEach((entry: PersistedUpload) => store.delete(entry.id));
      };
      request.onerror = () => reject(request.error || new Error('Could not clear the saved upload queue.'));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not clear the saved upload queue.'));
      transaction.onabort = () => reject(transaction.error || new Error('Could not clear the saved upload queue.'));
    });
    return { files: [], hasPending: false };
  } finally { db.close(); }
}


function compareStudyOrder(a: string | null | undefined, b: string | null | undefined) {
  const left = String(a || '').trim();
  const right = String(b || '').trim();
  const leftNumber = left.match(/(?:week|topic|module|unit|lecture)\s*(\d+)/i);
  const rightNumber = right.match(/(?:week|topic|module|unit|lecture)\s*(\d+)/i);
  if (leftNumber && rightNumber) {
    const difference = Number(leftNumber[1]) - Number(rightNumber[1]);
    if (difference) return difference;
  } else if (leftNumber) return -1;
  else if (rightNumber) return 1;
  return studyCollator.compare(left, right);
}

function compareNoteSections(a: GeneratedNoteSection, b: GeneratedNoteSection) {
  return compareStudyOrder(a.weekLabel || a.title || a.sourceTitle, b.weekLabel || b.title || b.sourceTitle)
    || studyCollator.compare(a.sourceTitle || '', b.sourceTitle || '');
}


async function extractStudyText(file: File): Promise<string> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'txt') return (await file.text()).trim();
  const buffer = await file.arrayBuffer();
  if (extension === 'pdf') {
    const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]);
    GlobalWorkerOptions.workerSrc = worker.default;
    const pdf = await getDocument({ data: buffer }).promise;
    const pages: string[] = [];
    const skippedPages: number[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const lines: { y: number; items: { x: number; text: string }[] }[] = [];
        for (const item of content.items as any[]) {
          if (typeof item?.str !== 'string' || !item.str.trim()) continue;
          const x = Number(item.transform?.[4] || 0);
          const y = Number(item.transform?.[5] || 0);
          let line = lines.find(candidate => Math.abs(candidate.y - y) < 2.5);
          if (!line) {
            line = { y, items: [] };
            lines.push(line);
          }
          line.items.push({ x, text: item.str.trim() });
        }
        pages.push(lines
          .sort((a, b) => b.y - a.y)
          .map(line => line.items.sort((a, b) => a.x - b.x).map(item => item.text).join(' '))
          .join('\n'));
      } catch {
        // A damaged page must not prevent usable text from the remaining PDF pages being saved.
        skippedPages.push(pageNumber);
        pages.push('');
      }
    }
    const extracted = pages.join('\n\n').trim();
    if (!extracted) throw new Error('The PDF text could not be read from any page' + (skippedPages.length ? ' (' + skippedPages.length + ' damaged page(s)).' : '.') + ' The file may be damaged or scanned; please re-export it as a searchable PDF.');
    return extracted;
  }
  if (extension === 'docx') {
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return result.value.trim();
  }
  if (extension === 'pptx') {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(buffer);
    const paths = Object.keys(zip.files).filter(path => /^ppt\/slides\/slide\d+\.xml$/i.test(path)).sort((a,b) => Number(a.match(/slide(\d+)/i)?.[1] || 0) - Number(b.match(/slide(\d+)/i)?.[1] || 0));
    const slides: string[] = [];
    for (const path of paths) {
      const xml = await zip.file(path)?.async('string');
      if (!xml) continue;
      const parsed = new DOMParser().parseFromString(xml, 'application/xml');
      const paragraphs = Array.from(parsed.getElementsByTagName('a:p')).map(paragraph =>
        Array.from(paragraph.getElementsByTagName('a:t')).map(node => node.textContent || '').join('')
      ).filter(value => value.trim());
      slides.push(paragraphs.join('\n'));
    }
    return slides.join('\n\n').trim();
  }
  throw new Error('Please upload a PDF, DOCX, PPTX or TXT document.');
}


function looksLikeTeachingMaterial(title = '', text = ''): boolean {
  const name = String(title || '').toLowerCase().replace(/[_-]+/g, ' ');
  const sample = String(text || '').slice(0, 16000);
  const content = sample.toLowerCase();
  const explicitAssessmentTitle = /\b(assignments?|assessments?|course\s*work|coursework|submission|quiz|test paper|exam)\b/.test(name);
  if (!explicitAssessmentTitle && /\b(notes?|lecture notes?|class notes?|study notes?|degree notes?|slides?)\b/.test(name)) return true;
  if (/degree level course notes|detailed lecture notes|how to use these notes|notes\s+by:|lecture objectives|learning outcomes/.test(content.slice(0, 7000))) return true;
  // Numbered Q&A teaching slides should count as structured lecturer material.
  const questionAnswerPairs = (sample.match(/(?:^|\n)\s*(?:\d+[.)]\s*)?q\s*:/gi) || []).length;
  const structuredHeadings = sample.split(/\n+/).filter(line => {
    const value = line.trim();
    return value.length >= 4 && value.length <= 85 && !/[.!?]$/.test(value) &&
      /^[A-Z0-9][A-Za-z0-9 &'(),:/+-]+$/.test(value);
  }).length;
  return questionAnswerPairs >= 4 || (sample.length > 1800 && structuredHeadings >= 7 &&
    !/assignment brief|coursework brief|submission deadline|marking rubric/.test(content.slice(0, 5000)));
}

function isAssessmentDocument(title = '', materialType = '', text = ''): boolean {
  const name = String(title || '').toLowerCase().replace(/[_-]+/g, ' ');
  const type = String(materialType || '').toLowerCase();
  const rawText = String(text || '');
  const content = rawText.slice(0, 16000).toLowerCase();
  // Explicit assessment names always win; generic assessment language inside teaching notes does not.
  if (/past.?paper|exam(ination)? paper|question paper|mid.?term|final exam|final examination|exam schedule|quiz|test paper|assignment(s)?|assessment(s)?|course\s*work|coursework|submission form/.test(name)) return true;
  if (looksLikeTeachingMaterial(title, rawText)) return false;
  if (/^(assignment brief|assessment brief|coursework|past paper|exam|examination|question paper|answer guide)$/.test(type.trim())) return true;
  const assessmentHeading = /(?:^|\n)\s*(?:assignment|assessment|coursework)\s*(?:brief|task|\d+|requirements)\s*(?:\n|:)/i.test(content.slice(0, 7000));
  const examHeading = /(?:^|\n)\s*(?:examination|exam|test|quiz)\s*(?:paper|questions|\d+)?\s*(?:\n|:)/i.test(content.slice(0, 7000));
  const instructionCluster = /submission deadline|date of submission|word count.{0,40}(?:assignment|report)|you are required to (?:submit|prepare|write|develop)|assessment criteria|marking rubric/.test(content.slice(0, 9000));
  return assessmentHeading || examHeading || (instructionCluster && /assignment|assessment|coursework|submission/.test(content.slice(0, 9000)));
}

function detectMaterialType(fileName: string, text = ''): string {
  const name = fileName.toLowerCase().replace(/[_-]+/g, ' ');
  const content = text.slice(0, 30000).toLowerCase();
  // Explicit assignment names are reliable, but notes and teaching resources must not be
  // misclassified merely because they contain sample questions or an answer guide.
  if (/past.?paper|exam(ination)? paper|question paper|assignment(s)?|assessment(s)?|course\s*work|coursework|submission form/.test(name)) {
    return /past.?paper|practice exam|question paper|examination paper/.test(name) ? 'Past paper' : 'Assignment brief';
  }
  if (looksLikeTeachingMaterial(fileName, text)) {
    return /slide|presentation|lecture.?ppt/.test(name) || /\.pptx?$/i.test(name) ? 'Slides' : 'Lecture notes';
  }
  if (isAssessmentDocument(fileName, '', text)) return /past.?paper|practice exam|question paper|examination paper/.test(name + ' ' + content.slice(0, 5000)) ? 'Past paper' : 'Assignment brief';
  if (/slide|presentation|lecture.?ppt/.test(name) || /\.pptx?$/i.test(name)) return 'Slides';
  if (/lecture|week|topic|module/.test(name) || /lecture objectives|learning objectives|lecture notes|key concepts|tutorial questions/.test(content)) return 'Lecture notes';
  if (/reading|chapter|article|journal/.test(name)) return 'Reading material';
  return 'Reading material';
}

function detectAssignmentKind(title = '', description = ''): string {
  const titleValue = title.toLowerCase();
  // A component's own title is more reliable than a brief description that may list several tasks.
  if (/in[\s-]?class\s+essay|essay/.test(titleValue)) return 'In-class essay';
  if (/presentation|presenting|powerpoint|\bpptx?\b|slides/.test(titleValue)) return 'Presentation';
  if (/written\s+report|report writing|research report|individual report|group report|\breport\b/.test(titleValue)) return 'Written report';
  if (/course[\s_-]*work/.test(titleValue)) return 'Coursework';
  if (/past.?paper|exam|examination|mid.?term/.test(titleValue)) return 'Exam';
  if (/test|quiz/.test(titleValue)) return 'Test';

  const value = (title + ' ' + description).toLowerCase();
  const hasPresentation = /presentation|presenting|powerpoint|\bpptx?\b|slides/.test(value);
  const hasReport = /written report|report writing|research report|individual report|group report|essay/.test(value);
  const hasExam = /past.?paper|exam|examination|mid.?term/.test(value);
  const hasTest = /test|quiz/.test(value);
  const kinds = [hasPresentation, hasReport, hasExam, hasTest].filter(Boolean).length;
  if (kinds > 1) return 'Assignment';
  if (hasPresentation) return 'Presentation';
  if (hasReport) return 'Written report';
  if (hasExam) return 'Exam';
  if (hasTest) return 'Test';
  if (/course[\s_-]*work/.test(value)) return 'Coursework';
  return 'Assignment';
}
const assignmentCategoryGroups = [
  { label: 'Written Reports', kind: 'Written report' },
  { label: 'Presentations', kind: 'Presentation' },
  { label: 'Exams', kind: 'Exam' },
  { label: 'Coursework', kind: 'Coursework' },
  { label: 'Essays', kind: 'In-class essay' },
  { label: 'Tests & Quizzes', kind: 'Test' },
  { label: 'Other Assessments', kind: 'Assignment' }
];

function sortAssignmentsByDeadline<T extends { due_at: string | null; status: string }>(items: T[]): T[] {
  const rank = (item: T) => {
    const state = assignmentDeadlineState(item.due_at, item.status);
    return state === 'Overdue' ? 0 : state === 'Due today' ? 1 : state === 'Upcoming' ? 2 : state === 'No due date' ? 3 : 4;
  };
  return [...items].sort((a, b) =>
    rank(a) - rank(b) ||
    (a.due_at && b.due_at ? new Date(a.due_at).getTime() - new Date(b.due_at).getTime() : 0)
  );
}

function assignmentDeadlineState(dueAt: string | null, status: string) {
  if (['submitted', 'completed'].includes(String(status || '').toLowerCase())) return 'Submitted';
  if (!dueAt) return 'No due date';
  const due = new Date(dueAt);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDay = new Date(due);
  dueDay.setHours(0, 0, 0, 0);
  return dueDay < today ? 'Overdue' : dueDay.getTime() === today.getTime() ? 'Due today' : 'Upcoming';
}

function isExcludedMasterNotesActivity(value = ''): boolean {
  const normalized = String(value || '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /\b(group\s*work|group\s*activity|group\s*exercise|break\s*time|tea\s*break|coffee\s*break|lunch\s*break|rest\s*break)\b/.test(normalized);
}

function isMasterNotesMaterialType(materialType: string, title = '', text = ''): boolean {
  // Activity/schedule items are not lecture content and must never become chapters.
  if (isExcludedMasterNotesActivity(materialType) || isExcludedMasterNotesActivity(title)) return false;
  if (isAssessmentDocument(title, materialType, text)) return false;
  const type = String(materialType || '').trim().toLowerCase();
  // Include genuine course reading packs, handouts and syllabi as learning sources;
  // assessment briefs and exam papers are excluded above regardless of their label.
  const notesByType = /^(lecture\s*)?(notes?|slides?|presentation|pptx?|reading\s*material|study\s*material|course\s*material|handout|syllabus|module\s*guide)$/.test(type);
  return notesByType || looksLikeTeachingMaterial(title, text);
}

function cleanDocumentTitle(value: string): string {
  return String(value || '').replace(/\.[^.]+$/, '').replace(/_[a-f0-9]{20,}$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function detectWeekLabel(fileName: string, text = ''): string | null {
  const match = (fileName + '\n' + text.slice(0, 16000)).match(/\b(?:week|topic|module|unit|lecture)\s*\d+\b/i);
  return match ? match[0].replace(/\s+/g, ' ').replace(/^(week|topic|module|unit|lecture)/i, value => value[0].toUpperCase() + value.slice(1).toLowerCase()) : null;
}


function detectCourseMatch(fileName: string, text: string, availableCourses: Course[]): { course: Course | null; ambiguous: boolean } {
  const normalize = (value: string) => (' ' + value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ');
  const fileHaystack = normalize(fileName);
  // Course identity belongs in the document heading, not in references or examples deep in the brief.
  const headerHaystack = normalize(text.slice(0, 3000));
  const compactFile = fileHaystack.replace(/[^a-z0-9]+/g, '');
  const knownSubjects = [
    { code: 'ICT101', title: 'ICT Skills for Business', aliases: ['ict skills for business', 'information and communication technology skills for business'] },
    { code: 'ENG101', title: 'Academic Writing Skills', aliases: ['academic writing skills', 'academic writing', 'referencing', 'academic referencing', 'apa referencing', 'citation', 'citations'] },
    { code: 'ECO102', title: 'Microeconomics', aliases: ['microeconomics', 'micro economics'] },
    { code: 'HRM101', title: 'Human Resource Development', aliases: ['human resource development', 'hr development', 'coaching and performance management', 'performance management', 'implementing hrd programmes', 'implmenting hrd programmes', 'implementing hrd programs', 'implementing human resource development programmes', 'implementing human resource development programs', 'hrd programmes', 'hrd programs'] },
    { code: 'MKT101', title: 'Marketing', aliases: ['marketing'] }
  ];
  const matches = availableCourses.map(course => {
    const title = normalize(course.title).trim();
    const known = knownSubjects.find(subject =>
      title.includes(subject.title.toLowerCase()) ||
      String(course.course_code || '').toLowerCase().includes(subject.code.toLowerCase())
    );
    const knownCode = known?.code.toLowerCase() || '';
    const exactFileCode = !!knownCode && compactFile.includes(knownCode);
    const exactFileTitle = !!title && fileHaystack.includes(title);
    const knownFileTitle = !!known && known.aliases.some(alias => fileHaystack.includes(normalize(alias)));
    const headerCode = !!knownCode && headerHaystack.replace(/[^a-z0-9]+/g, '').includes(knownCode);
    const headerTitle = !!title && headerHaystack.includes(title);
    const knownHeaderTitle = !!known && known.aliases.some(alias => headerHaystack.includes(normalize(alias)));
    // "Marketing" is a common word in other business-course briefs, so require
    // a course-code match or an explicit course/subject label in the document header.
    const labelledMarketingHeader = known?.code === 'MKT101' &&
      /(?:course|subject|module|unit)(?:\s+(?:code|title|name))?\s*[:\-]\s*marketing\b/i.test(text.slice(0, 3000));
    const headerTitleEvidence = known?.code === 'MKT101'
      ? labelledMarketingHeader
      : headerTitle || knownHeaderTitle;
    const fileScore = exactFileCode ? 500 : exactFileTitle || knownFileTitle ? 450 : 0;
    const headerScore = headerCode ? 350 : headerTitleEvidence ? 300 : 0;
    return { course, score: Math.max(fileScore, headerScore) };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score);
  if (!matches.length) return { course: null, ambiguous: false };
  if (matches.length > 1 && matches[0].score === matches[1].score) return { course: null, ambiguous: true };
  return { course: matches[0].course, ambiguous: false };
}
type AssignmentDeadline = { label: string; dueAt: string };

function parseDeadlineDate(rawValue: string): string | null {
  const value = rawValue.replace(/(\d)(st|nd|rd|th)/i, '$1').replace(/,/g, '').trim();
  let year: number, month: number, day: number;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    [year, month, day] = value.split('-').map(Number);
  } else {
    const numeric = value.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    const dayFirst = value.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i);
    const monthFirst = value.match(/^([a-z]+)\s+(\d{1,2})\s+(\d{4})$/i);
    if (numeric) {
      day = Number(numeric[1]); month = Number(numeric[2]); year = Number(numeric[3]);
    } else if (dayFirst) {
      day = Number(dayFirst[1]); month = new Date(dayFirst[2] + ' 1, 2000').getMonth() + 1; year = Number(dayFirst[3]);
    } else if (monthFirst) {
      month = new Date(monthFirst[1] + ' 1, 2000').getMonth() + 1; day = Number(monthFirst[2]); year = Number(monthFirst[3]);
    } else return null;
  }
  if (year < 100) year += 2000;
  if (!month || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day, 23, 59, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.toISOString();
}

function detectAssignmentDeadlines(text: string): AssignmentDeadline[] {
  const monthNames = 'january|february|march|april|may|june|july|august|september|october|november|december';
  const normalizedText = text
    .replace(/(\d{1,2})\s+(st|nd|rd|th)\b/gi, '$1$2')
    .replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december)(\d{4})\b/gi, '$1 $2')
    .replace(/due\s*dat\s*e?s?/gi, 'due date')
    .replace(/\s+/g, ' ');
  const headingPattern = /\b(?:due dates?|assignment due|submission dates?|submission deadline|exam dates?|examination dates?|mid.?term dates?|test dates?|date of (?:the )?(?:exam|examination|test)|exam timetable|examination timetable|deadline|submit by|scheduled for|due on|due)\b\s*[:\-]?/i;
  const heading = headingPattern.exec(normalizedText);
  if (!heading) return [];
  const start = heading.index + heading[0].length;
  const windowText = normalizedText.slice(start, start + 1800);
  const datePattern = new RegExp(
    '\\b(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:' + monthNames + ')\\s+\\d{4}|(?:' + monthNames + ')\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})\\b',
    'ig'
  );
  const matches = [...windowText.matchAll(datePattern)];
  const results: AssignmentDeadline[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const raw = match[1];
    const dueAt = parseDeadlineDate(raw);
    if (!dueAt) continue;
    const index = match.index ?? 0;
    const previousEnd = i > 0 ? (matches[i - 1].index ?? 0) + matches[i - 1][0].length : Math.max(0, index - 100);
    const nextStart = i + 1 < matches.length ? (matches[i + 1].index ?? windowText.length) : Math.min(windowText.length, index + raw.length + 120);
    const before = windowText.slice(Math.max(previousEnd, index - 100), index).toLowerCase();
    const after = windowText.slice(index + raw.length, Math.min(nextStart, index + raw.length + 120)).toLowerCase();
    const afterLabel = after.match(/\([^)]{0,80}\)|^[^.;]{0,80}/)?.[0] || '';
    const beforeLabel = before.slice(-70);
    const context = afterLabel.toLowerCase() || beforeLabel;
    const label = /in[\s-]?class\s+essay|essay/.test(context)
      ? 'In-class Essay'
      : /presentation|presenting|slide deck/.test(context)
        ? 'Presentation'
        : /exam|examination|mid.?term|final/.test(context)
          ? 'Exam'
          : /written\s+report|report/.test(context)
          ? 'Written Report'
          : /coursework/.test(context)
            ? 'Coursework'
            : /quiz|test|examination|exam/.test(context)
              ? 'Test'
              : 'Assignment';
    if (!results.some(item => item.dueAt === dueAt && item.label === label)) results.push({ label, dueAt });
  }
  return results;
}
function detectExplicitDueDate(text: string): string | null {
  const deadlines = detectAssignmentDeadlines(text);
  return deadlines.length === 1 ? deadlines[0].dueAt : null;
}

function buildStudyNotes(text: string, title: string, materialType: string, weekLabel: string | null, sourceMaterialId: string): GeneratedNoteSection {
  const cleaned = String(text || '').replace(/\f/g, '\n').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const sentences = cleaned.match(/[^.!?\n]+[.!?]?/g)?.map(part => part.trim()).filter(part => part.length > 35) || [];
  const summary = sentences.slice(0, 4).join(' ').slice(0, 1100);

  // Convert the lecturer's extracted text into readable topic blocks instead of
  // presenting the upload as one long copied document.
  const prepared = cleaned
    // Recover inline headings that PDF/PPT extraction has joined to their body text.
    .replace(/\s+(?=(?:STEP\s+\d+\s*[:.-]|WHAT THE FIRM LEARNS\b))/gi, '\\n')
    .replace(/\s+(?=[A-Z][A-Z0-9 &'(),:/+-]{7,72}\s+(?:A|An|The|What|Why|How)\b)/g, '\\n')
    .replace(/\s*:\s*(?=(?:Expectations|Outcomes|Content|Definition|Examples|Characteristics)\b)/gi, ':\\n');
  const lines = prepared.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const headingPattern = /^(?:(?:chapter|unit|topic|week|module)\s+\d+[\w.-]*|step\s+\d+\s*[:.-]?|what the firm learns\.?|\d+(?:\.\d+)*[.)]?\s+[A-Z]).{0,100}$/i;
  const isHeading = (line: string, index: number) => {
    if (line.length < 4 || line.length > 100) return false;
    if (headingPattern.test(line)) return true;
    if (/^[A-Z0-9 &'(),:/+-]{5,88}$/.test(line) && /[A-Z]/.test(line)) return true;
    if (/^[A-Z][A-Za-z &'()-]{2,60}:$/.test(line)) return true;
    const words = line.replace(/[.:]$/, '').split(/\s+/);
    const titleCase = words.filter(word => /^[A-Z][a-z]/.test(word) || /^[A-Z]{2,}$/.test(word)).length;
    const nextLine = lines[index + 1] || '';
    return words.length >= 2 && words.length <= 9 && titleCase / words.length >= .82 &&
      nextLine.length > 45 && !/[.!?]$/.test(line) && !/^(figure|table|source|page)\s*\d*/i.test(line);
  };

  const topicBlocks: StudyTopicBlock[] = [];
  let currentTitle = '';
  let currentParagraphs: string[] = [];
  const flushTopic = () => {
    if (currentParagraphs.length) {
      topicBlocks.push({ title: currentTitle || 'Study section ' + (topicBlocks.length + 1), paragraphs: currentParagraphs });
      currentParagraphs = [];
    }
  };
  lines.forEach((line, index) => {
    if (isHeading(line, index)) {
      flushTopic();
      currentTitle = line.replace(/^\d+(?:\.\d+)*[.)]?\s*/, '').trim();
    } else {
      currentParagraphs.push(line);
    }
  });
  flushTopic();

  // Exclude timetable/participation blocks while retaining the actual lecturer
  // material in the same document (e.g. a slide deck containing a group-work break).
  const excludedActivityHeading = /^(?:group\s*work|group\s*activity|group\s*exercise|break(?:\s*time)?|tea\s*break|coffee\s*break|lunch\s*break|rest\s*break)(?:\s*[:–—-].*)?$/i;
  const learningTopicBlocks = topicBlocks.filter(block => !excludedActivityHeading.test(String(block.title || '').trim()));
  const hadExcludedActivityBlocks = learningTopicBlocks.length !== topicBlocks.length;
  if (learningTopicBlocks.length > 0) {
    topicBlocks.splice(0, topicBlocks.length, ...learningTopicBlocks);
  } else if (hadExcludedActivityBlocks) {
    topicBlocks.splice(0, topicBlocks.length);
  }

  // If the source has no reliable headings, make short reading sections from its
  // paragraphs/sentences. Do not rebuild removed activity blocks from raw text.
  if (topicBlocks.length < 2 && !hadExcludedActivityBlocks) {
    const paragraphs = cleaned.split(/\n{2,}/).map(value => value.trim()).filter(value => value.length > 35 && !excludedActivityHeading.test(value));
    const sourceUnits = paragraphs.length > 1 ? paragraphs : sentences.reduce((groups: string[][], sentence, index) => {
      const groupIndex = Math.floor(index / 4);
      if (!groups[groupIndex]) groups[groupIndex] = [];
      groups[groupIndex].push(sentence);
      return groups;
    }, []).map(group => group.join(' '));
    const labels = ['Main concepts', 'Further explanation', 'Applications and examples', 'Additional study points'];
    topicBlocks.splice(0, topicBlocks.length, ...sourceUnits.map((value, index) => ({
      title: labels[index] || 'Study section ' + (index + 1),
      paragraphs: [value]
    })));
  }

  const keyPoints = sentences
    .filter(sentence => sentence.length >= 55 && !/^(figure|table|source|page)\s*\d*/i.test(sentence))
    .filter((sentence, index, all) => all.findIndex(item => item.toLowerCase() === sentence.toLowerCase()) === index)
    .slice(0, 24)
    .map(point => point.slice(0, 360));

  const glossary: { term: string; definition: string }[] = [];
  const pattern = /(?:^|[\n.])\s*([A-Z][A-Za-z0-9 &'()/-]{2,55})\s+(?:is defined as|is|means|refers to|can be defined as)\s+([^.!?\n]{20,240})[.!?]?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(cleaned)) && glossary.length < 40) {
    if (!glossary.some(item => item.term.toLowerCase() === match![1].trim().toLowerCase())) {
      glossary.push({ term: match[1].trim(), definition: match[2].trim() });
    }
  }
  return {
    title, sourceTitle: title, materialType, weekLabel,
    summary: summary || cleaned.slice(0, 900),
    content: cleaned.slice(0, 250000),
    topicBlocks,
    structureVersion: 3,
    keyPoints, glossary, sourceMaterialId, createdAt: new Date().toISOString()
  };
}
function isValidPage(value: unknown): value is Page {
  return [
    ...nav.map(item => item.name),
    'Course Workspace'
  ].includes(value as Page);
}


function renderChatInline(value: string): React.ReactNode {
  const tokens = value.split(/(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\x60[^\x60]+\x60|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s]+)/g);
  return tokens.map((token, index) => {
    if (!token) return null;
    if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('~~') && token.endsWith('~~')) return <del key={index}>{token.slice(2, -2)}</del>;
    if (token.startsWith('\x60') && token.endsWith('\x60')) return <code key={index}>{token.slice(1, -1)}</code>;
    if ((token.startsWith('*') && token.endsWith('*')) || (token.startsWith('_') && token.endsWith('_'))) {
      return <em key={index}>{token.slice(1, -1)}</em>;
    }
    const markdownLink = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (markdownLink) return <a key={index} href={markdownLink[2]} target="_blank" rel="noreferrer">{markdownLink[1]}</a>;
    if (/^https?:\/\//i.test(token)) return <a key={index} href={token} target="_blank" rel="noreferrer">{token}</a>;
    return <React.Fragment key={index}>{token}</React.Fragment>;
  });
}

// Safe lightweight Markdown rendering for AI chat; HTML is never injected.
function renderChatMarkdown(markdown: string): React.ReactNode {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let quoteLines: string[] = [];
  let codeLines: string[] | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.join('\n');
    blocks.push(<p key={blocks.length}>{content.split('\n').map((line, index, all) => (
      <React.Fragment key={index}>{renderChatInline(line)}{index < all.length - 1 ? <br /> : null}</React.Fragment>
    ))}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!listItems.length || !listType) return;
    blocks.push(React.createElement(listType, { key: blocks.length }, listItems.map((item, index) => (
      <li key={index}>{renderChatInline(item)}</li>
    ))));
    listItems = [];
    listType = null;
  };
  const flushQuote = () => {
    if (!quoteLines.length) return;
    blocks.push(<blockquote key={blocks.length}>{quoteLines.map((line, index) => (
      <React.Fragment key={index}>{renderChatInline(line)}{index < quoteLines.length - 1 ? <br /> : null}</React.Fragment>
    ))}</blockquote>);
    quoteLines = [];
  };

  for (const line of lines) {
    if (codeLines) {
      if (line.trim().startsWith('\x60\x60\x60')) {
        blocks.push(<pre key={blocks.length}><code>{codeLines.join('\n')}</code></pre>);
        codeLines = null;
      } else {
        codeLines.push(line);
      }
      continue;
    }
    if (line.trim().startsWith('\x60\x60\x60')) {
      flushParagraph(); flushList(); flushQuote();
      codeLines = [];
      continue;
    }
    if (!line.trim()) {
      flushParagraph(); flushList(); flushQuote();
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph(); flushList(); flushQuote();
      const Heading = heading[1].length === 1 ? 'h3' : heading[1].length === 2 ? 'h4' : 'h5';
      blocks.push(React.createElement(Heading, { key: blocks.length }, renderChatInline(heading[2])));
      continue;
    }
    if (/^(\s*[-*_]){3,}\s*$/.test(line)) {
      flushParagraph(); flushList(); flushQuote();
      blocks.push(<hr key={blocks.length} />);
      continue;
    }
    const unordered = line.match(/^\s*[-*•]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph(); flushQuote();
      const nextType = ordered ? 'ol' : 'ul';
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      listItems.push((unordered || ordered)![1]);
      continue;
    }
    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph(); flushList();
      quoteLines.push(quote[1]);
      continue;
    }
    flushList(); flushQuote();
    paragraph.push(line);
  }
  flushParagraph(); flushList(); flushQuote();
  if (codeLines) blocks.push(<pre key={blocks.length}><code>{codeLines.join('\n')}</code></pre>);
  return <>{blocks}</>;
}

export function setStudyMateTheme(mode: 'light' | 'dark') {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.dataset.studymateTheme = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
  document.body.style.colorScheme = mode;
  document.body.dataset.theme = mode;
  document.body.dataset.studymateTheme = mode;
  // Keep the iPhone/iPad browser chrome and status-bar area in sync with the selected theme.
  const themeColor = mode === 'dark' ? '#000000' : '#F4F9FF';
  root.style.backgroundColor = themeColor;
  document.body.style.backgroundColor = themeColor;
  const appRoot = document.getElementById('root');
  if (appRoot) appRoot.style.backgroundColor = themeColor;

  // Keep Safari/PWA top chrome and the iOS safe-area canvas in the same theme.
  const setMeta = (name: string, content: string) => {
    let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = name;
      document.head.appendChild(meta);
    }
    meta.content = content;
  };
  setMeta('theme-color', themeColor);
  try {
    window.localStorage.setItem('studymate-theme', mode);
  } catch {
    // Storage restrictions must not prevent the interface from changing themes.
  }
}

export default function App() {
  const [page, setPage] = useState<Page>('Home');
  const [dark, setDark] = useState(() => {
    try {
      const savedTheme = window.localStorage.getItem('studymate-theme');
      if (savedTheme === 'dark') return true;
      if (savedTheme === 'light') return false;
    } catch {
      // Continue with the device appearance when storage is unavailable.
    }
    // New installs start in the requested clean light appearance.
    // A saved user choice of dark mode is still respected above.
    return false;
  });
  const [interfacePreferences, setInterfacePreferences] = useState<InterfacePreferences>(() => readInterfacePreferences());
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const preferencesAreaRef = useRef<HTMLDivElement | null>(null);


  // Collapse the dock while scrolling down, then restore labels while scrolling up.
  // Listen to both the document and nested page scroller used on iOS.
  useEffect(() => {
    const mainScroller = document.querySelector<HTMLElement>('.main');
    let lastY = 0;
    let anchorY = 0;
    let direction = 0;
    let frame = 0;
    let pendingY = 0;
    const readY = () => Math.max(
      window.scrollY || 0,
      document.documentElement.scrollTop || 0,
      document.body?.scrollTop || 0,
      mainScroller?.scrollTop || 0
    );
    const onScroll = (event: Event) => {
      const target = event.target;
      const targetY = target instanceof HTMLElement
        && target !== document.documentElement
        && target !== document.body
        ? target.scrollTop
        : readY();
      pendingY = Math.max(0, targetY, readY());
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const y = pendingY;
        const delta = y - lastY;
        if (y <= 12) {
          direction = 0;
          anchorY = y;
          setDockCollapsed(false);
        } else if (delta > 0.4) {
          if (direction !== 1) { direction = 1; anchorY = y; }
          if (y - anchorY >= 18) setDockCollapsed(true);
        } else if (delta < -0.4) {
          if (direction !== -1) { direction = -1; anchorY = y; }
          if (anchorY - y >= 12) setDockCollapsed(false);
        }
        lastY = y;
      });
    };
    lastY = readY();
    pendingY = lastY;
    window.addEventListener('scroll', onScroll, { passive: true });
    if (mainScroller) mainScroller.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (mainScroller) mainScroller.removeEventListener('scroll', onScroll);
      document.removeEventListener('scroll', onScroll, true);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // Watch portal and page content so dynamically rendered controls get the same hold physics.
  useEffect(() => {
    const bindings = new Map<HTMLElement, () => void>();
    const bindAvailable = () => {
      document.querySelectorAll<HTMLElement>('.lg-pressable').forEach(element => {
        if (!bindings.has(element)) bindings.set(element, bindLongPress(element));
      });
      for (const [element, dispose] of bindings) {
        if (!element.isConnected) { dispose(); bindings.delete(element); }
      }
    };
    bindAvailable();
    const observer = new MutationObserver(bindAvailable);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      bindings.forEach(dispose => dispose());
      bindings.clear();
    };
  }, []);

  // Keep the student's appearance preference across refreshes without making
  // storage availability a requirement for the app to load.
  useEffect(() => {
    setStudyMateTheme(dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.studymateDensity = interfacePreferences.compactLayout ? 'compact' : 'comfortable';
    root.dataset.studymateText = interfacePreferences.largerText ? 'large' : 'normal';
    root.dataset.studymateMotion = interfacePreferences.reduceMotion ? 'reduced' : 'full';
    root.dataset.studymateTransparency = interfacePreferences.reduceTransparency ? 'reduced' : 'full';
    try {
      window.localStorage.setItem(INTERFACE_PREFERENCES_KEY, JSON.stringify(interfacePreferences));
    } catch {
      // Preferences remain active for this session if storage is unavailable.
    }
  }, [interfacePreferences]);

  // Apply Larger text to the live DOM as well as the CSS theme. This deliberately
  // covers content inserted by page transitions and restores prior inline sizes
  // when the preference is switched Off.
  useEffect(() => {
    if (!interfacePreferences.largerText) return;
    const originalFontSizes = new Map<HTMLElement, { value: string; priority: string }>();
    const sizeRules: Array<[string, string]> = [
      ['.app .content .sub', '17px'],
      ['.app .content p, .app .content li, .app .content .muted, .app .content .settings-label, .app .content .reminders-detail-copy, .app .content .reminders-detail-date, .app .content .reminders-detail-heading, .app .content .reminders-empty, .app .content .study-room-chapters small, .app .content .study-flashcard > small, .app .content .library-file-meta, .app .content .assignment-modal-description, .app .content .assignment-detail-row', '16px'],
      ['.app .content small, .app .content label, .app .preferences-menu .preferences-switch-row small', '13px'],
      ['.app .content input, .app .content select, .app .content textarea, .app .content .settings-input', '17px'],
    ];
    const applyTo = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      for (const [selector, size] of sizeRules) {
        const targets: HTMLElement[] = [];
        if (node.matches(selector)) targets.push(node);
        targets.push(...Array.from(node.querySelectorAll<HTMLElement>(selector)));
        for (const element of targets) {
          if (!originalFontSizes.has(element)) {
            originalFontSizes.set(element, {
              value: element.style.getPropertyValue('font-size'),
              priority: element.style.getPropertyPriority('font-size'),
            });
          }
          element.style.setProperty('font-size', size, 'important');
          element.style.setProperty('overflow-wrap', 'anywhere', 'important');
          element.style.setProperty('line-height', '1.55', 'important');
        }
      }
    };
    applyTo(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) record.addedNodes.forEach(applyTo);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      for (const [element, original] of originalFontSizes) {
        if (original.value) element.style.setProperty('font-size', original.value, original.priority);
        else element.style.removeProperty('font-size');
        element.style.removeProperty('overflow-wrap');
        element.style.removeProperty('line-height');
      }
    };
  }, [interfacePreferences.largerText]);

  useEffect(() => {
    if (!preferencesOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!preferencesAreaRef.current?.contains(event.target as Node)) setPreferencesOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreferencesOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [preferencesOpen]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [isManager, setIsManager] = useState(false);
  const [managerSignInOpen, setManagerSignInOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<'in' | 'up'>('in');
  const [authNotification, setAuthNotification] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const updateInterfacePreference = (key: keyof InterfacePreferences, value: boolean) => {
    setInterfacePreferences(current => ({ ...current, [key]: value }));
  };

  const [profileOpen, setProfileOpen] = useState(false);
  const profileAreaRef = useRef<HTMLDivElement | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');

  const [syncRevision, setSyncRevision] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState('');
  const [reminderView, setReminderView] = useState<'upcoming' | 'overdue' | 'to-submit' | null>(null);
  const [deadlineNotificationPermission, setDeadlineNotificationPermission] = useState<NotificationPermission>(() => typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied');
  const [deadlineNotificationMessage, setDeadlineNotificationMessage] = useState('');
  const [deadlinePushEnabled, setDeadlinePushEnabled] = useState(false);
  const [deadlinePushLoading, setDeadlinePushLoading] = useState(false);


  async function reconcileWorkspaceData(targetUserId: string) {
    if (!supabase) throw new Error('StudyMate backend is not configured.');

    const [coursesResult, materialsResult, assignmentsResult, notesResult] = await Promise.all([
      supabase.from('courses').select('id, title, course_code, description, source'),
      supabase.from('course_materials')
        .select('id, course_id, title, material_type, week_label, content_text, processing_status, processing_error, detected_metadata')
        ,
      supabase.from('assignments')
        .select('id, course_id, source_material_id, title, description, due_at, status')
        ,
      supabase.from('master_notes')
        .select('id, course_id, title, body, revision')
        
    ]);
    if (coursesResult.error) throw coursesResult.error;
    if (materialsResult.error) throw materialsResult.error;
    if (assignmentsResult.error) throw assignmentsResult.error;
    if (notesResult.error) throw notesResult.error;

    const courses = coursesResult.data ?? [];
    const materials = materialsResult.data ?? [];
    const assignmentRows = [...(assignmentsResult.data ?? [])];
    const notesRows = [...(notesResult.data ?? [])];
    let assignmentsAdded = 0;
    let assignmentsRepaired = 0;
    let coursesCorrected = 0;
    let notesCleaned = 0;
    let notesAdded = 0;
    let notesRebuilt = 0;

    // Re-check course and document classification from reliable title/header evidence.
    for (const material of materials) {
      const text = String(material.content_text || '');
      const originalTitle = String(material.title || '');
      const cleanedTitle = cleanDocumentTitle(originalTitle);
      if (cleanedTitle && cleanedTitle !== originalTitle) {
        const { error } = await supabase.from('course_materials').update({ title: cleanedTitle }).eq('id', material.id);
        if (error) throw error;
        material.title = cleanedTitle;
        for (const linkedRow of assignmentRows.filter(row => row.source_material_id === material.id)) {
          if (String(linkedRow.title || '') === originalTitle || String(linkedRow.title || '').startsWith(originalTitle + ' —')) {
            const suffix = String(linkedRow.title || '').slice(originalTitle.length);
            const { error: titleError } = await supabase.from('assignments').update({ title: cleanedTitle + suffix }).eq('id', linkedRow.id);
            if (titleError) throw titleError;
            linkedRow.title = cleanedTitle + suffix;
          }
        }
      }

      const detectedWeek = detectWeekLabel(material.week_label || material.title || '', text) || material.week_label;
      if (detectedWeek && detectedWeek !== material.week_label) {
        const { error } = await supabase.from('course_materials').update({ week_label: detectedWeek }).eq('id', material.id);
        if (error) throw error;
        material.week_label = detectedWeek;
      }

      const courseMatch = detectCourseMatch(material.title || '', text, courses);
      if (courseMatch.course && courseMatch.course.id !== material.course_id) {
        const { error } = await supabase.from('course_materials').update({ course_id: courseMatch.course.id })
          .eq('id', material.id);
        if (error) throw error;
        material.course_id = courseMatch.course.id;
        coursesCorrected++;
      }

      const detectedType = detectMaterialType(material.title || '', text);
      if (material.material_type !== detectedType) {
        const detectedMetadata = material.detected_metadata && typeof material.detected_metadata === 'object'
          ? material.detected_metadata as Record<string, unknown>
          : {};
        const { error } = await supabase.from('course_materials').update({
          material_type: detectedType,
          detected_metadata: {
            ...detectedMetadata,
            classification: detectedType === 'Assignment brief' ? 'assignment_brief'
              : detectedType === 'Past paper' ? 'past_paper'
              : 'learning_material'
          }
        }).eq('id', material.id);
        if (error) throw error;
        material.material_type = detectedType;
        material.detected_metadata = {
          ...detectedMetadata,
          classification: detectedType === 'Assignment brief' ? 'assignment_brief'
            : detectedType === 'Past paper' ? 'past_paper'
            : 'learning_material'
        };
      }

      if (!isAssessmentDocument(material.title || '', material.material_type || '', text)) {
        // If an uploaded file was previously misclassified as an assessment, remove only
        // the assessment rows that StudyMate itself generated from that source document.
        const linkedRows = assignmentRows.filter(row => row.source_material_id === material.id);
        for (const linkedRow of linkedRows) {
          const description = String(linkedRow.description || '');
          const generatedFromBrief =
            /recovered from the original uploaded assignment brief|deadline extracted from the original brief|automatically recovered from an uploaded assessment document|possible deadline was found in the uploaded brief|official deadline could not be confirmed from the extracted text/i.test(description);
          if (!generatedFromBrief) continue;
          const { error } = await supabase.from('assignments').delete()
            .eq('id', linkedRow.id);
          if (error) throw error;
          const index = assignmentRows.findIndex(row => row.id === linkedRow.id);
          if (index >= 0) assignmentRows.splice(index, 1);
        }
        continue;
      }

      const detectedKind = detectAssignmentKind(material.title || '', text);
      const deadlines = detectAssignmentDeadlines(text).map(item =>
        item.label === 'Assignment' && detectedKind !== 'Assignment'
          ? { ...item, label: detectedKind === 'Written report' ? 'Written Report' : detectedKind }
          : item
      );
      const linkedAssignments = assignmentRows.filter(row => row.source_material_id === material.id);
      const linkedAssignment = linkedAssignments[0];
      const deadlineDescription = deadlines.length
        ? 'Deadlines were extracted from the original uploaded brief. Please verify each date against the official document.'
        : 'No unambiguous official deadline was extracted. Open the original brief and enter the confirmed date.';
      const baseDescription = 'Recovered from the original uploaded assignment brief. ' + deadlineDescription;
      const stalePattern = /document processor failed|imported from your uploaded assignment brief|automatically recovered from an uploaded assessment document|no single unambiguous deadline was detected/i;

      for (const linkedRow of linkedAssignments) {
        const needsCourse = linkedRow.course_id !== material.course_id;
        const needsDescription = stalePattern.test(String(linkedRow.description || ''));
        if (!needsCourse && !needsDescription) continue;
        const { error } = await supabase.from('assignments').update({
          ...(needsCourse ? { course_id: material.course_id } : {}),
          ...(needsDescription ? { description: baseDescription } : {})
        }).eq('id', linkedRow.id);
        if (error) throw error;
        if (needsCourse) linkedRow.course_id = material.course_id;
        if (needsDescription) linkedRow.description = baseDescription;
        assignmentsRepaired++;
      }

      if (!deadlines.length) {
        if (!linkedAssignment) {
          const { data, error } = await supabase.from('assignments').insert({
            user_id: targetUserId, course_id: material.course_id, source_material_id: material.id,
            title: material.title, description: baseDescription, due_at: null, status: 'not_started'
          }).select('id, course_id, source_material_id, title, description, due_at, status').single();
          if (error) throw error;
          if (data) assignmentRows.push(data);
          assignmentsAdded++;
        }
        continue;
      }

      // Match each extracted deadline to an existing assignment by date or task label.
      // Never rename the source-linked row to a different component or overwrite a saved date.
      const usedAssignmentIds = new Set<string>();
      for (const deadline of deadlines) {
        const dateKey = deadline.dueAt.slice(0, 10);
        const labelPattern = deadline.label === 'In-class Essay' ? /essay/i
          : deadline.label === 'Written Report' ? /report/i
          : deadline.label === 'Presentation' ? /presentation/i
          : deadline.label === 'Coursework' ? /coursework/i
          : deadline.label === 'Exam' ? /exam|examination|mid.?term|final/i
          : deadline.label === 'Test' ? /test|quiz/i
          : /assignment/i;
        const canMatchRow = (row: any) =>
          row.course_id === material.course_id &&
          (!row.source_material_id || row.source_material_id === material.id) &&
          !usedAssignmentIds.has(row.id);
        let candidate = assignmentRows.find(row => canMatchRow(row) && labelPattern.test(String(row.title || '')));
        if (!candidate && linkedAssignment && canMatchRow(linkedAssignment) &&
            linkedAssignment.due_at && String(linkedAssignment.due_at).slice(0, 10) === dateKey) {
          candidate = linkedAssignment;
        }

        const taskTitle = (courses.find(course => course.id === material.course_id)?.title || 'Course') + ' — ' + deadline.label;
        if (candidate) {
          usedAssignmentIds.add(candidate.id);
          const needsDate = !candidate.due_at;
          const needsCourse = candidate.course_id !== material.course_id;
          const needsTitle = !String(candidate.title || '').toLowerCase().includes(deadline.label.toLowerCase());
          const needsDescription = stalePattern.test(String(candidate.description || ''));
          if (needsDate || needsCourse || needsTitle || needsDescription) {
            const { error } = await supabase.from('assignments').update({
              ...(needsDate ? { due_at: deadline.dueAt } : {}),
              ...(needsCourse ? { course_id: material.course_id } : {}),
              ...(!candidate.source_material_id ? { source_material_id: material.id } : {}),
              ...(needsTitle && candidate.id === linkedAssignment?.id ? { title: taskTitle } : {}),
              ...(needsDescription ? { description: baseDescription } : {})
            }).eq('id', candidate.id);
            if (error) throw error;
            if (needsDate) candidate.due_at = deadline.dueAt;
            if (needsCourse) candidate.course_id = material.course_id;
            if (!candidate.source_material_id) candidate.source_material_id = material.id;
            if (needsTitle && candidate.id === linkedAssignment?.id) candidate.title = taskTitle;
            if (needsDescription) candidate.description = baseDescription;
            assignmentsRepaired++;
          }
          continue;
        }

        const { data, error } = await supabase.from('assignments').insert({
          user_id: targetUserId,
          course_id: material.course_id,
          source_material_id: material.id,
          title: taskTitle,
          description: 'Separate ' + deadline.label.toLowerCase() + ' deadline extracted from the original brief. Open the original brief in Lecture Library to review the full requirements.',
          due_at: deadline.dueAt,
          status: 'not_started'
        }).select('id, course_id, source_material_id, title, description, due_at, status').single();
        if (error) throw error;
        if (data) {
          assignmentRows.push(data);
          usedAssignmentIds.add(data.id);
        }
        assignmentsAdded++;
      }
    }

    const materialById = new Map(materials.map(material => [material.id, material] as const));
    const notesByCourse = new Map(notesRows.map(note => [note.course_id, note] as const));

    // Remove assessment sections and sections whose source belongs to another course.
    for (const note of notesRows) {
      const body = note.body && typeof note.body === 'object' ? note.body as any : {};
      const sections = Array.isArray(body.sections) ? body.sections : [];
      const keptSections = sections.filter((section: any) => {
        const source = materialById.get(String(section.sourceMaterialId || ''));
        if (source) {
          return source.course_id === note.course_id &&
            isMasterNotesMaterialType(source.material_type || '', source.title || '', source.content_text || '');
        }
        return isMasterNotesMaterialType(section.materialType || '', section.sourceTitle || section.title || '', '');
      }).map((section: any) => {
        const source = materialById.get(String(section.sourceMaterialId || ''));
        // Backfill the extracted teaching content into older Master Notes sections
        // so the reader becomes a real consolidated study document, not just summaries.
        if (source && source.content_text && (
          section.structureVersion !== 3 ||
          section.content !== source.content_text ||
          (Array.isArray(section.topicBlocks) && section.topicBlocks.some((block: any) => isExcludedMasterNotesActivity(String(block.title || ''))))
        )) {
          notesRebuilt++;
          return buildStudyNotes(String(source.content_text), cleanDocumentTitle(source.title || section.sourceTitle || section.title), source.material_type || section.materialType, source.week_label || section.weekLabel || null, source.id);
        }
        if (source) {
          const cleanTitle = cleanDocumentTitle(source.title || section.sourceTitle || section.title || 'Course topic');
          if (section.title !== cleanTitle || section.sourceTitle !== cleanTitle) {
            return { ...section, title: cleanTitle, sourceTitle: cleanTitle, weekLabel: source.week_label || section.weekLabel || null };
          }
        }
        return section;
      });
      const sectionsChanged = keptSections.length !== sections.length ||
        keptSections.some((section: any, index: number) => section !== sections[index]);
      if (!sectionsChanged) continue;
      const cleanedBody = { ...body, generatedAt: new Date().toISOString(), sourceCount: keptSections.length, sections: keptSections, ...(body.aiStudyGuide ? { aiStudyGuideStale: true } : {}) };
      const { error } = await supabase.from('master_notes').update({
        body: cleanedBody,
        revision: (note.revision || 0) + 1
      }).eq('id', note.id);
      if (error) throw error;
      note.body = cleanedBody;
      note.revision = (note.revision || 0) + 1;
      notesCleaned += sections.length - keptSections.length;
    }

    // Restore only eligible lecture-note and presentation materials to Master Notes.
    for (const material of materials) {
      const text = String(material.content_text || '');
      if (text.length < 40 || !isMasterNotesMaterialType(material.material_type || '', material.title || '', text)) continue;
      const existingNote = notesByCourse.get(material.course_id);
      const existingBody = existingNote?.body && typeof existingNote.body === 'object' ? existingNote.body as any : {};
      const sections = Array.isArray(existingBody.sections) ? existingBody.sections as GeneratedNoteSection[] : [];
      if (sections.some(section => section.sourceMaterialId === material.id)) continue;
      const newSection = buildStudyNotes(text, material.title, material.material_type, material.week_label || null, material.id);
      const mergedSections = [...sections, newSection].sort(compareNoteSections);
      const noteBody = { ...existingBody, format: 'studymate-master-notes-v1', generatedAt: new Date().toISOString(), sourceCount: mergedSections.length, sections: mergedSections, ...(existingBody.aiStudyGuide ? { aiStudyGuideStale: true } : {}) };
      if (existingNote) {
        const { error } = await supabase.from('master_notes').update({
          body: noteBody, revision: (existingNote.revision || 0) + 1
        }).eq('id', existingNote.id);
        if (error) throw error;
        existingNote.body = noteBody;
        existingNote.revision = (existingNote.revision || 0) + 1;
      } else {
        const { data, error } = await supabase.from('master_notes').insert({
          user_id: targetUserId, course_id: material.course_id,
          title: (courses.find(course => course.id === material.course_id)?.title || 'Course') + ' — Master Notes',
          body: noteBody, revision: 1
        }).select('id, course_id, title, body, revision').single();
        if (error) throw error;
        if (data) {
          notesByCourse.set(material.course_id, data);
          notesRows.push(data);
        }
      }
      notesAdded++;
    }

    return { assignmentsAdded, assignmentsRepaired, coursesCorrected, notesCleaned, notesAdded, notesRebuilt };
  }
  async function refreshWorkspace() {
    if (refreshing) return;
    if (!isManager || !userId) {
      setSyncRevision(value => value + 1);
      setRefreshMessage('Shared classroom refreshed.');
      return;
    }
    setRefreshing(true);
    setRefreshMessage('Checking your documents and organising your workspace…');
    setWorkspaceError('');
    setCoursesError('');
    try {
      const result = await reconcileWorkspaceData(userId);
      setSyncRevision(value => value + 1);
      setRefreshMessage(
        result.assignmentsAdded || result.assignmentsRepaired || result.coursesCorrected || result.notesCleaned || result.notesAdded || result.notesRebuilt
          ? 'Refresh complete — added ' + result.assignmentsAdded + ' assignment(s), repaired ' + result.assignmentsRepaired + ', corrected ' + result.coursesCorrected + ' course match(es), restored ' + result.notesAdded + ' learning-note section(s), rebuilt ' + result.notesRebuilt + ' chapter(s) into structured study notes, and removed ' + result.notesCleaned + ' assessment section(s) from Master Notes.'
          : 'Refresh complete — your workspace is up to date.'
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Please try again.';
      setRefreshMessage('Refresh could not finish: ' + detail);
    } finally {
      setRefreshing(false);
    }
  }

  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState('');
  const COURSE_SELECTION_KEY = 'studymate-selected-courses-v1';
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem(COURSE_SELECTION_KEY) || '[]'); } catch { return []; }
  });
  const [courseSelectionOpen, setCourseSelectionOpen] = useState(false);
  const [courseSelectionDraft, setCourseSelectionDraft] = useState<string[]>([]);
  const [courseSelectionMessage, setCourseSelectionMessage] = useState('');
  const [courseSelectionInitialized, setCourseSelectionInitialized] = useState(false);
  // Managers work across the full course catalogue; student course choices
  // remain local to each browser and are never overwritten by manager access.
  const visibleCourses = useMemo(() => isManager ? courses : courses.filter(course => selectedCourseIds.includes(course.id)), [courses, selectedCourseIds, isManager]);
  const visibleCourseIds = useMemo(() => new Set(visibleCourses.map(course => course.id)), [visibleCourses]);

  useEffect(() => {
    if (isManager) {
      setCourseSelectionOpen(false);
      setCourseSelectionMessage('');
      setCourseSelectionInitialized(true);
      return;
    }
    if (!courses.length || courseSelectionInitialized) return;
    const validSaved = selectedCourseIds.filter(id => courses.some(course => course.id === id)).slice(0, 4);
    if (validSaved.length) {
      setSelectedCourseIds(validSaved);
      setCourseSelectionInitialized(true);
      if (validSaved.length < Math.min(4, courses.length)) { setCourseSelectionDraft(validSaved); setCourseSelectionOpen(true); }
    } else if (courses.length <= 4) {
      setSelectedCourseIds(courses.map(course => course.id));
      setCourseSelectionInitialized(true);
    } else {
      setCourseSelectionDraft([]);
      setCourseSelectionOpen(true);
      setCourseSelectionInitialized(true);
    }
  }, [courses, courseSelectionInitialized, isManager]);
  useEffect(() => {
    if (!courseSelectionInitialized || !selectedCourseIds.length) return;
    try { window.localStorage.setItem(COURSE_SELECTION_KEY, JSON.stringify(selectedCourseIds)); } catch {}
  }, [selectedCourseIds, courseSelectionInitialized]);
  function saveCourseSelection() {
    if (courseSelectionDraft.length !== Math.min(4, courses.length)) { setCourseSelectionMessage('Please select exactly four courses to continue.'); return; }
    setSelectedCourseIds(courseSelectionDraft);
    setCourseSelectionMessage('');
    setCourseSelectionOpen(false);
    setAssignmentCourseFilter('');
    if (selectedCourseId && !courseSelectionDraft.includes(selectedCourseId)) setSelectedCourseId(null);
    if (studyRoomCourseId && !courseSelectionDraft.includes(studyRoomCourseId)) setStudyRoomCourseId('');
  }


  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [courseSection, setCourseSection] = useState<CourseSection>('overview');
  const [masterNotesMinimized, setMasterNotesMinimized] = useState(false);
  const [masterNotesExpanded, setMasterNotesExpanded] = useState(true);

  const [assignments, setAssignments] = useState<any[]>([]);
  const [tutorials, setTutorials] = useState<any[]>([]);
  const [masterNotes, setMasterNotes] = useState<any | null>(null);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [masterGuideLoading, setMasterGuideLoading] = useState(false);
  const [masterGuideError, setMasterGuideError] = useState('');
  const [masterGuideProgress, setMasterGuideProgress] = useState('');
  const autoMasterGuideStartedRef = useRef<Set<string>>(new Set());
  const [masterSlideIndex, setMasterSlideIndex] = useState(0);
  const [masterNotesSearch, setMasterNotesSearch] = useState('');
  const deferredMasterNotesSearch = useDeferredValue(masterNotesSearch);
  const [masterNotesRevisionInfoOpen, setMasterNotesRevisionInfoOpen] = useState(false);
  const [masterNotesRevisionRefreshing, setMasterNotesRevisionRefreshing] = useState(false);
  const [masterNotesPdfStatus, setMasterNotesPdfStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [masterNotesActionMessage, setMasterNotesActionMessage] = useState('');
  const masterNotesPdfModuleRef = useRef<typeof import('jspdf') | null>(null);

  // Preload jsPDF while the notes reader is opening. Waiting for a dynamic
  // import after an iPhone tap can lose Safari's transient download permission.
  useEffect(() => {
    const readerOpen = page === 'Course Workspace' && courseSection === 'notes' && !masterNotesMinimized;
    document.documentElement.classList.toggle('studymate-master-notes-open', readerOpen);
    return () => document.documentElement.classList.remove('studymate-master-notes-open');
  }, [page, courseSection, masterNotesMinimized]);

  useEffect(() => {
    const sections = masterNotes?.body?.sections;
    if (!Array.isArray(sections) || sections.length === 0) {
      masterNotesPdfModuleRef.current = null;
      setMasterNotesPdfStatus('idle');
      return;
    }
    let active = true;
    setMasterNotesPdfStatus('loading');
    import('jspdf')
      .then(module => {
        if (!active) return;
        masterNotesPdfModuleRef.current = module;
        setMasterNotesPdfStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        masterNotesPdfModuleRef.current = null;
        setMasterNotesPdfStatus('error');
        setMasterNotesActionMessage('PDF tools could not be loaded. Close and reopen Master Notes, then try again.');
      });
    return () => { active = false; };
  }, [masterNotes?.id, masterNotes?.revision, masterNotes?.body?.sections?.length]);
  const [allAssignments, setAllAssignments] = useState<any[]>([]);
  const visibleAssignments = useMemo(() => allAssignments.filter(item => visibleCourseIds.has(item.course_id)), [allAssignments, visibleCourseIds]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [assignmentCourseFilter, setAssignmentCourseFilter] = useState<string>('');
  const [assignmentHelpCourseId, setAssignmentHelpCourseId] = useState('');
  const [assignmentHelpPrompt, setAssignmentHelpPrompt] = useState('');
  const assignmentModalRef = useRef<HTMLElement | null>(null);
  const assignmentModalCloseRef = useRef<HTMLButtonElement | null>(null);
  const courseWorkspaceRef = useRef<HTMLElement | null>(null);
  const courseWorkspaceCloseRef = useRef<HTMLButtonElement | null>(null);
  const [studyRoomNotes, setStudyRoomNotes] = useState<any[]>([]);
  const [studyRoomCourseId, setStudyRoomCourseId] = useState('');
  const [studyRoomLoading, setStudyRoomLoading] = useState(false);
  const [studyRoomError, setStudyRoomError] = useState('');
  const [studyRoomCardIndex, setStudyRoomCardIndex] = useState(0);
  const [studyRoomCardRevealed, setStudyRoomCardRevealed] = useState(false);
  const [aiStudyGuide, setAiStudyGuide] = useState<any | null>(null);
  const [aiStudyLoading, setAiStudyLoading] = useState(false);
  const [aiStudyError, setAiStudyError] = useState('');
  const [quizQuestionIndex, setQuizQuestionIndex] = useState(0);
  const [quizAnswerRevealed, setQuizAnswerRevealed] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [quizComplete, setQuizComplete] = useState(false);
  const [aiChatMessages, setAiChatMessages] = useState<AiChatMessage[]>([]);
  const [pptPreviewMessage, setPptPreviewMessage] = useState<AiChatMessage | null>(null);
  const [pptPreviewIndex, setPptPreviewIndex] = useState(0);
  const [pptThemeId, setPptThemeId] = useState<string>(DEFAULT_AI_PPT_THEME_ID);
  const activePptTheme = useMemo(() => AI_PPT_THEMES.find(theme => theme.id === pptThemeId) || AI_PPT_THEMES[0], [pptThemeId]);
  const [documentPreviewMessage, setDocumentPreviewMessage] = useState<AiChatMessage | null>(null);
  const [documentPreviewFormat, setDocumentPreviewFormat] = useState<'docx' | 'pdf'>('docx');
  const pptPreviewSlides = useMemo(() => pptPreviewMessage ? parsePowerPointSlides(pptPreviewMessage.content) : [], [pptPreviewMessage]);
  const activePptPreviewSlide = pptPreviewSlides[pptPreviewIndex] || null;
  const activePptPreviewVisual = activePptPreviewSlide?.visual || null;
  const activePptPreviewVisualItems = activePptPreviewVisual?.items || [];
  const activePptPreviewBars = activePptPreviewVisual?.bars || [];
  const maxPptPreviewBarValue = Math.max(1, ...activePptPreviewBars.map(bar => bar.value));
  const [aiChatInput, setAiChatInput] = useState('');
  // This summary stays in React state for the current chat only.
  // It is never loaded from or written to persistent chat-history storage.
  const [aiChatMemorySummary, setAiChatMemorySummary] = useState('');
  const aiChatMemoryClientId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    // Stable browser-profile ID for Academic Tools progress only.
    // Chat transcripts remain in React state and are never persisted.
    const identity = userId ? 'user-' + userId : 'shared-classroom';
    const key = 'studymate-ai-chat-memory-client-v1:' + identity;
    try {
      const existing = window.localStorage.getItem(key);
      if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) return existing;
      const value = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
            const random = Math.random() * 16 | 0;
            return (char === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
          });
      window.localStorage.setItem(key, value);
      return value;
    } catch {
      return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '';
    }
  }, [userId]);
  const [aiChatInputFocused, setAiChatInputFocused] = useState(false);
  // Capture the full usable viewport before an iOS keyboard opens. Some
  // installed WKWebViews shrink both innerHeight and visualViewport together,
  // so comparing only those two live values misses the keyboard transition.
  const aiChatViewportBaselineRef = useRef(
    typeof window !== 'undefined'
      ? Math.max(window.innerHeight, window.screen?.height || 0)
      : 0
  );
  const [aiChatAttachments, setAiChatAttachments] = useState<AiChatAttachment[]>([]);
  const [aiChatFilesProcessing, setAiChatFilesProcessing] = useState(false);
  const [aiChatLoading, setAiChatLoading] = useState(false);
  const [aiChatError, setAiChatError] = useState('');
  const [aiVoiceListening, setAiVoiceListening] = useState(false);
  const [aiVoiceRecording, setAiVoiceRecording] = useState(false);
  const [aiVoiceTranscribing, setAiVoiceTranscribing] = useState(false);
  const [aiVoiceSupported, setAiVoiceSupported] = useState(false);
  const speechRecognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceBaseTextRef = useRef('');
  const voiceFinalTextRef = useRef('');
  const aiChatFileInputRef = useRef<HTMLInputElement | null>(null);
  const [aiChatBubbleOpen, setAiChatBubbleOpen] = useState(false);
  const [aiChatContextCourseId, setAiChatContextCourseId] = useState<string | null>(null);
  const [aiChatStudyContext, setAiChatStudyContext] = useState<{ title: string; content: string; mode?: 'master_notes'; sourceMaterialIds?: string[] } | null>(null);
  const [aiBubblePosition, setAiBubblePosition] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('studymate-ai-bubble-position-v1') || 'null');
      if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y)) return null;
      const mobile = window.matchMedia('(max-width: 700px)').matches;
      const safeBottom = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 34 : 0;
      const bubbleSize = mobile ? 54 : 62;
      const bottomReserve = mobile ? 91 + safeBottom : 18;
      const visibleWidth = window.visualViewport?.width ?? window.innerWidth;
      const visibleHeight = window.visualViewport?.height ?? window.innerHeight;
      return {
        x: Math.max(8, Math.min(visibleWidth - bubbleSize - 8, saved.x)),
        y: Math.max(8, Math.min(visibleHeight - bubbleSize - bottomReserve, saved.y))
      };
    } catch { return null; }
  });
  const aiBubbleDrag = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number; currentX: number; currentY: number; moved: boolean } | null>(null);
  const aiChatBubbleRef = useRef<HTMLButtonElement | null>(null);
  const suppressAiBubbleClick = useRef(false);
  const [aiBubbleDragging, setAiBubbleDragging] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const aiChatInputRef = useRef<HTMLTextAreaElement | null>(null);
  const aiChatMessagesRef = useRef<HTMLDivElement | null>(null);
  const aiChatStickToBottomRef = useRef(true);
  const aiChatKeyboardWasOpenRef = useRef(false);
  const closeAiChat = () => {
    // Explicitly blur before hiding the panel. iOS otherwise keeps its native
    // Previous / Next / Done accessory row attached to a detached textarea.
    aiChatInputRef.current?.blur();
    aiChatKeyboardWasOpenRef.current = false;
    document.documentElement.classList.remove('studymate-keyboard-open');
    document.documentElement.style.setProperty('--studymate-keyboard-accessory-height', '0px');
    setAiChatInputFocused(false);
    setAiChatBubbleOpen(false);
  };
  useEffect(() => {
    const nativeSpeech = typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    const recordedSpeech = typeof navigator !== 'undefined' && typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices);
    setAiVoiceSupported(nativeSpeech || recordedSpeech);
    return () => {
      try { speechRecognitionRef.current?.abort?.(); } catch { /* Recognition may already be closed. */ }
      try { mediaRecorderRef.current?.stop(); } catch { /* Recorder may already be closed. */ }
      mediaStreamRef.current?.getTracks().forEach(track => track.stop());
      speechRecognitionRef.current = null;
      mediaRecorderRef.current = null;
      mediaStreamRef.current = null;
    };
  }, []);

  // Treat the immersive AI sheet like a native full-screen app on iOS.
  // Freeze the document behind it so focusing the composer never scrolls Home.
  useEffect(() => {
    if (!aiChatBubbleOpen) return;
    const body = document.body;
    const root = document.documentElement;
    const savedScrollY = window.scrollY || root.scrollTop || 0;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      height: body.style.height,
      overflow: body.style.overflow,
      rootHeight: root.style.height,
      rootOverflow: root.style.overflow,
      overscroll: root.style.overscrollBehavior
    };
    root.classList.add('studymate-chat-open');
    // Lock both scrolling surfaces. On iOS Home Screen WebKit, hiding overflow
    // alone is insufficient: focusing a textarea can still move the document
    // when the visual viewport contracts for the software keyboard.
    root.style.height = '100%';
    root.style.overflow = 'hidden';
    root.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.height = '100%';
    body.style.overflow = 'hidden';
    const keepDocumentPinned = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    window.addEventListener('scroll', keepDocumentPinned, { passive: true });
    window.visualViewport?.addEventListener('scroll', keepDocumentPinned, { passive: true });
    const stopBackgroundTouch = (event: TouchEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.floating-ai-chat-messages')) return;
      if (target instanceof Element && target.closest('.floating-ai-chat-composer')) return;
      if (target instanceof Element && target.closest('.sm-ppt-preview-content')) return;
      if (target instanceof Element && target.closest('.sm-doc-preview-content')) return;
      event.preventDefault();
    };
    document.addEventListener('touchmove', stopBackgroundTouch, { passive: false });
    return () => {
      document.removeEventListener('touchmove', stopBackgroundTouch);
      root.classList.remove('studymate-chat-open');
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.left = previous.left;
      body.style.right = previous.right;
      window.removeEventListener('scroll', keepDocumentPinned);
      window.visualViewport?.removeEventListener('scroll', keepDocumentPinned);
      body.style.width = previous.width;
      body.style.height = previous.height;
      body.style.overflow = previous.overflow;
      root.style.height = previous.rootHeight;
      root.style.overflow = previous.rootOverflow;
      root.style.overscrollBehavior = previous.overscroll;
      window.scrollTo(0, savedScrollY);
    };

  }, [aiChatBubbleOpen]);

  // Use native back navigation instead of a second close button in the chat.
  // The iPhone edge-swipe, Android/browser Back and Escape all dismiss this overlay.
  useEffect(() => {
    if (!aiChatBubbleOpen) return;
    const previousState = window.history.state;
    const marker = 'studymate-ai-chat-overlay';
    window.history.pushState({
      ...(previousState && typeof previousState === 'object' ? previousState : {}),
      __studymateAiChatOverlay: marker
    }, '', window.location.href);

    let edgeStart: { x: number; y: number } | null = null;
    const handlePopState = () => closeAiChat();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAiChat();
    };
    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      edgeStart = touch && touch.clientX <= 22
        ? { x: touch.clientX, y: touch.clientY }
        : null;
    };
    const handleTouchEnd = (event: TouchEvent) => {
      if (!edgeStart) return;
      const touch = event.changedTouches[0];
      const deltaX = touch.clientX - edgeStart.x;
      const deltaY = Math.abs(touch.clientY - edgeStart.y);
      edgeStart = null;
      if (deltaX >= 92 && deltaY <= 76) closeAiChat();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      // A close initiated inside the app should not leave an extra history entry.
      if (window.history.state?.__studymateAiChatOverlay === marker) {
        window.history.replaceState(previousState, '', window.location.href);
      }
    };
  }, [aiChatBubbleOpen]);

  // Track the actually visible viewport so the chat composer stays above
  // the iOS/Android on-screen keyboard, including browser chrome changes.
  useEffect(() => {
    const viewport = window.visualViewport;
    const updateVisibleViewport = () => {
      const layoutHeight = window.innerHeight;
      const top = Math.max(0, viewport?.offsetTop ?? 0);
      // Use the smaller viewport measurement so the fixed sheet follows the
      // actual visible region when WebKit resizes either viewport or both.
      const reportedVisualHeight = viewport?.height ?? layoutHeight;
      const height = Math.max(1, Math.min(reportedVisualHeight, layoutHeight - top));
      const root = document.documentElement;
      root.style.setProperty('--studymate-visual-height', height + 'px');
      root.style.setProperty('--studymate-visual-top', top + 'px');
      const isiOSWebKit = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const screenHeight = window.screen?.height || 0;
      const baselineHeight = Math.max(aiChatViewportBaselineRef.current, screenHeight);
      const keyboardThreshold = Math.max(100, baselineHeight * 0.12);
      const viewportSuggestsKeyboard = baselineHeight - height > keyboardThreshold;

      // Focus is not proof that the software keyboard is still visible. iOS can
      // hide the keyboard while keeping the textarea focused, leaving its
      // native Previous / Next / Done row stranded over the Home composer.
      // The viewport transition is the source of truth on iOS; other browsers
      // retain a focus fallback for engines without the iOS viewport contract.
      const keyboardOpen = !!aiChatBubbleOpen && (
        viewportSuggestsKeyboard || (aiChatInputFocused && !isiOSWebKit)
      );
      root.classList.toggle('studymate-keyboard-open', keyboardOpen);

      // The visible viewport already ends above the keyboard and its native
      // assistant bar. A second 48px inset double-counts that system UI and
      // pushes the composer too far upward.
      root.style.setProperty('--studymate-keyboard-accessory-height', '0px');

      if (keyboardOpen) {
        aiChatKeyboardWasOpenRef.current = true;
      } else if (aiChatKeyboardWasOpenRef.current) {
        aiChatKeyboardWasOpenRef.current = false;
        // If the user dismisses the keyboard using iOS accessory controls, the
        // textarea may remain focused. Blur it after the viewport expands.
        requestAnimationFrame(() => {
          const currentViewport = window.visualViewport;
          const currentTop = Math.max(0, currentViewport?.offsetTop ?? 0);
          const currentLayoutHeight = window.innerHeight;
          const currentVisualHeight = currentViewport?.height ?? currentLayoutHeight;
          const currentHeight = Math.max(1, Math.min(currentVisualHeight, currentLayoutHeight - currentTop));
          const currentBaseline = Math.max(aiChatViewportBaselineRef.current, window.screen?.height || 0);
          const stillKeyboardVisible = currentBaseline - currentHeight > Math.max(100, currentBaseline * 0.12);
          if (!stillKeyboardVisible && document.activeElement === aiChatInputRef.current) {
            aiChatInputRef.current?.blur();
          }
        });
      }

      if (!aiChatInputFocused && !keyboardOpen) {
        aiChatViewportBaselineRef.current = Math.max(layoutHeight, reportedVisualHeight, screenHeight);
      }
    };
    updateVisibleViewport();
    viewport?.addEventListener('resize', updateVisibleViewport);
    viewport?.addEventListener('scroll', updateVisibleViewport);
    window.addEventListener('resize', updateVisibleViewport);
    return () => {
      viewport?.removeEventListener('resize', updateVisibleViewport);
      viewport?.removeEventListener('scroll', updateVisibleViewport);
      window.removeEventListener('resize', updateVisibleViewport);
      document.documentElement.classList.remove('studymate-keyboard-open');
      document.documentElement.style.removeProperty('--studymate-visual-height');
      document.documentElement.style.removeProperty('--studymate-visual-top');
      document.documentElement.style.removeProperty('--studymate-keyboard-accessory-height');
    };
  }, [aiChatBubbleOpen, aiChatInputFocused]);
  useEffect(() => {
    const input = aiChatInputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }, [aiChatInput]);
  useEffect(() => {
    const panel = aiChatMessagesRef.current;
    if (!panel || !aiChatStickToBottomRef.current) return;
    // Batch scroll updates to the next paint. Never fight a student who has
    // scrolled up to read an earlier part of a long answer.
    const frame = window.requestAnimationFrame(() => {
      if (aiChatStickToBottomRef.current && panel.isConnected) {
        panel.scrollTop = panel.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [aiChatMessages, aiChatLoading, aiChatError]);
  useEffect(() => {
    if (aiBubblePosition) { try { window.localStorage.setItem('studymate-ai-bubble-position-v1', JSON.stringify(aiBubblePosition)); } catch {} }
  }, [aiBubblePosition]);
  // Keep the saved floating chat control reachable after rotation or resize.
  useEffect(() => {
    const clampBubble = () => {
      if (!aiBubblePosition) return;
      const width = aiChatBubbleRef.current?.offsetWidth || 58;
      const height = aiChatBubbleRef.current?.offsetHeight || 58;
      const visibleWidth = window.visualViewport?.width ?? window.innerWidth;
      const visibleHeight = window.visualViewport?.height ?? window.innerHeight;
      const mobile = window.matchMedia('(max-width: 700px)').matches;
      const safeBottom = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 34 : 0;
      const bottomReserve = mobile ? 91 + safeBottom : 18;
      setAiBubblePosition(current => current ? ({
        x: Math.max(8, Math.min(visibleWidth - width - 8, current.x)),
        y: Math.max(8, Math.min(visibleHeight - height - bottomReserve, current.y))
      }) : null);
    };
    window.addEventListener('resize', clampBubble);
    window.visualViewport?.addEventListener('resize', clampBubble);
    return () => {
      window.removeEventListener('resize', clampBubble);
      window.visualViewport?.removeEventListener('resize', clampBubble);
    };
  }, [aiBubblePosition]);
  useEffect(() => {
    const move = (event: PointerEvent) => {
      const drag = aiBubbleDrag.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 5) {
        drag.moved = true;
        setAiBubbleDragging(true);
      }
      if (!drag.moved) return;
      const bubble = aiChatBubbleRef.current;
      const bubbleWidth = bubble?.offsetWidth || 50;
      const bubbleHeight = bubble?.offsetHeight || 50;
      drag.currentX = Math.max(8, Math.min(window.innerWidth - bubbleWidth - 8, drag.originX + dx));
      drag.currentY = Math.max(8, Math.min(window.innerHeight - bubbleHeight - 8, drag.originY + dy));
      if (bubble) {
        bubble.classList.add('is-detached');
        bubble.style.position = 'fixed';
        bubble.style.left = drag.currentX + 'px';
        bubble.style.top = drag.currentY + 'px';
        bubble.style.right = 'auto';
        bubble.style.bottom = 'auto';
      }
    };
    const up = (event: PointerEvent) => {
      const drag = aiBubbleDrag.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      suppressAiBubbleClick.current = drag.moved;
      aiBubbleDrag.current = null;
      if (drag.moved) {
        const bubble = aiChatBubbleRef.current;
        const bubbleWidth = bubble?.offsetWidth || 66;
        const bubbleHeight = bubble?.offsetHeight || 66;
        const edgeInset = window.matchMedia('(max-width: 700px)').matches ? 14 : 18;
        const targetX = drag.currentX + bubbleWidth / 2 < window.innerWidth / 2
          ? edgeInset
          : Math.max(edgeInset, window.innerWidth - bubbleWidth - edgeInset);
        const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
        const safeBottom = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 34 : 0;
        const bottomReserve = window.matchMedia('(max-width: 700px)').matches ? 91 + safeBottom : edgeInset;
        const targetY = Math.max(edgeInset, viewportHeight - bubbleHeight - bottomReserve);

        // Persist the resting position, then spring from the exact release point
        // to the nearest edge. The drag itself stays direct and latency-free.
        setAiBubblePosition({ x: targetX, y: targetY });
        if (bubble) {
          window.requestAnimationFrame(() => {
            if (!bubble.isConnected) return;
            bubble.style.left = drag.currentX + 'px';
            bubble.style.top = drag.currentY + 'px';
            void animateMotion(
              bubble,
              { left: targetX + 'px', top: targetY + 'px' },
              { type: 'spring', stiffness: 460, damping: 38, mass: 0.72 },
            ).finished.catch(() => undefined);
          });
        }
      }
      setAiBubbleDragging(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, []);

  const [studyPreferences, setStudyPreferences] = useState(() => {
    const defaults = { level: 'intermediate', explanation: 'step-by-step', goal: 'understanding', detail: 'balanced' };
    try {
      const saved = JSON.parse(window.localStorage.getItem('studymate-learning-preferences-v1') || 'null');
      return { ...defaults, ...(saved && typeof saved === 'object' ? saved : {}) };
    } catch { return defaults; }
  });

  // Keep each learner's chosen study approach on this device; no student account is required.
  useEffect(() => {
    try { window.localStorage.setItem('studymate-learning-preferences-v1', JSON.stringify(studyPreferences)); }
    catch { /* Storage restrictions must not prevent studying. */ }
  }, [studyPreferences]);


  const [libraryMaterials, setLibraryMaterials] = useState<any[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [showCreateCourse, setShowCreateCourse] = useState(false);
  const [uploadCourseId, setUploadCourseId] = useState('');
  const uploadFileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadRecoveryReady, setUploadRecoveryReady] = useState(false);
  const resumePendingUploadsRef = useRef(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [librarySearch, setLibrarySearch] = useState('');
  const deferredLibrarySearch = useDeferredValue(librarySearch);
  const [libraryFolderFilter, setLibraryFolderFilter] = useState<'all' | 'notes' | 'assessments' | 'readings'>('all');
  const [processingStep, setProcessingStep] = useState('');

  const activeNavPage: Page = page === 'Course Workspace' ? 'My Courses' : page;

  const selectedCourse = useMemo(
    () => courses.find(course => course.id === selectedCourseId) ?? null,
    [courses, selectedCourseId]
  );
  const selectedAssignment = useMemo(
    () => allAssignments.find(item => item.id === selectedAssignmentId) ?? assignments.find(item => item.id === selectedAssignmentId) ?? null,
    [allAssignments, assignments, selectedAssignmentId]
  );
  const autoOrganizedUserRef = useRef<string | null>(null);

  // Keep the course window keyboard-accessible and prevent background scrolling.
  useEffect(() => {
    if (page !== 'Course Workspace' || !selectedCourseId) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    courseWorkspaceCloseRef.current?.focus();

    const handleCourseDialogKeyDown = (event: KeyboardEvent) => {
      // The assignment dialog is layered above this one; let its own handler manage keys.
      if (selectedAssignmentId) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeCourseWorkspace();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = courseWorkspaceRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !courseWorkspaceRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !courseWorkspaceRef.current?.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleCourseDialogKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleCourseDialogKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [page, selectedCourseId, selectedAssignmentId]);

  // Keep assignment details keyboard-accessible: focus the dialog, trap Tab, and close on Escape.
  useEffect(() => {
    if (!selectedAssignmentId) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    assignmentModalCloseRef.current?.focus();

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedAssignmentId(null);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = assignmentModalRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !assignmentModalRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !assignmentModalRef.current?.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [selectedAssignmentId]);

  // Restore and monitor the Supabase login session.
  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }

    let mounted = true;
    let authEventReceived = false;

    // The auth listener can deliver a newer session while getSession is still
    // resolving. Never let the initial lookup overwrite that newer auth event.
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted || authEventReceived) return;
      if (error) setMessage('Could not restore your sign-in session. Please sign in again.');
      setSession(!!data.session);
      setUserId(data.session?.user.id ?? null);
      setUserEmail(data.session?.user.email ?? '');
      setAuthReady(true);
    }).catch(() => {
      if (!mounted || authEventReceived) return;
      setMessage('Could not restore your sign-in session. Please sign in again.');
      setSession(false);
      setUserId(null);
      setUserEmail('');
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        authEventReceived = true;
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

  // Resolve the manager role from the database; never trust browser-side email checks.
  useEffect(() => {
    if (!supabase || !session || !userId) { setIsManager(false); return; }
    let cancelled = false;
    void supabase.rpc('is_studymate_manager').then(({ data, error }) => {
      if (!cancelled) setIsManager(!error && data === true);
    }, () => { if (!cancelled) setIsManager(false); });
    return () => { cancelled = true; };
  }, [session, userId]);

  useEffect(() => {
    if (page === 'Settings' && !isManager) setPage('Home');
  }, [page, isManager]);

  // Clear old local upload selections on startup; the picker always opens empty.
  useEffect(() => {
    if (!isManager || !userId) {
      setUploadRecoveryReady(false);
      return;
    }
    let cancelled = false;
    void restoreUploadRecovery(userId).then(({ files, hasPending }) => {
      if (cancelled) return;
      if (files.length) {
        setSelectedFiles(current => {
          const combined = [...files];
          for (const file of current) {
            if (!combined.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) combined.push(file);
          }
          return combined;
        });
        setUploadMessage('');
      }
      resumePendingUploadsRef.current = hasPending;
      setUploadRecoveryReady(true);
    }).catch(() => {
      if (!cancelled) {
        setUploadRecoveryReady(true);
        setUploadMessage('The saved upload queue could not be restored on this browser. Your previously uploaded documents remain safe.');
      }
    });
    return () => { cancelled = true; };
  }, [isManager, userId]);

  useEffect(() => {
    if (!uploadRecoveryReady || !resumePendingUploadsRef.current || !selectedFiles.length || !courses.length || uploadingFile) return;
    resumePendingUploadsRef.current = false;
    void processUploadQueue(selectedFiles);
  }, [uploadRecoveryReady, selectedFiles, courses.length, uploadingFile]);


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

  // Load shared classroom courses without requiring a student account.
  useEffect(() => {
    if (!supabase || !authReady) {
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
          'id, title, course_code, description, source'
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
  }, [authReady, userId, syncRevision]);


  async function createManualCourse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !isManager || !userId || !newCourseTitle.trim()) return;
    setCreatingCourse(true);
    setUploadMessage('');
    const { data, error } = await supabase.from('courses').insert({
      user_id: userId,
      title: newCourseTitle.trim(),
      course_code: newCourseCode.trim() || null,
      description: null,
      source: 'manual',
    }).select('id, title, course_code, description, source').single();
    if (error) setUploadMessage(error.message);
    else if (data) {
      setCourses(current => [...current, data].sort((a, b) => a.title.localeCompare(b.title)));
      setUploadCourseId(data.id);
      setNewCourseTitle('');
      setNewCourseCode('');
      setShowCreateCourse(false);
      setUploadMessage('Course created. You can upload its materials now.');
    }
    setCreatingCourse(false);
  }

  async function uploadLibraryFile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await processUploadQueue([...selectedFiles]);
  }

  async function processUploadQueue(files: File[]) {
    if (!files.length || uploadingFile || !userId || !supabase) return;
    setUploadingFile(true);
    setUploadMessage('');
    let completed = 0;
    const failedFiles: string[] = [];
    const duplicateFiles: string[] = [];
    const maxArchiveBytes = 22 * 1024 * 1024;
    const archiveGroups: File[][] = [];
    let currentGroup: File[] = [];
    let currentBytes = 0;
    for (const file of files) {
      if (currentGroup.length && currentBytes + file.size > maxArchiveBytes) {
        archiveGroups.push(currentGroup);
        currentGroup = [];
        currentBytes = 0;
      }
      currentGroup.push(file);
      currentBytes += file.size;
    }
    if (currentGroup.length) archiveGroups.push(currentGroup);

    try {
      const { default: JSZip } = await import('jszip');
      for (let groupIndex = 0; groupIndex < archiveGroups.length; groupIndex += 1) {
        const group = archiveGroups[groupIndex];
        const archive = new JSZip();
        const entries = new Map<File, string>();
        group.forEach((file, index) => {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const entry = 'materials/' + String(index + 1).padStart(3, '0') + '-' + safeName;
          entries.set(file, entry);
          archive.file(entry, file);
        });
        setProcessingStep('Packing upload archive ' + (groupIndex + 1) + ' of ' + archiveGroups.length + '…');
        let archiveBlob: Blob;
        try {
          archiveBlob = await archive.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
          });
        } catch (error) {
          const detail = error instanceof Error ? error.message : 'Could not prepare the archive.';
          for (const file of group) {
            failedFiles.push(file.name + ' — ' + detail);
            try { await setUploadRecoveryStatus(userId, file, 'selected'); } catch { /* Preserve visible retry state. */ }
          }
          continue;
        }
        if (archiveBlob.size > 25 * 1024 * 1024) {
          for (const file of group) {
            failedFiles.push(file.name + ' — this archive exceeds the 25 MB storage limit; upload fewer documents in one batch.');
            try { await setUploadRecoveryStatus(userId, file, 'selected'); } catch { /* Preserve visible retry state. */ }
          }
          continue;
        }
        const digest = await crypto.subtle.digest('SHA-256', await archiveBlob.arrayBuffer());
        const archiveHash = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
        const archivePath = userId + '/archives/' + archiveHash + '.zip';
        setProcessingStep('Uploading one compressed archive for ' + group.length + ' document' + (group.length === 1 ? '' : 's') + '…');
        const { error: archiveError } = await supabase.storage.from('studymate-files').upload(archivePath, archiveBlob, {
          cacheControl: '3600', upsert: true, contentType: 'application/zip'
        });
        if (archiveError) {
          for (const file of group) {
            failedFiles.push(file.name + ' — archive upload failed: ' + archiveError.message);
            try { await setUploadRecoveryStatus(userId, file, 'selected'); } catch { /* Preserve visible retry state. */ }
          }
          continue;
        }

        for (let index = 0; index < group.length; index += 1) {
          const file = group[index];
          setProcessingStep('Processing document ' + (index + 1) + ' of ' + group.length + ': ' + file.name);
          try { await setUploadRecoveryStatus(userId, file, 'pending'); } catch { /* Upload can proceed without local recovery status. */ }
          const result = await uploadSingleLibraryFile(file, archivePath, entries.get(file) || '');
          if (result === 'uploaded') completed += 1;
          else if (result === 'duplicate') duplicateFiles.push(file.name);
          else {
            const reason = result.startsWith('failed:') ? result.slice(7) : 'The upload did not complete.';
            failedFiles.push(file.name + ' — ' + reason);
            try { await setUploadRecoveryStatus(userId, file, 'selected'); } catch { /* Keep retry copy. */ }
          }
        }
      }
      const messages: string[] = [];
      if (completed) messages.push('Successfully archived and added ' + completed + ' document' + (completed === 1 ? '' : 's') + '. Original files are preserved inside the archive and can be opened from the Library.');
      if (duplicateFiles.length) messages.push('Already uploaded — not added again: ' + duplicateFiles.join(', ') + '.');
      if (failedFiles.length) messages.push('Could not finish: ' + failedFiles.join('; ') + '. The original files remain in the retry queue.');
      if (!messages.length) messages.push('No new documents were uploaded.');
      setUploadMessage(messages.join(' '));
      if (uploadFileInputRef.current) uploadFileInputRef.current.value = '';
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'An unexpected upload error occurred.';
      setUploadMessage('The upload queue stopped before all documents finished: ' + detail + '. Files that were not completed remain available for retry.');
    } finally {
      setUploadingFile(false);
      setProcessingStep('');
    }
  }

  async function uploadSingleLibraryFile(file: File, archivePath: string, archiveEntry: string): Promise<string> {
    if (!supabase || !isManager || !userId) return 'failed:Please sign in with an authorised uploader account.';
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'pptx', 'txt'].includes(extension || '')) return 'failed:Please choose a PDF, DOCX, PPTX or TXT document.';
    const supportedMimeTypes: Record<string, string> = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      txt: 'text/plain'
    };
    const uploadMimeType = supportedMimeTypes[extension || ''] || 'application/octet-stream';
    if (file.size > 25 * 1024 * 1024) return 'failed:This file is larger than 25 MB.';

    setProcessingStep('Reading the document to identify its course, type and important dates…');
    setUploadMessage('');
    let storagePath = '';
    let materialId: string | null = null;
    let failureStage = 'validating the selected file';
    try {
      failureStage = 'reading the PDF or document';
      let extractedText = '';
      let extractionWarning = '';
      try {
        extractedText = await extractStudyText(file);
        if (extractedText.length < 40) {
          extractionWarning = 'The file was uploaded, but it has too little selectable text. It may be scanned or image-based; OCR is needed before it can be added to Master Notes.';
          extractedText = '';
        }
      } catch (extractError) {
        const detail = extractError instanceof Error ? extractError.message : String(extractError || 'Unknown PDF extraction error');
        extractionWarning = 'The original file was uploaded, but automatic text extraction failed: ' + detail + '. Open/download the original and re-save it as a searchable PDF to add its text to Master Notes.';
        extractedText = '';
      }

      failureStage = 'matching the document to its course';
      const courseMatch = detectCourseMatch(file.name, extractedText, courses);
      // Exact filename course codes/titles outrank generic words inside the brief.
      // Only use the user's fallback selection when automatic matching found no evidence.
      // A manual course choice resolves an ambiguous match; a confident automatic match always wins.
      const matchedCourse = courseMatch.course || courses.find(item => item.id === uploadCourseId) || null;
      if (!matchedCourse) {
        return courseMatch.ambiguous
          ? 'failed:I found more than one possible course. Choose the correct course and retry.'
          : 'failed:I could not identify the course from the filename or first pages. Choose the course manually and retry.';
      }
      const course = matchedCourse;
      const documentTitle = cleanDocumentTitle(file.name);
      const detectedMaterialType = detectMaterialType(file.name, extractedText);
      const detectedAssignmentKind = detectedMaterialType === 'Assignment brief' ? detectAssignmentKind(documentTitle, extractedText) : null;
      const detectedWeekLabel = detectWeekLabel(file.name, extractedText);
      const detectedDeadlines = detectedMaterialType === 'Assignment brief'
        ? detectAssignmentDeadlines(extractedText).map(item =>
            item.label === 'Assignment' && detectedAssignmentKind && detectedAssignmentKind !== 'Assignment'
              ? { ...item, label: detectedAssignmentKind === 'Written report' ? 'Written Report' : detectedAssignmentKind }
              : item
          ).sort((a, b) => {
            const rank = (item: AssignmentDeadline) => item.label === 'Written Report' ? 0 : item.label === 'Coursework' ? 1 : item.label === 'Presentation' ? 2 : item.label === 'Exam' ? 3 : 4;
            return rank(a) - rank(b);
          })
        : [];
      const detectedDueAt = detectedDeadlines[0]?.dueAt || null;

      failureStage = 'checking whether this file was already uploaded';
      setProcessingStep('Checking for duplicate documents…');
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const contentHash = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
      // Duplicate detection is global across courses: the same exact file can only be stored once.
      const { data: duplicateRows, error: duplicateError } = await supabase.from('course_materials')
        .select('id, course_id').eq('content_hash', contentHash).limit(1);
      if (duplicateError) throw duplicateError;
      const duplicate = duplicateRows?.[0] || null;
      if (duplicate) {
        const originalCourse = courses.find(item => item.id === duplicate.course_id);
        setSelectedFiles(current => current.filter(item => item !== file));
        try { await removeUploadFromRecovery(userId, file); } catch { /* The saved course record is authoritative. */ }
        if (uploadFileInputRef.current) uploadFileInputRef.current.value = '';
        setUploadMessage('File already uploaded — "' + file.name + '" is already in the library' +
          (originalCourse ? ' under ' + originalCourse.title : '') + '. It was not uploaded again.');
        setSyncRevision(value => value + 1);
        return 'duplicate';
      }

      failureStage = 'saving the document record';
      // Every material in this batch points to its original entry inside one uploaded ZIP.
      // The original bytes are preserved; previews extract the entry on demand.
      storagePath = archivePath;

      const { data: material, error: recordError } = await supabase.from('course_materials').insert({
        user_id: userId, course_id: course.id, title: documentTitle, material_type: detectedMaterialType,
        week_label: detectedWeekLabel, source_url: null, storage_path: storagePath,
        content_text: extractedText.slice(0, 500000), content_hash: contentHash,
        processing_status: extractionWarning ? 'needs_review' : 'processing',
        detected_metadata: {
          originalFileName: file.name, mimeType: uploadMimeType, source: 'manual_upload',
          classification: 'filename_and_content', courseDetection: 'matched', courseTitle: course.title,
          courseCode: course.course_code, archiveEntry, archived: true, characterCount: extractedText.length, extractionWarning,
          wordCount: extractedText.split(/\s+/).filter(Boolean).length
        }
      }).select('id').single();
      if (recordError || !material) throw recordError || new Error('Could not save the document record.');
      materialId = material.id;

      failureStage = 'reading the existing Master Notes';
      setProcessingStep('Organising the document and updating your course…');
      const { data: existingNotes, error: notesReadError } = await supabase.from('master_notes')
        .select('id, title, body, revision').eq('course_id', course.id).maybeSingle();
      if (notesReadError) throw notesReadError;
      const existingBody = existingNotes?.body && typeof existingNotes.body === 'object' ? existingNotes.body as any : {};
      const existingSections = Array.isArray(existingBody.sections) ? existingBody.sections as GeneratedNoteSection[] : [];
      const eligibleExistingSections = existingSections.filter(section =>
        isMasterNotesMaterialType(String(section.materialType || ''), String(section.sourceTitle || section.title || ''), '')
      );
      const shouldAddToMasterNotes = !!extractedText && isMasterNotesMaterialType(detectedMaterialType, documentTitle, extractedText);
      const noteSection = shouldAddToMasterNotes
        ? buildStudyNotes(extractedText, documentTitle, detectedMaterialType, detectedWeekLabel, material.id)
        : null;
      const sameDocument = (section: GeneratedNoteSection) =>
        String(section.sourceTitle || '').trim().replace(/\.[^.]+$/, '').toLowerCase() === documentTitle.trim().toLowerCase()
        && String(section.materialType || '') === detectedMaterialType
        && String(section.weekLabel || '') === String(detectedWeekLabel || '');
      const baseSections = eligibleExistingSections.filter(section => section.sourceMaterialId !== material.id && !sameDocument(section));
      const mergedSections = (noteSection ? [...baseSections, noteSection] : baseSections).sort(compareNoteSections);
      if (mergedSections.length > 0 || existingNotes) {
        failureStage = 'saving the updated Master Notes';
        const noteBody = { ...existingBody, format: 'studymate-master-notes-v1', generatedAt: new Date().toISOString(), sourceCount: mergedSections.length, sections: mergedSections, ...(existingBody.aiStudyGuide ? { aiStudyGuideStale: true } : {}) };
        const noteValues = {
          user_id: userId, course_id: course.id, title: course.title + ' — Master Notes',
          body: noteBody, revision: (existingNotes?.revision || 0) + 1
        };
        // Use an explicit update/insert path instead of ON CONFLICT. This avoids
        // relying on PostgREST's conflict-target schema cache during organisation.
        const noteSaveResult = existingNotes
          ? await supabase.from('master_notes').update({
              title: noteValues.title, body: noteValues.body, revision: noteValues.revision
            }).eq('id', existingNotes.id)
          : await supabase.from('master_notes').insert(noteValues);
        if (noteSaveResult.error) throw noteSaveResult.error;
      }

      if (isAssessmentDocument(documentTitle, detectedMaterialType, extractedText)) {
        failureStage = 'saving the assignment details';
        const primaryDeadline = detectedDeadlines[0] || null;
        const assignmentTitle = detectedDeadlines.length > 1 && primaryDeadline
          ? documentTitle + ' — ' + primaryDeadline.label
          : documentTitle;
        const assignmentDescription = 'Type: ' + (detectedAssignmentKind || 'Assignment') + '. ' +
          (detectedDeadlines.length > 1
            ? 'Separate deadlines were identified for ' + detectedDeadlines.map(item => item.label).join(' and ') + '. Please verify each date against the official brief.'
            : detectedDueAt
              ? 'A possible deadline was found in the uploaded brief. Please verify it against the official document.'
              : 'The official deadline could not be confirmed from the extracted text. Open the original brief and enter the deadline when confirmed.');
        const { data: existingAssignment, error: assignmentReadError } = await supabase.from('assignments')
          .select('id, due_at').eq('source_material_id', material.id).maybeSingle();
        if (assignmentReadError) throw assignmentReadError;
        if (existingAssignment) {
          const { error: assignmentUpdateError } = await supabase.from('assignments').update({
            title: assignmentTitle,
            description: assignmentDescription,
            ...(!existingAssignment.due_at && detectedDueAt ? { due_at: detectedDueAt } : {})
          }).eq('id', existingAssignment.id);
          if (assignmentUpdateError) throw assignmentUpdateError;
        } else {
          const { error: assignmentInsertError } = await supabase.from('assignments').insert({
            user_id: userId, course_id: course.id, source_material_id: material.id,
            title: assignmentTitle, description: assignmentDescription, due_at: detectedDueAt, status: 'not_started'
          });
          if (assignmentInsertError) throw assignmentInsertError;
        }
        for (const component of detectedDeadlines.slice(1)) {
          const componentTitle = documentTitle + ' — ' + component.label;
          const { data: componentExists, error: componentReadError } = await supabase.from('assignments')
            .select('id').eq('course_id', course.id).eq('source_material_id', material.id).eq('title', componentTitle).maybeSingle();
          if (componentReadError) throw componentReadError;
          if (componentExists) continue;
          const { error: componentInsertError } = await supabase.from('assignments').insert({
            user_id: userId, course_id: course.id, source_material_id: material.id,
            title: componentTitle,
            description: 'Separate ' + component.label.toLowerCase() + ' deadline extracted from the original uploaded brief. Open the original brief in Lecture Library to review the full requirements.',
            due_at: component.dueAt, status: 'not_started'
          });
          if (componentInsertError) throw componentInsertError;
        }
      }

      failureStage = 'finishing the document record';
      const { error: completionError } = await supabase.from('course_materials').update({
        processing_status: extractionWarning ? 'needs_review' : 'completed', processing_error: extractionWarning || null
      }).eq('id', material.id);
      if (completionError) throw completionError;

      setSelectedFiles(current => current.filter(item => item !== file));
      try { await removeUploadFromRecovery(userId, file); } catch { /* A completed database record will be detected as a duplicate after recovery. */ }
      if (uploadFileInputRef.current) uploadFileInputRef.current.value = '';
      setUploadMessage('Automatically identified ' + course.title + ', categorised the document and updated its course materials' +
        (detectedMaterialType === 'Assignment brief' ? (detectedDeadlines.length > 1 ? ' and separate assignment deadlines. Please verify each date.' : detectedDueAt ? ' and assignment deadline. Please verify the date.' : '. No clear deadline was found, so please add it.') : '.') +
         (shouldAddToMasterNotes ? ' Master Notes have also been updated.' : ' This document was kept out of Master Notes and organised separately.'));
      setSyncRevision(value => value + 1);
      return 'uploaded';
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : (typeof error === 'object' && error && 'message' in error ? String((error as any).message) : JSON.stringify(error) || 'Document processing failed.');
      const databaseError = error as { code?: string; message?: string };
      if (databaseError?.code === '23505') {
        // The unique content-hash index is the final guard against simultaneous duplicate uploads.
        setSelectedFiles(current => current.filter(item => item !== file));
        try { await removeUploadFromRecovery(userId, file); } catch { /* The other successful upload is authoritative. */ }
        setUploadMessage('File already uploaded — "' + file.name + '" is already in the library. It was not uploaded again.');
        setSyncRevision(value => value + 1);
        return 'duplicate';
      }
      if (materialId) await supabase.from('course_materials').update({ processing_status: 'needs_review', processing_error: errorMessage }).eq('id', materialId).eq('user_id', userId);
      // The archive can contain other successfully saved materials; never remove it on one row's failure.
      setSyncRevision(value => value + 1);
      return 'failed:' + failureStage + ' — ' + errorMessage;
    } finally {
      setProcessingStep('');
    }
  }
  async function openLibraryFile(materialId: string) {
    if (!supabase || !materialId) return;
    const newWindow = window.open('about:blank', '_blank');
    if (!newWindow) {
      setUploadMessage('Your browser blocked the new tab. Please allow pop-ups for StudyMate AI and try again.');
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke('studymate-public-file', { body: { materialId } });
      if (error || !data?.signedUrl) throw new Error(data?.error || error?.message || 'Could not open this course document.');
      if (data.archiveEntry) {
        const { default: JSZip } = await import('jszip');
        const response = await fetch(data.signedUrl);
        if (!response.ok) throw new Error('The document archive could not be downloaded for preview.');
        const archive = await JSZip.loadAsync(await response.blob());
        const entry = archive.file(data.archiveEntry);
        if (!entry) throw new Error('The original document was not found inside its archive. Please contact the uploader.');
        const original = await entry.async('blob');
        const mimeType = data.mimeType || 'application/octet-stream';
        const objectUrl = URL.createObjectURL(new Blob([original], { type: mimeType }));
        newWindow.opener = null;
        if (mimeType === 'application/pdf') {
          newWindow.location.href = objectUrl;
        } else {
          const escapeHtml = (value: string) => {
            const replacements: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
            return value.replace(/[&<>"']/g, character => replacements[character] || character);
          };
          const previewText = String(data.previewText || 'No readable text was extracted from this document.');
          const previewHtml = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
            escapeHtml(String(data.fileName || 'Course material')) +
            '</title><style>body{font:16px/1.65 system-ui,-apple-system,sans-serif;max-width:900px;margin:0 auto;padding:28px;color:#20242b;background:#f5f6f8}header{position:sticky;top:0;background:#f5f6f8ee;padding:12px 0;border-bottom:1px solid #ddd}a{display:inline-block;padding:9px 14px;border-radius:10px;background:#20242b;color:white;text-decoration:none}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;background:white;padding:24px;border-radius:16px;border:1px solid #e3e5e8}@media(prefers-color-scheme:dark){body{background:#14171b;color:#eee}header{background:#14171bee;border-color:#333}pre{background:#20242b;border-color:#383d44}}</style></head><body><header><h2>' +
            escapeHtml(String(data.fileName || 'Course material')) +
            '</h2><a href="' + objectUrl + '" download="' + escapeHtml(String(data.fileName || 'course-material')) + '">Download original document</a></header><pre>' +
            escapeHtml(previewText) + '</pre></body></html>';
          const previewUrl = URL.createObjectURL(new Blob([previewHtml], { type: 'text/html' }));
          newWindow.location.href = previewUrl;
          window.setTimeout(() => URL.revokeObjectURL(previewUrl), 120000);
        }
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
      } else {
        newWindow.opener = null;
        newWindow.location.href = data.signedUrl;
      }
    } catch (error) {
      newWindow.close();
      setUploadMessage(error instanceof Error ? error.message : 'Could not open this course document.');
    }
  }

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

  // Load the selected course's own content.
  useEffect(() => {
    if (!supabase || !authReady || !selectedCourseId) return;

    let cancelled = false;

    async function loadCourseContent() {
      if (!supabase || !selectedCourseId) return;

      setSectionLoading(true);

      const [assignmentResult, tutorialResult, materialResult, notesResult] =
        await Promise.all([
          supabase
            .from('assignments')
            .select('id, title, description, due_at, status, source_material_id, course_materials(title)')
            .eq('course_id', selectedCourseId)
            
            .order('due_at', { ascending: true }),

          supabase
            .from('tutorials')
            .select('id, title, instructions, week_label, due_at, status')
            .eq('course_id', selectedCourseId)
            
            .order('created_at', { ascending: true }),

          supabase
            .from('course_materials')
            .select('id, title, material_type, week_label, content_text, created_at')
            .eq('course_id', selectedCourseId)
            
            .order('created_at', { ascending: true }),

          supabase
            .from('master_notes')
            .select('id, title, body, revision, updated_at')
            .eq('course_id', selectedCourseId)
            
            .maybeSingle()
        ]);

      if (cancelled) return;

      const failedSection = [assignmentResult, tutorialResult, materialResult, notesResult].find(result => result.error);
      if (failedSection?.error) {
        setWorkspaceError('Could not load this course: ' + failedSection.error.message);
        setAssignments([]);
        setTutorials([]);
        setMasterNotes(null);
        setSectionLoading(false);
        return;
      }

      setAssignments(assignmentResult.data ?? []);
      const uploadedLearningMaterials = (materialResult.data ?? [])
        .filter(item => isMasterNotesMaterialType(item.material_type || '', item.title || '', item.content_text || ''))
        .map(item => ({
          id: 'material-' + item.id,
          title: item.title,
          instructions: item.content_text ? item.content_text.slice(0, 260) : 'Uploaded ' + (item.material_type || 'learning material') + '. Open it from the Lecture Library.',
          week_label: item.week_label || item.material_type || 'Learning material',
          due_at: null,
          status: 'available'
        }));
      setTutorials([...(tutorialResult.data ?? []), ...uploadedLearningMaterials]
        .sort((a, b) => compareStudyOrder(a.week_label || a.title, b.week_label || b.title) || studyCollator.compare(a.title || '', b.title || '')));
      setMasterNotes(notesResult.data ?? null);
      setSectionLoading(false);
    }

    loadCourseContent();

    return () => {
      cancelled = true;
    };
  }, [authReady, userId, selectedCourseId, syncRevision]);

  // Automatically re-check saved uploads after sign-in so older notes and assessments. This is a one-time per-user pass.
  // are classified and placed into their correct course folders without a manual refresh.
  useEffect(() => {
    if (!supabase || !isManager || !userId || autoOrganizedUserRef.current === userId) return;
    autoOrganizedUserRef.current = userId;
    let cancelled = false;
    reconcileWorkspaceData(userId).then(result => {
      if (cancelled) return;
      if (result.assignmentsAdded || result.assignmentsRepaired || result.coursesCorrected || result.notesCleaned || result.notesAdded || result.notesRebuilt) {
        setSyncRevision(value => value + 1);
      }
    }).catch(error => {
      if (!cancelled) {
        const detail = error instanceof Error ? error.message : 'Please use Refresh to retry.';
        setUploadMessage('Automatic organisation needs attention: ' + detail);
        autoOrganizedUserRef.current = null;
      }
    });
    return () => { cancelled = true; };
  }, [userId, isManager]);

  // Load shared records and keep deadline reminders live while Home/Assignments is open.
  useEffect(() => {
    if (!supabase || !authReady || !['Home', 'Assignments', 'Lecture Library'].includes(page)) return;
    let cancelled = false;
    let assignmentFetchInProgress = false;
    let assignmentRefreshQueued = false;

    async function loadAssignments(showLoading = false) {
      if (!supabase) return;
      // Do not drop a realtime/focus refresh that arrives during an active request.
      if (assignmentFetchInProgress) {
        assignmentRefreshQueued = true;
        return;
      }
      assignmentFetchInProgress = true;
      if (showLoading) setWorkspaceLoading(true);
      setWorkspaceError('');
      try {
        const { data, error } = await supabase
          .from('assignments')
          .select('id, title, description, due_at, status, course_id, source_material_id, courses(title), course_materials(title)')
          
          .order('due_at', { ascending: true, nullsFirst: false });
        if (!cancelled) {
          if (error) setWorkspaceError('Could not refresh saved deadlines: ' + error.message);
          else setAllAssignments(data ?? []);
          if (showLoading) setWorkspaceLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          const detail = error instanceof Error ? error.message : 'Please try refreshing again.';
          setWorkspaceError('Could not refresh saved deadlines: ' + detail);
          if (showLoading) setWorkspaceLoading(false);
        }
      } finally {
        assignmentFetchInProgress = false;
        if (assignmentRefreshQueued && !cancelled) {
          assignmentRefreshQueued = false;
          void loadAssignments(false);
        }
      }
    }

    async function loadLibrary() {
      if (!supabase) return;
      setWorkspaceLoading(true);
      setWorkspaceError('');
      const { data, error } = await supabase
        .from('course_materials')
        .select('id, title, material_type, week_label, source_url, content_text, processing_status, course_id, courses(title, course_code)')
        
        .order('created_at', { ascending: false });
      if (cancelled) return;
      if (error) setWorkspaceError(error.message);
      else setLibraryMaterials(data ?? []);
      setWorkspaceLoading(false);
    }

    if (page === 'Home' || page === 'Assignments') {
      loadAssignments(true);
      const channel = supabase
        .channel('studymate-deadline-sync-public')
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'assignments',
        }, () => { void loadAssignments(false); })
        .subscribe();

      const refreshWhenVisible = () => {
        if (document.visibilityState === 'visible') void loadAssignments(false);
      };
      window.addEventListener('focus', refreshWhenVisible);
      document.addEventListener('visibilitychange', refreshWhenVisible);
      window.addEventListener('pageshow', refreshWhenVisible);

      return () => {
        cancelled = true;
        window.removeEventListener('focus', refreshWhenVisible);
        document.removeEventListener('visibilitychange', refreshWhenVisible);
        window.removeEventListener('pageshow', refreshWhenVisible);
        void supabase?.removeChannel(channel);
      };
    }

    loadLibrary();
    return () => { cancelled = true; };
  }, [authReady, userId, page, syncRevision]);

  // Load the student's saved Master Notes for the self-guided revision room.
  useEffect(() => {
    if (!supabase || !authReady || page !== 'Study Room') return;
    let cancelled = false;
    async function loadStudyRoomNotes() {
      if (!supabase) return;
      setStudyRoomLoading(true);
      setStudyRoomError('');
      const { data, error } = await supabase
        .from('master_notes')
        .select('id, course_id, title, body, revision')
        ;
      if (cancelled) return;
      if (error) {
        setStudyRoomError(error.message);
        setStudyRoomNotes([]);
      } else {
        setStudyRoomNotes(data ?? []);
        setStudyRoomCourseId(current => data?.some(note => note.course_id === current) ? current : data?.[0]?.course_id || '');
      }
      setStudyRoomLoading(false);
    }
    loadStudyRoomNotes();
    return () => { cancelled = true; };
  }, [authReady, userId, page, syncRevision]);

  const selectedStudyCourseId = studyRoomCourseId || courses[0]?.id || '';
  const filteredLibraryMaterials = useMemo(() => {
    const term = deferredLibrarySearch.trim().toLowerCase();
    return libraryMaterials.filter((item: any) => {
      if (!isManager && !visibleCourseIds.has(item.course_id)) return false;
      const isNotes = isMasterNotesMaterialType(item.material_type || '', item.title || '', item.content_text || '');
      const isAssessment = isAssessmentDocument(item.title || '', item.material_type || '', item.content_text || '');
      const matchesFolder = libraryFolderFilter === 'all' ||
        (libraryFolderFilter === 'notes' && isNotes) ||
        (libraryFolderFilter === 'assessments' && isAssessment) ||
        (libraryFolderFilter === 'readings' && !isNotes && !isAssessment);
      if (!matchesFolder) return false;
      return !term || [item.title, item.material_type, item.week_label, item.courses?.title, item.content_text]
        .some(value => String(value || '').toLowerCase().includes(term));
    });
  }, [libraryMaterials, libraryFolderFilter, deferredLibrarySearch, visibleCourseIds, isManager]);

  const libraryCourseGroups = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const item of filteredLibraryMaterials) {
      const courseName = item.courses?.title
        ? item.courses.title + (item.courses.course_code ? ' · ' + item.courses.course_code : '')
        : 'Unassigned course';
      const group = groups.get(courseName) || [];
      group.push(item);
      groups.set(courseName, group);
    }
    return Array.from(groups.entries()).sort((a, b) => compareStudyOrder(a[0], b[0]));
  }, [filteredLibraryMaterials]);

  const selectedStudyCourse = useMemo(
    () => courses.find(course => course.id === selectedStudyCourseId) || null,
    [courses, selectedStudyCourseId]
  );
  const assignmentHelpCourse = useMemo(
    () => visibleCourses.find(course => course.id === assignmentHelpCourseId) || visibleCourses[0] || null,
    [visibleCourses, assignmentHelpCourseId]
  );
  const assignmentHelpItems = useMemo(
    () => sortAssignmentsByDeadline(visibleAssignments.filter(item => !assignmentHelpCourse || item.course_id === assignmentHelpCourse.id)).slice(0, 4),
    [visibleAssignments, assignmentHelpCourse]
  );
  const masterSlideChapters = useMemo(() => {
    const chapters = masterNotes?.body?.aiStudyGuide?.chapters;
    if (Array.isArray(chapters) && chapters.length) return chapters;
    const sections = masterNotes?.body?.sections;
    return Array.isArray(sections) ? sections.map((section: GeneratedNoteSection) => ({
      title: section.title || section.sourceTitle || 'Course topic',
      explanation: section.summary || 'Review the key ideas from this lecturer topic.',
      keyConcepts: section.keyPoints || [],
      workedExample: '',
      examFocus: []
    })) : [];
  }, [masterNotes?.body?.aiStudyGuide?.chapters, masterNotes?.body?.sections]);

  const selectedStudyNotes = useMemo(
    () => studyRoomNotes.find(note => note.course_id === selectedStudyCourseId) || null,
    [studyRoomNotes, selectedStudyCourseId]
  );

  const assignmentPageCourse = courses.find(course =>
    course.id === (selectedAssignment?.course_id || assignmentCourseFilter)
  ) || null;
  const pageCourse = page === 'Course Workspace'
    ? selectedCourse
    : page === 'Study Room'
      ? selectedStudyCourse
      : page === 'Assignments'
        ? assignmentPageCourse
        : null;
  const explicitAiChatCourse = aiChatContextCourseId
    ? courses.find(course => course.id === aiChatContextCourseId) || null
    : null;
  const activeAiChatCourse = pageCourse || explicitAiChatCourse;

  const studyRoomCards = useMemo(() => {
    const sections = Array.isArray(selectedStudyNotes?.body?.sections) ? selectedStudyNotes.body.sections : [];
    return sections.flatMap((section: GeneratedNoteSection) => {
      const chapter = section.title || section.sourceTitle || 'Course topic';
      const glossaryCards = (section.glossary || []).flatMap(item => {
        const term = String(item.term || '').trim();
        const definition = String(item.definition || '').trim();
        if (!term || !definition) return [];
        return [{ kind: 'term' as const, front: 'What does “' + term + '” mean?', back: definition, chapter }];
      });
      const keyPointCards = (section.keyPoints || []).flatMap((rawPoint: string) => {
        const point = String(rawPoint || '').replace(/\s+/g, ' ').trim();
        if (point.length < 24 || /^(?:explain|describe|review) this key idea\.?$/i.test(point)) return [];

        // Turn lecturer definitions into recall questions. Other statements become
        // a cloze prompt, so the student retrieves part of the actual teaching point.
        const definition = point.match(/^(.{2,88}?)\s+(is|are|refers to|means|describes|allows|enables|provides|includes|contains|stores|manages|controls|processes|supports|helps|uses)\s+(.{4,})$/i);
        let front = '';
        if (definition) {
          const subject = definition[1].replace(/^(?:the|a|an)\s+/i, '').trim();
          const verb = definition[2].toLowerCase();
          if (verb === 'is' || verb === 'are') front = 'What ' + verb + ' ' + subject + '?';
          else if (verb === 'refers to' || verb === 'means') front = 'What does “' + subject + '” mean?';
          else if (['allows', 'enables', 'helps', 'supports'].includes(verb)) front = 'How does ' + subject + ' help?';
          else front = 'What does ' + subject + ' do?';
        }
        if (!front) {
          const words = point.split(' ');
          const cutAt = Math.min(Math.max(5, Math.ceil(words.length * 0.48)), Math.max(5, words.length - 3));
          front = 'Complete the statement: ' + words.slice(0, cutAt).join(' ') + ' …';
        }
        return [{ kind: 'key-point' as const, front, back: point, chapter }];
      });
      return [...glossaryCards, ...keyPointCards];
    });
  }, [selectedStudyNotes?.body?.sections]);
  const activeStudyCard = studyRoomCards.length ? studyRoomCards[studyRoomCardIndex % studyRoomCards.length] : null;
  const aiQuizQuestions = useMemo(
    () => Array.isArray(aiStudyGuide?.revisionQuestions) ? aiStudyGuide.revisionQuestions : [],
    [aiStudyGuide?.revisionQuestions]
  );
  const activeAiQuizQuestion = aiQuizQuestions[quizQuestionIndex] || null;
  function resetAiQuiz() {
    setQuizQuestionIndex(0);
    setQuizAnswerRevealed(false);
    setQuizScore(0);
    setQuizComplete(false);
  }
  function advanceAiQuiz(gotIt: boolean) {
    if (gotIt) setQuizScore(current => current + 1);
    setQuizAnswerRevealed(false);
    if (quizQuestionIndex + 1 >= aiQuizQuestions.length) setQuizComplete(true);
    else setQuizQuestionIndex(current => current + 1);
  }

  async function invokeStudyMateAI(body: Record<string, unknown>) {
    if (!supabase) throw new Error('StudyMate AI is not connected.');

    // Master Notes contain rich UI metadata (topic blocks, glossary, source IDs,
    // timestamps, etc.). Send only compact learning text to the Edge Function;
    // otherwise a normal course can exceed the function's 40 KB request limit.
    const action = String(body.action || 'study_guide');
    const questionText = String(body.message || '').trim();
    const isSimpleGreeting = action === 'chat' && /^(hi|hello|hey|heya|yo|yo there|hey there|good morning|good afternoon|good evening|howdy|salaam|assalaamu alaikum|how are you|ssp|s['’]?up|wassup|wsg|what's up)[!.?\s]*$/i.test(questionText);
    const isCasualChat = action === 'chat' && /^(i'?m bored|just chatting|let'?s chat|nothing much|not sure|just saying hi|how'?s it going|what'?s up)[!.?\s]*$/i.test(questionText);
    // Greetings and casual conversation should not be contaminated with unrelated lecture excerpts.
    // For course questions, retrieve a few genuinely relevant paragraphs, not the first pages of the library.
    const chatSections = action === 'chat'
      ? (isSimpleGreeting || isCasualChat ? [] : (() => {
          const stopWords = new Set(['the','and','for','with','that','this','from','what','when','where','which','have','your','you','can','could','would','should','about','into','onto','how','why','who','are','was','were','does','did','not','but','our','their','they','them','then','than','also','please','help','explain','tell','give','make','show','need','want']);
          const words = (value: string) => (String(value || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((word: string) => !stopWords.has(word));
          const questionTerms = new Set(words(questionText));
          const ranked = (Array.isArray(body.sections) ? body.sections : []).map((section: any) => {
            const title = String(section?.title || section?.sourceTitle || 'Course topic');
            const source = String(section?.content || '');
            const titleTerms = [...new Set(words(title))];
            const titleBoost = titleTerms.reduce((score: number, term: string) => score + (questionTerms.has(term) ? 6 : 0), 0);
            const paragraphs = source.split(/\n{1,2}/).map((part: string) => part.trim()).filter((part: string) => part.length > 45);
            const scored = paragraphs.map((paragraph: string, index: number) => {
              const uniqueTerms = [...new Set(words(paragraph))];
              const overlap = uniqueTerms.reduce((score: number, term: string) => score + (questionTerms.has(term) ? 2 : 0), 0);
              return { paragraph, index, score: overlap + titleBoost };
            }).sort((a: any, b: any) => b.score - a.score || a.index - b.index);
            const matched = scored.filter((item: any) => item.score > 0);
            const excerpt = matched.slice(0, 5).sort((a: any, b: any) => a.index - b.index).map((item: any) => item.paragraph).join('\n\n');
            const fallback = String(section?.summary || section?.keyPoints?.slice?.(0, 3)?.join('\n') || source.slice(0, 900));
            const score = matched.slice(0, 8).reduce((total: number, item: any) => total + item.score, 0);
            return { section, title, content: (excerpt || fallback).slice(0, 2200), score };
          }).sort((a: any, b: any) => b.score - a.score);
          const relevant = ranked.filter((item: any) => item.score > 0);
          const chosen = relevant.length ? relevant : ranked;
          let remaining = 4400;
          return chosen.slice(0, 2).map((item: any) => {
            const content = item.content.slice(0, Math.min(2200, remaining));
            remaining -= content.length;
            return { ...item.section, content, topicBlocks: [], keyPoints: [], glossary: [] };
          }).filter((section: any) => section.content.length > 0);
        })())
      : (Array.isArray(body.sections) ? body.sections : []);
    const compactSections = chatSections
      .slice(0, action === 'chat' ? 2 : 12)
      .map((section: any) => {
        const sourceContent = String(section?.content || '');
        // Keep the opening context, sample the middle at even intervals, and
        // retain the ending. This is substantially broader than the old
        // 2,600-character cap while staying within the public function limit.
        const sampledSource = sourceContent.length <= 5800
          ? sourceContent
          : [
              sourceContent.slice(0, 1400),
              ...[1, 2, 3, 4].map(part => {
                const start = Math.floor((sourceContent.length - 1200) * part / 5);
                return sourceContent.slice(start, start + 650);
              }),
              sourceContent.slice(-1200)
            ].join('\n\n');
        const topicText = Array.isArray(section?.topicBlocks)
          ? section.topicBlocks.slice(0, 8).map((block: any) =>
              [block?.title, ...(Array.isArray(block?.paragraphs) ? block.paragraphs.slice(0, 3).map((paragraph: string) => String(paragraph).slice(0, 260)) : [])].filter(Boolean).join('\n')
            ).join('\n\n').slice(0, 1900)
          : '';
        const supportingText = [
          sampledSource,
          topicText,
          section?.summary,
          ...(Array.isArray(section?.keyPoints) ? section.keyPoints.slice(0, 8) : []),
          ...(Array.isArray(section?.glossary) ? section.glossary.slice(0, 8).map((item: any) => [item?.term, item?.definition].filter(Boolean).join(': ')) : [])
        ].filter(value => typeof value === 'string' && value.trim()).join('\n\n');
        return {
          title: String(section?.title || section?.sourceTitle || 'Course topic').slice(0, 140),
          sourceTitle: String(section?.sourceTitle || section?.title || 'Course material').slice(0, 140),
          content: supportingText.slice(0, 8500)
        };
      })
      .filter(section => section.content.length > 0);

    const safeBody: Record<string, unknown> = {
      ...body,
      sections: compactSections,
      ...(action === 'chat' ? {
        message: String(body.message || '').slice(0, 4000),
        history: (Array.isArray(body.history) ? body.history : []).slice(-6).map((item: any) => ({
          role: item?.role === 'assistant' ? 'assistant' : 'user',
          content: String(item?.content || '').slice(0, 700)
        }))
      } : {})
    };

    const encodedSize = new TextEncoder().encode(JSON.stringify(safeBody)).length;
    if (encodedSize > (action === 'chat' ? 12000 : 36000)) {
      throw new Error('StudyMate could not reduce this request enough. Try asking one focused question about a specific topic.');
    }

    let lastMessage = 'Could not contact StudyMate AI.';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { data, error } = await supabase.functions.invoke('studymate-public-ai', { body: safeBody });
      if (!error && !data?.error) return data;
      let status: number | undefined;
      let retryableFromServer = false;
      if (error) {
        lastMessage = error.message || lastMessage;
        status = Number((error as any).context?.status) || undefined;
        try {
          const detail = await (error as any).context?.clone?.().json?.();
          if (detail?.error) lastMessage = detail.error;
          retryableFromServer = detail?.retryable === true;
        } catch { /* Keep the SDK message if the response body is unavailable. */ }
      } else {
        lastMessage = data?.error || lastMessage;
        retryableFromServer = data?.retryable === true;
      }
      const transportInterrupted = !!error && (
        !status || status === 502 || status === 504
        || /failed to send|network|fetch|connection|timed out/i.test(error.message || '')
      );
      // One short client-side retry covers a dropped browser-to-function connection.
      // Provider overload is already retried inside the Edge Function and is not looped here.
      if (attempt === 0 && transportInterrupted && !retryableFromServer) {
        await new Promise(resolve => setTimeout(resolve, 1200));
        continue;
      }
      throw new Error(lastMessage);
    }
    throw new Error(lastMessage);
  }

  async function streamAiChatReply(payload: Record<string, unknown>, onText: (text: string) => void): Promise<{ answer: string; model?: string }> {
    const pendingAttachments = (Array.isArray(payload.attachments) ? payload.attachments : []).slice(0, 5) as AiChatAttachment[];
    const messageText = String(payload.message || '').trim() || (pendingAttachments.length ? 'Please analyse the attached file(s) and help me understand them.' : '');
    if (!messageText) throw new Error('Type a message or attach a file first.');
    const stopWords = new Set(['the','and','for','with','that','this','from','what','when','where','which','have','your','you','can','could','would','should','about','into','onto','how','why','who','are','was','were','does','did','not','but','our','their','they','them','then','than','also','please','help','explain','tell','give','make','show','need','want']);
    const words = (value: string) => (String(value || '').toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(word => !stopWords.has(word));
    const questionTerms = new Set(words(messageText));
    const rankedSections = (Array.isArray(payload.sections) ? payload.sections : []).map((section: any) => {
      const title = String(section?.title || section?.sourceTitle || 'Course topic');
      const source = String(section?.content || '');
      const titleBoost = [...new Set(words(title))].reduce((score, term) => score + (questionTerms.has(term) ? 6 : 0), 0);
      const paragraphs = source.split(/\n{1,2}/).map(part => part.trim()).filter(part => part.length > 45);
      const scored = paragraphs.map((paragraph, index) => {
        const overlap = [...new Set(words(paragraph))].reduce((score, term) => score + (questionTerms.has(term) ? 2 : 0), 0);
        return { paragraph, index, score: overlap + titleBoost };
      }).sort((a, b) => b.score - a.score || a.index - b.index);
      const matched = scored.filter(item => item.score > 0);
      const excerpt = matched.slice(0, 5).sort((a, b) => a.index - b.index).map(item => item.paragraph).join('\n\n');
      const fallback = [String(section?.summary || ''), ...(Array.isArray(section?.keyPoints) ? section.keyPoints.slice(0, 3).map(String) : []), source.slice(0, 900)].filter(Boolean).join('\n\n');
      const score = matched.slice(0, 8).reduce((total, item) => total + item.score, 0);
      return { title, sourceTitle: String(section?.sourceTitle || section?.title || 'Course material'), content: (excerpt || fallback).slice(0, 2200), score };
    }).sort((a, b) => b.score - a.score);
    const relevantSections = rankedSections.filter(section => section.score > 0);
    const chosenSections = (relevantSections.length ? relevantSections : rankedSections).slice(0, 2);
    let remainingContext = 4400;
    const compactSections = chosenSections.map(section => {
      const content = section.content.slice(0, Math.min(2200, remainingContext));
      remainingContext -= content.length;
      return { title: section.title, sourceTitle: section.sourceTitle, content };
    }).filter(section => section.content.length > 0);
    const compactHistory = (Array.isArray(payload.history) ? payload.history : []).slice(-12).map((item: any) => {
      const earlierFileContext = (Array.isArray(item?.attachments) ? item.attachments : [])
        .filter((file: any) => String(file?.extractedText || '').trim())
        .slice(0, 3)
        .map((file: any) => '[Earlier attachment: ' + String(file?.name || 'file').slice(0, 120) + ']\n' + String(file?.extractedText || '').slice(0, 1800))
        .join('\n\n');
      return {
        role: item?.role === 'assistant' ? 'assistant' : 'user',
        content: [String(item?.content || '').slice(0, 900), earlierFileContext].filter(Boolean).join('\n\n').slice(0, 3000)
      };
    }).filter(item => item.content.trim());
    const safePayload: Record<string, unknown> = {
      ...payload,
      message: messageText.slice(0, 4000),
      sections: compactSections,
      history: compactHistory,
      attachments: pendingAttachments.map(item => ({
        name: String(item.name || 'Attached file').slice(0, 180),
        mimeType: String(item.mimeType || 'application/octet-stream').slice(0, 100),
        kind: item.kind === 'image' ? 'image' : 'document',
        dataUrl: item.dataUrl || '',
        extractedText: String(item.extractedText || '').slice(0, 30000),
      })),
      stream: true
    };
    // Verify course-library ownership server-side. The current Supabase session
    // is read from the client's auth store; greetings keep the zero-session fast path.
    let bearerToken = supabaseAnonKey;
    if (safePayload.courseId && safePayload.userId) {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        throw new Error('Please sign in again to access your private course documents.');
      }
      if (sessionData.session.user.id !== safePayload.userId) {
        throw new Error('Your active account does not match the selected course.');
      }
      bearerToken = sessionData.session.access_token;
    }
    const response = await fetch(supabaseUrl + '/functions/v1/studymate-public-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: supabaseAnonKey, Authorization: 'Bearer ' + bearerToken, Accept: 'text/event-stream, application/json' },
      body: JSON.stringify(safePayload)
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw new Error(detail?.error || 'StudyMate AI request failed (HTTP ' + response.status + ').');
    }

    // Reveal every response progressively, including JSON fallbacks and providers
    // that send the whole answer in one SSE event. Keep the network and display queues separate.
    let answer = '';
    let visibleAnswer = '';
    let revealTimer = 0;
    const scheduleReveal = () => {
      if (revealTimer || visibleAnswer.length >= answer.length) return;
      const tick = () => {
        revealTimer = 0;
        const remaining = answer.length - visibleAnswer.length;
        if (remaining <= 0) return;
        const step = Math.min(remaining, Math.max(4, Math.min(10, Math.ceil(remaining / 70))));
        visibleAnswer = answer.slice(0, visibleAnswer.length + step);
        onText(visibleAnswer);
        if (visibleAnswer.length < answer.length) revealTimer = window.setTimeout(tick, 24);
      };
      revealTimer = window.setTimeout(tick, 0);
    };
    const finishReveal = async () => {
      scheduleReveal();
      while (visibleAnswer.length < answer.length || revealTimer) {
        await new Promise(resolve => window.setTimeout(resolve, 20));
      }
      if (visibleAnswer) onText(visibleAnswer);
    };

    if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
      const data = await response.json();
      answer = String(data?.answer || '');
      if (!answer) throw new Error('StudyMate AI returned an empty response. Please try again.');
      await finishReveal();
      return { answer, model: data?.model };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const extractChunk = (raw: string) => {
      if (!raw || raw === '[DONE]') return '';
      let parsed: any;
      try { parsed = JSON.parse(raw); } catch { return raw; }
      if (parsed?.error) throw new Error(String(parsed.error.message || parsed.error));
      if (parsed?.event_type === 'step.delta' && parsed?.delta?.type === 'text') return String(parsed.delta.text || '');
      if (parsed?.event_type === 'interaction.completed' || parsed?.event_type === 'interaction.created' || parsed?.event_type === 'interaction.status_update') return '';
      const parts = parsed?.candidates?.[0]?.content?.parts;
      if (Array.isArray(parts)) return parts.filter((part: any) => typeof part?.text === 'string' && part.thought !== true).map((part: any) => part.text).join('');
      return String(parsed.response ?? parsed.delta ?? parsed.token ?? parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? parsed.choices?.[0]?.text ?? '');
    };
    const consumeEvent = (event: string) => {
      const data = event.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n').trim();
      if (!data || data === '[DONE]') return;
      const piece = extractChunk(data);
      if (piece) { answer += piece; scheduleReveal(); }
    };
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || '';
        for (const event of events) consumeEvent(event);
      }
      buffer += decoder.decode();
      if (buffer.trim()) consumeEvent(buffer);
      if (!answer) throw new Error('StudyMate AI returned an empty streamed response. Please try again.');
      await finishReveal();
      return { answer };
    } catch (error) {
      await finishReveal();
      throw error;
    } finally {
      if (revealTimer) window.clearTimeout(revealTimer);
      reader.releaseLock();
    }
  }
  async function readBlobAsDataUrl(blob: Blob): Promise<string> {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('The selected file could not be read.'));
      reader.onerror = () => reject(new Error('The selected file could not be read.'));
      reader.readAsDataURL(blob);
    });
  }

  async function handleAiChatAttachmentSelection(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!files.length) return;
    setAiChatFilesProcessing(true);
    setAiChatError('');
    const prepared: AiChatAttachment[] = [];
    let totalBytes = aiChatAttachments.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
    try {
      for (const file of files) {
        if (aiChatAttachments.length + prepared.length >= 5) throw new Error('Attach up to five files per message.');
        if (file.size > 10 * 1024 * 1024) throw new Error(file.name + ' is larger than the 10 MB per-file limit.');
        totalBytes += file.size;
        if (totalBytes > 8 * 1024 * 1024) throw new Error('Keep the total attachments in one message under 8 MB.');
        const extension = file.name.split('.').pop()?.toLowerCase() || '';
        const mimeType = file.type || ({
          jpg: 'image/jpeg',
          jpeg: 'image/jpeg',
          png: 'image/png',
          webp: 'image/webp',
          gif: 'image/gif',
          heic: 'image/heic',
          heif: 'image/heif',
          pdf: 'application/pdf',
          docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          txt: 'text/plain',
          csv: 'text/csv'
        } as Record<string, string>)[extension] || 'application/octet-stream';
        const id = (typeof crypto !== 'undefined' && 'randomUUID' in crypto) ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
        if (mimeType.startsWith('image/')) {
          if (!/^image\/(jpeg|png|webp|gif|heic|heif)$/i.test(mimeType)) {
            throw new Error(file.name + ': use a JPG, PNG, WebP, GIF, HEIC or HEIF image.');
          }
          if (file.size > 4 * 1024 * 1024) throw new Error(file.name + ' is larger than the 4 MB image limit.');
          const [dataUrl, previewUrl] = await Promise.all([readBlobAsDataUrl(file), Promise.resolve(URL.createObjectURL(file))]);
          prepared.push({ id, name: file.name, mimeType, kind: 'image', dataUrl, previewUrl, sizeBytes: file.size });
          continue;
        }
        if (extension === 'pdf') {
          if (file.size > 6 * 1024 * 1024) throw new Error(file.name + ' is larger than the 6 MB PDF limit.');
          let extractedText = '';
          try { extractedText = await extractStudyText(file); } catch { /* The original PDF is still sent for visual/document understanding. */ }
          prepared.push({ id, name: file.name, mimeType: 'application/pdf', kind: 'document', dataUrl: await readBlobAsDataUrl(file), extractedText: extractedText.slice(0, 30000), sizeBytes: file.size });
          continue;
        }
        if (!['docx', 'pptx', 'txt', 'csv'].includes(extension)) {
          throw new Error(file.name + ': supported files are PDF, DOCX, PPTX, TXT, CSV and JPG/PNG/WebP/GIF/HEIC/HEIF images.');
        }
        const extractedText = extension === 'csv' ? await file.text() : await extractStudyText(file);
        if (!extractedText.trim()) throw new Error(file.name + ' contains no readable text.');
        prepared.push({
          id,
          name: file.name,
          mimeType,
          kind: 'document',
          extractedText: extractedText.slice(0, 30000),
          sizeBytes: file.size
        });
      }
      setAiChatAttachments(current => [...current, ...prepared]);
    } catch (error) {
      prepared.forEach(item => { if (item.previewUrl) URL.revokeObjectURL(item.previewUrl); });
      setAiChatError(error instanceof Error ? error.message : 'One of the selected files could not be prepared.');
    } finally {
      setAiChatFilesProcessing(false);
    }
  }

  function removeAiChatAttachment(id: string) {
    setAiChatAttachments(current => {
      const item = current.find(attachment => attachment.id === id);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      return current.filter(attachment => attachment.id !== id);
    });
  }

  async function transcribeAiAudio(dataUrl: string, mimeType: string): Promise<string> {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(supabaseUrl + '/functions/v1/studymate-public-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: supabaseAnonKey, Authorization: 'Bearer ' + supabaseAnonKey },
        body: JSON.stringify({
          action: 'transcribe_audio',
          audio: { dataUrl, mimeType, language: navigator.language || 'en-GB' }
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(detail?.error || 'Voice transcription could not be completed.');
      }
      const result = await response.json();
      return String(result?.transcript || '').trim();
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error('Voice transcription took too long. Please try a shorter recording or try again.');
      }
      throw error;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  async function startAiVoiceRecorder() {
    if (!window.isSecureContext) {
      setAiChatError('Voice typing needs a secure HTTPS connection. Open StudyMate AI using its https:// address.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAiChatError('This browser cannot record voice here. Please use your keyboard or the iPhone keyboard microphone.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/aac'];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported?.(type)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      voiceChunksRef.current = [];
      voiceBaseTextRef.current = aiChatInput.trim();
      recorder.ondataavailable = event => { if (event.data?.size) voiceChunksRef.current.push(event.data); };
      recorder.onerror = () => {
        stream.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setAiVoiceListening(false);
        setAiVoiceRecording(false);
        setAiChatError('The microphone recording stopped unexpectedly. Please try again.');
      };
      recorder.onstop = async () => {
        const audioBlob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || mimeType || 'audio/mp4' });
        voiceChunksRef.current = [];
        stream.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setAiVoiceListening(false);
        setAiVoiceRecording(false);
        if (!audioBlob.size) {
          setAiChatError('I did not hear anything. Tap the microphone and try speaking again.');
          return;
        }
        if (audioBlob.size > 8 * 1024 * 1024) {
          setAiChatError('That recording is quite long. Please record a shorter message.');
          return;
        }
        setAiVoiceTranscribing(true);
        setAiChatError('');
        try {
          const dataUrl = await readBlobAsDataUrl(audioBlob);
          const cleanAudioMime = (audioBlob.type || mimeType || 'audio/mp4').split(';')[0];
          const normalizedAudioData = dataUrl.replace(/^data:[^;,]+(?:;[^,]*)?;base64,/, 'data:' + cleanAudioMime + ';base64,');
          const transcript = await transcribeAiAudio(normalizedAudioData, cleanAudioMime);
          if (!transcript) throw new Error('No clear speech was detected. Please try again.');
          setAiChatInput(current => [voiceBaseTextRef.current, transcript].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim());
          requestAnimationFrame(() => aiChatInputRef.current?.focus());
        } catch (error) {
          setAiChatError(error instanceof Error ? error.message : 'Voice transcription failed. Please try again.');
        } finally {
          setAiVoiceTranscribing(false);
        }
      };
      recorder.start(250);
      setAiChatError('');
      setAiVoiceListening(true);
      setAiVoiceRecording(true);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      setAiChatError(name === 'NotAllowedError' || name === 'PermissionDeniedError'
        ? 'Microphone permission is blocked. Allow microphone access for StudyMate AI in Safari settings, then try again.'
        : 'The microphone could not start. Check microphone permission and try again.');
    }
  }

  function toggleAiVoiceTyping() {
    if (aiVoiceRecording) {
      try { mediaRecorderRef.current?.stop(); } catch { /* Recording may already have stopped. */ }
      return;
    }
    if (aiVoiceListening) {
      try { speechRecognitionRef.current?.stop?.(); } catch { /* Recognition may already have ended. */ }
      setAiVoiceListening(false);
      return;
    }
    const SpeechRecognitionCtor = typeof window !== 'undefined'
      ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
      : null;
    // iOS Safari's SpeechRecognition availability varies by version and host.
    // Prefer MediaRecorder + server transcription there; use native recognition elsewhere.
    const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!SpeechRecognitionCtor || isAppleMobile) {
      void startAiVoiceRecorder();
      return;
    }
    if (!window.isSecureContext) {
      setAiChatError('Voice typing needs a secure HTTPS connection. Open StudyMate AI using its https:// address.');
      return;
    }
    try {
      const recognition = new SpeechRecognitionCtor();
      speechRecognitionRef.current = recognition;
      recognition.lang = navigator.language || 'en-GB';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      voiceBaseTextRef.current = aiChatInput.trim();
      voiceFinalTextRef.current = '';
      recognition.onstart = () => { setAiChatError(''); setAiVoiceListening(true); };
      recognition.onresult = (event: any) => {
        let finalText = '';
        let interimText = '';
        for (let index = 0; index < event.results.length; index += 1) {
          const transcript = String(event.results[index]?.[0]?.transcript || '');
          if (event.results[index].isFinal) finalText += transcript;
          else interimText += transcript;
        }
        voiceFinalTextRef.current = finalText;
        const combined = [voiceBaseTextRef.current, voiceFinalTextRef.current, interimText].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        setAiChatInput(combined);
      };
      recognition.onerror = (event: any) => {
        setAiVoiceListening(false);
        speechRecognitionRef.current = null;
        const code = String(event?.error || 'mic-error');
        if (code === 'service-not-allowed' || code === 'network') {
          void startAiVoiceRecorder();
          return;
        }
        setAiChatError(code === 'not-allowed'
          ? 'Microphone permission is blocked. Allow microphone access for StudyMate AI in your browser settings, then try again.'
          : code === 'no-speech'
            ? 'I did not hear anything. Tap the microphone and try speaking again.'
            : 'Voice typing stopped (' + code + '). You can continue typing.');
      };
      recognition.onend = () => {
        setAiVoiceListening(false);
        speechRecognitionRef.current = null;
      };
      recognition.start();
    } catch {
      speechRecognitionRef.current = null;
      void startAiVoiceRecorder();
    }
  }

  function requestedAiExportFormats(question: string): AiChatExportFormat[] {
    const q = question.toLowerCase();
    // Ordinary help with an assignment or report must never create unsolicited files.
    // A clear file request and a named format are both required.
    const hasNamedFormat = /\b(word|docx|document|pdf|pptx?|powerpoint|presentation|slide deck|slides)\b/.test(q);
    const asksForFile = hasNamedFormat && (
      /\b(create|make|generate|export|download|save|prepare|produce|send|give me|provide|convert|turn this into|turn it into|put this in|make this in|make it in)\b/.test(q)
      || /\b(can|could|would) you\b.{0,80}\b(make|create|generate|prepare|export|download|put|turn)\b/.test(q)
      || /\b(i need|i want|i'd like)\b/.test(q)
      || /\b(this|that|it)\b.{0,45}\b(as|in|into)\b/.test(q)
    );
    if (!asksForFile) return [];
    const formats: AiChatExportFormat[] = [];
    if (/\b(word|docx|document|word document|word file)\b/.test(q)) formats.push('docx');
    if (/\b(pdf|portable document format)\b/.test(q)) formats.push('pdf');
    if (/\b(pptx?|powerpoint|slide deck|presentation|slides)\b/.test(q)) formats.push('pptx');
    return Array.from(new Set(formats));
  }

  function aiFileName(content: string, extension: string): string {
    const rows = String(content || '').split('\n');
    const firstSlideHeading = extension === 'pptx'
      ? rows.map(line => line.trim().match(/^(?:#{1,3}\s*)?(?:slide\s*)?\d{1,2}\s*[:.)—–-]\s*(.+)$/i)?.[1]).find(Boolean)
      : '';
    const firstHeading = rows.find(line => /^\s{0,3}#{1,2}\s+/.test(line));
    const sourceTitle = firstSlideHeading || firstHeading || 'StudyMate AI document';
    const title = String(sourceTitle)
      .replace(/^\s{0,3}#{1,6}\s*/, '')
      .replace(/[^a-z0-9 -]/gi, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 64) || 'studymate-ai-document';
    return title.toLowerCase() + '.' + extension;
  }

  function cleanExportLine(value: string): string {
    return String(value || '')
      .replace(/^\s{0,3}#{1,6}\s*/, '')
      .replace(/^\s*[-*+]\s+/, '')
      .replace(/^\s*\d+[.)]\s+/, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/_(.*?)_/g, '$1')
      .replace(/\x60(.*?)\x60/g, '$1')
      .trim();
  }

  async function exportAiChatMessage(message: AiChatMessage, format: AiChatExportFormat, requestedThemeId: string = pptThemeId) {
    if (!message.content.trim()) return;
    setAiChatError('');
    try {
      const title = aiFileName(message.content, format);
      if (format === 'docx') {
        const { Document, Packer, Paragraph, HeadingLevel } = await import('docx');
        const children: any[] = [];
        const rows = message.content.replace(/\r/g, '').split('\n');
        for (const row of rows) {
          const raw = row.trim();
          if (!raw) { children.push(new Paragraph({ text: '' })); continue; }
          if (/^#{1}\s+/.test(raw)) {
            children.push(new Paragraph({ text: cleanExportLine(raw), heading: HeadingLevel.HEADING_1, spacing: { before: 260, after: 120 } }));
          } else if (/^#{2}\s+/.test(raw)) {
            children.push(new Paragraph({ text: cleanExportLine(raw), heading: HeadingLevel.HEADING_2, spacing: { before: 210, after: 90 } }));
          } else if (/^#{3,6}\s+/.test(raw)) {
            children.push(new Paragraph({ text: cleanExportLine(raw), heading: HeadingLevel.HEADING_3, spacing: { before: 160, after: 70 } }));
          } else if (/^\s*[-*+]\s+/.test(raw)) {
            children.push(new Paragraph({ text: cleanExportLine(raw), bullet: { level: 0 }, spacing: { after: 70 } }));
          } else if (/^\s*\d+[.)]\s+/.test(raw)) {
            children.push(new Paragraph({ text: raw.trim(), spacing: { after: 70 } }));
          } else if (/^>\s?/.test(raw)) {
            children.push(new Paragraph({ text: raw.replace(/^>\s?/, ''), indent: { left: 360 }, spacing: { after: 90 } }));
          } else {
            children.push(new Paragraph({ text: cleanExportLine(raw), spacing: { after: 100, line: 340 } }));
          }
        }
        const doc = new Document({
          creator: 'StudyMate AI',
          title: title.replace(/\.docx$/i, ''),
          description: 'StudyMate AI generated academic document',
          sections: [{
            properties: { page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
            children
          }]
        });
        const blob = await Packer.toBlob(doc);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = title; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        return;
      }
      if (format === 'pdf') {
        const { jsPDF } = await import('jspdf');
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const left = 18, right = 18, maxWidth = 210 - left - right;
        let y = 20;
        const rows = message.content.replace(/\r/g, '').split('\n');
        const safe = (value: string) => cleanExportLine(value)
          .replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
          .replace(/…/g, '...').replace(/[•▪◦]/g, '-').replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
        for (const row of rows) {
          const raw = row.trim();
          if (!raw) { y += 3; continue; }
          const heading = /^#{1,6}\s+/.test(raw);
          const boldLead = /^\*\*[^*]+\*\*/.test(raw);
          pdf.setFont('helvetica', heading || boldLead ? 'bold' : 'normal');
          pdf.setFontSize(heading ? (/^#{1}\s/.test(raw) ? 17 : 13) : 10.5);
          const text = safe(raw.replace(/^\s*[-*+]\s+/, '- ').replace(/^>\s?/, ''));
          const wrapped = pdf.splitTextToSize(text, maxWidth);
          const lineHeight = heading ? 8 : 5.2;
          if (y + wrapped.length * lineHeight > 278) { pdf.addPage(); y = 18; }
          pdf.text(wrapped, left, y);
          y += wrapped.length * lineHeight + (heading ? 2 : 1.5);
        }
        pdf.save(title);
        return;
      }
      if (format === 'pptx') {
        const PptxGenJS = (await import('pptxgenjs')).default;
        const pptx = new PptxGenJS();
        pptx.layout = 'LAYOUT_WIDE';
        pptx.author = 'StudyMate AI';
        pptx.subject = 'Academic presentation';
        pptx.title = title.replace(/\.pptx$/i, '');
        const selectedTheme = AI_PPT_THEMES.find(theme => theme.id === requestedThemeId) || AI_PPT_THEMES[0];
        const darkTheme = selectedTheme.style === 'dark';
        pptx.theme = { headFontFace: 'Aptos Display', bodyFontFace: 'Aptos' };
        const slides = parsePowerPointSlides(message.content);
        if (!slides.length) {
          setAiChatError('The AI response did not contain structured slide headings. Ask it to regenerate the presentation using “Slide 1: Title” for each slide, with separate speaker notes.');
          return;
        }
        for (let index = 0; index < slides.length; index += 1) {
          const item = slides[index];
          const slide = pptx.addSlide();
          slide.background = { color: selectedTheme.background };
          const bulletLines = item.body.filter(line => line && !/^speaker notes?/i.test(line));
          const visualItems = item.visual?.items?.slice(0, 5) || [];
          const hasVisual = visualItems.length >= 2;
          let titleBox = { x: 0.72, y: 0.48, w: 11.85, h: 0.78 };
          let bodyBox = { x: 0.9, y: 1.72, w: 11.35, h: 4.82 };
          let titleColor = selectedTheme.title;
          let bodyColor = selectedTheme.text;

          if (selectedTheme.style === 'top-band') {
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 1.48, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            slide.addShape(pptx.ShapeType.rect, { x: 0.72, y: 1.48, w: 1.15, h: 0.055, line: { color: selectedTheme.accent2, transparency: 100 }, fill: { color: selectedTheme.accent2 } });
            titleBox = { x: 0.72, y: 0.38, w: 11.75, h: 0.78 };
            bodyBox = { x: 0.92, y: 1.9, w: 11.35, h: 4.52 };
            titleColor = 'FFFFFF';
          } else if (selectedTheme.style === 'split') {
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 4.15, h: 7.5, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            slide.addShape(pptx.ShapeType.rect, { x: 4.15, y: 0, w: 0.08, h: 7.5, line: { color: selectedTheme.accent2, transparency: 100 }, fill: { color: selectedTheme.accent2 } });
            titleBox = { x: 0.48, y: 0.85, w: 3.18, h: 4.75 };
            bodyBox = { x: 4.72, y: 0.95, w: 7.95, h: 5.75 };
            titleColor = 'FFFFFF';
          } else if (selectedTheme.style === 'dark') {
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.12, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            slide.addShape(pptx.ShapeType.ellipse, { x: 11.75, y: 0.72, w: 0.72, h: 0.72, line: { color: selectedTheme.accent2, transparency: 45 }, fill: { color: selectedTheme.accent2, transparency: 72 } });
            titleBox = { x: 0.78, y: 0.62, w: 10.65, h: 0.92 };
            bodyBox = { x: 0.95, y: 1.82, w: 11.3, h: 4.8 };
          } else if (selectedTheme.style === 'left-rail') {
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: 7.5, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            slide.addShape(pptx.ShapeType.rect, { x: 0.72, y: 1.35, w: 0.9, h: 0.06, line: { color: selectedTheme.accent2, transparency: 100 }, fill: { color: selectedTheme.accent2 } });
            titleBox = { x: 0.72, y: 0.42, w: 11.85, h: 0.78 };
            bodyBox = { x: 0.9, y: 1.75, w: 11.35, h: 4.75 };
          } else if (selectedTheme.style === 'card') {
            slide.addShape(pptx.ShapeType.rect, { x: 0.55, y: 1.52, w: 12.2, h: 5.38, rectRadius: 0.08, line: { color: selectedTheme.muted, transparency: 55 }, fill: { color: selectedTheme.surface } });
            slide.addShape(pptx.ShapeType.rect, { x: 0.78, y: 1.78, w: 0.09, h: 4.88, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            titleBox = { x: 0.72, y: 0.42, w: 11.85, h: 0.78 };
            bodyBox = { x: 1.08, y: 1.88, w: 11.15, h: 4.55 };
          } else if (selectedTheme.style === 'frame') {
            slide.addShape(pptx.ShapeType.rect, { x: 0.25, y: 0.25, w: 12.83, h: 0.06, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            slide.addShape(pptx.ShapeType.rect, { x: 0.25, y: 7.18, w: 12.83, h: 0.06, line: { color: selectedTheme.accent2, transparency: 100 }, fill: { color: selectedTheme.accent2 } });
            titleBox = { x: 0.72, y: 0.55, w: 11.85, h: 0.78 };
            bodyBox = { x: 0.9, y: 1.78, w: 11.35, h: 4.85 };
          } else {
            slide.addShape(pptx.ShapeType.rect, { x: 0.72, y: 1.34, w: 0.95, h: 0.055, line: { color: selectedTheme.accent, transparency: 100 }, fill: { color: selectedTheme.accent } });
            bodyBox = { x: 0.9, y: 1.68, w: 11.35, h: 4.82 };
          }

          slide.addText(item.title || 'Key points', {
            ...titleBox,
            fontFace: 'Aptos Display', fontSize: selectedTheme.style === 'split' ? 25 : 28,
            bold: true, color: titleColor, margin: 0, breakLine: false,
            valign: 'middle', fit: 'shrink'
          });
          if (hasVisual) bodyBox = {
            ...bodyBox,
            h: Math.min(bodyBox.h, item.visual?.type === 'bars' ? 3.2 : (selectedTheme.style === 'split' ? 3.75 : 3.45))
          };
          slide.addText(bulletLines.join('\n'), {
            ...bodyBox,
            fontFace: 'Aptos', fontSize: selectedTheme.style === 'split' ? 17 : 19,
            color: bodyColor, breakLine: false, paraSpaceAfter: 15,
            bullet: { indent: 16 }, margin: 0.12, valign: 'top', fit: 'shrink'
          });

          if (hasVisual && item.visual?.type === 'bars' && item.visual.bars?.length) {
            const bars = item.visual.bars;
            const visualX = selectedTheme.style === 'split' ? 4.72 : 0.9;
            const visualW = selectedTheme.style === 'split' ? 7.95 : 11.35;
            const labelW = selectedTheme.style === 'split' ? 1.35 : 2.1;
            const valueW = 0.78;
            const trackX = visualX + labelW;
            const trackW = visualW - labelW - valueW - 0.12;
            const visualY = 5.28;
            const rowH = bars.length > 3 ? 0.25 : 0.3;
            const maxValue = Math.max(1, ...bars.map(bar => bar.value));
            bars.forEach((bar, barIndex) => {
              const y = visualY + barIndex * rowH;
              slide.addText(bar.label, {
                x: visualX, y, w: labelW - 0.08, h: rowH - 0.025,
                fontFace: 'Aptos', fontSize: selectedTheme.style === 'split' ? 7 : 8.5,
                color: selectedTheme.text, bold: true, fit: 'shrink', margin: 0,
                valign: 'middle', breakLine: false
              });
              slide.addShape(pptx.ShapeType.rect, {
                x: trackX, y: y + 0.055, w: trackW, h: rowH - 0.12,
                line: { color: selectedTheme.muted, transparency: 100 },
                fill: { color: selectedTheme.muted, transparency: 78 }
              });
              slide.addShape(pptx.ShapeType.rect, {
                x: trackX, y: y + 0.055, w: Math.max(0.015, trackW * bar.value / maxValue), h: rowH - 0.12,
                line: { color: selectedTheme.accent, transparency: 100 },
                fill: { color: selectedTheme.accent }
              });
              slide.addText(String(bar.value) + bar.unit, {
                x: trackX + trackW + 0.05, y, w: valueW - 0.05, h: rowH - 0.025,
                fontFace: 'Aptos', fontSize: 8, color: selectedTheme.text,
                bold: true, align: 'right', valign: 'middle', margin: 0, fit: 'shrink'
              });
            });
          } else if (hasVisual) {
            const visualX = selectedTheme.style === 'split' ? 4.72 : 0.9;
            const visualW = selectedTheme.style === 'split' ? 7.95 : 11.35;
            const visualY = 5.42;
            const visualH = 1.0;
            const arrowGap = visualItems.length <= 3 ? 0.38 : 0.27;
            const cardW = (visualW - arrowGap * (visualItems.length - 1)) / visualItems.length;
            visualItems.forEach((visualItem, visualIndex) => {
              const x = visualX + visualIndex * (cardW + arrowGap);
              slide.addShape(pptx.ShapeType.rect, {
                x, y: visualY, w: cardW, h: visualH,
                line: { color: selectedTheme.accent, width: 1 },
                fill: { color: selectedTheme.surface, transparency: selectedTheme.style === 'dark' ? 8 : 0 }
              });
              slide.addText(visualItem, {
                x: x + 0.07, y: visualY + 0.08, w: cardW - 0.14, h: visualH - 0.16,
                fontFace: 'Aptos', fontSize: selectedTheme.style === 'split' ? 8 : 10,
                color: selectedTheme.text, bold: true, align: 'center', valign: 'middle',
                fit: 'shrink', margin: 0.03, breakLine: false
              });
              if (visualIndex < visualItems.length - 1) {
                slide.addText('›', {
                  x: x + cardW, y: visualY + 0.16, w: arrowGap, h: 0.62,
                  fontFace: 'Aptos Display', fontSize: 22, bold: true,
                  color: selectedTheme.accent2, align: 'center', valign: 'middle', margin: 0
                });
              }
            });
          }
          slide.addText((index + 1).toString().padStart(2, '0') + ' / ' + slides.length, {
            x: 0.72, y: 7.08, w: 11.85, h: 0.18,
            fontFace: 'Aptos', fontSize: 8, color: selectedTheme.muted,
            margin: 0, align: 'right'
          });
          slide.addNotes(item.notes.join('\n') || item.body.join('\n'));
        }
        await pptx.writeFile({ fileName: title });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (format === 'pptx' && /valid JavaScript MIME type|dynamically imported module|failed to fetch|loading chunk/i.test(message)) {
        setAiChatError('The PowerPoint generator could not load, usually because this page has an older cached file. Refresh StudyMate and try the PowerPoint download again.');
      } else {
        setAiChatError(message || 'The document could not be created. Please try again.');
      }
    }
  }

  function buildCurrentChatSummary(
    messages: AiChatMessage[],
    previousSummary: string,
    previouslyArchivedCount: number
  ): string {
    // Keep a compact in-memory summary only for this active conversation.
    // Nothing is persisted or restored after the page is reloaded.
    const archiveEnd = Math.max(0, messages.length - 120);
    if (archiveEnd <= previouslyArchivedCount) return previousSummary.slice(-10000);
    const newlyArchived = messages.slice(previouslyArchivedCount, archiveEnd)
      .map(item => {
        const files = (item.attachments || []).map(file =>
          '[Earlier attachment: ' + file.name + '] ' + String(file.extractedText || '').slice(0, 1600)
        ).join('\n');
        return (item.role === 'user' ? 'Student: ' : 'StudyMate: ')
          + String(item.content || '').trim()
          + (files ? '\n' + files : '');
      })
      .filter(line => line.length > 10)
      .join('\n');
    return [previousSummary, newlyArchived].filter(Boolean).join('\n').slice(-10000);
  }

  function clearAiChatConversation() {
    if (aiChatLoading || aiChatFilesProcessing || aiVoiceTranscribing) return;
    if (!window.confirm('Clear this conversation? This chat will not be saved or restored.')) return;
    if (aiVoiceListening || aiVoiceRecording) toggleAiVoiceTyping();
    setAiChatMessages([]);
    setAiChatMemorySummary('');
    setAiChatInput('');
    setAiChatAttachments([]);
    setAiChatError('');
    aiChatStickToBottomRef.current = true;
    requestAnimationFrame(() => aiChatInputRef.current?.focus());
  }

  async function sendAiChatMessage() {
    const typedQuestion = aiChatInput.trim();
    const pendingFiles = [...aiChatAttachments];
    if ((!typedQuestion && !pendingFiles.length) || !supabase || aiChatLoading || aiChatFilesProcessing || aiVoiceTranscribing) return;
    const question = typedQuestion || 'Please analyse the attached file(s), explain what they contain and help me with them.';
    const alreadyQueued = pendingFiles.length === 0
      && aiChatMessages[aiChatMessages.length - 1]?.role === 'user'
      && aiChatMessages[aiChatMessages.length - 1]?.content === question;
    // Keep up to 120 full messages in local working memory. Only the
    // model prompt below is narrowed to its latest 16 conversational turns.
    const previousMessages = (alreadyQueued ? aiChatMessages.slice(0, -1) : aiChatMessages).slice(-120);
    const recentConversationText = previousMessages.slice(-8).map(message => message.content || '').join(' ');
    const explicitQuestionContext = question.toUpperCase();
    const recentCourseContext = (question + ' ' + recentConversationText).toUpperCase();
    const normaliseCourseMatch = (value: string) => ' ' + String(value || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim() + ' ';
    const courseForText = (text: string) => {
      const searchableText = normaliseCourseMatch(text);
      return courses.find(course => {
        const code = String(course.course_code || '').split('-')[0].trim();
        const title = String(course.title || '').trim();
        const aliases = [code, title];
        // Common degree/course abbreviations must resolve to the actual enrolled module.
        // In this programme HRD is the display abbreviation for HRM101 Human Resource Development.
        if (/^human resource development$/i.test(title)) aliases.push('HRD', 'HUMAN RESOURCE DEVELOPMENT');
        if (/^microeconomics$/i.test(title)) aliases.push('MICRO ECON', 'MICROECON');
        if (/^academic writing skills$/i.test(title)) aliases.push('ACADEMIC WRITING', 'ENGLISH', 'ENGLISH LANGUAGE', 'ENG101');
        if (/^ict skills for business$/i.test(title)) aliases.push('ICT SKILLS');
        return aliases.some(alias => {
          const normalisedAlias = normaliseCourseMatch(alias);
          return normalisedAlias.length > 2 && searchableText.includes(normalisedAlias);
        });
      }) || null;
    };
    // A course named in the newest message takes priority over older course
    // mentions, while short follow-ups inherit the recent conversation's course.
    const requestedCourse = courseForText(explicitQuestionContext) || courseForText(recentCourseContext);
    // An explicitly named subject controls retrieval; otherwise use only a
    // course actually selected in the current workspace or AI context.
    const chatCourse = requestedCourse || activeAiChatCourse || null;
    // Resolve a likely assessment record for deadline questions even when the
    // student opens the global chat from Home instead of opening the assignment first.
    const assignmentQueryText = question + ' ' + recentConversationText;
    const isDeadlineLookup = /\b(deadline|due date|due on|submission date|submit by|when.*due)\b/i.test(assignmentQueryText);
    const isAssessmentLookup = isDeadlineLookup || /\b(assignment|assessment|coursework|written|report|essay|presentation|exam|test|quiz)\b/i.test(assignmentQueryText);
    const wantsWrittenReport = /\bwritten\b|\breport\b|\bwriport\b|\bwriten\b/i.test(assignmentQueryText);
    const courseAssignmentsForChat = chatCourse && isAssessmentLookup
      ? allAssignments.filter(item => item.course_id === chatCourse.id)
      : [];
    const rankedChatAssignments = courseAssignmentsForChat.map(item => {
      const itemTitle = String(item.title || '');
      const itemDescription = String(item.description || '');
      const itemText = (itemTitle + ' ' + itemDescription).toLowerCase();
      let score = 0;
      if (wantsWrittenReport && detectAssignmentKind(itemTitle, itemDescription) === 'Written report') score += 12;
      if (/\b(presentation|slides|powerpoint)\b/i.test(assignmentQueryText) && detectAssignmentKind(itemTitle, itemDescription) === 'Presentation') score += 10;
      if (/\bessay\b/i.test(assignmentQueryText) && detectAssignmentKind(itemTitle, itemDescription) === 'In-class essay') score += 10;
      const terms = [...new Set((assignmentQueryText.toLowerCase().match(/[a-z0-9]{4,}/g) || [])
        .filter(term => !['when', 'what', 'where', 'which', 'have', 'your', 'with', 'from', 'that', 'this', 'deadline', 'written'].includes(term)))];
      for (const term of terms) if (itemText.includes(term)) score += 1;
      if (isDeadlineLookup && item.due_at) score += 3;
      return { item, score };
    }).sort((a, b) => b.score - a.score);
    const inferredChatAssignment = rankedChatAssignments.length
      && rankedChatAssignments[0].score > 0
      && (rankedChatAssignments.length === 1 || rankedChatAssignments[0].score > rankedChatAssignments[1].score)
      ? rankedChatAssignments[0].item
      : null;
    const chatAssignment = selectedAssignment && (!chatCourse || selectedAssignment.course_id === chatCourse.id)
      ? selectedAssignment
      : inferredChatAssignment;
    // Keep course-named conversations with that course even when the student
    // started from Home or the global launcher rather than a course workspace.
    const chatCourseNotes = chatCourse
      ? studyRoomNotes.find(note => note.course_id === chatCourse.id)
        || (masterNotes && selectedCourse?.id === chatCourse.id ? masterNotes : null)
      : null;
    const isQuickGreeting = pendingFiles.length === 0 && /^(hi|hello|hey|heya|hiya|yo|yo there|hey there|good morning|good afternoon|good evening|howdy|salaam|assalaamu alaikum|how are you|ssp|s['’]?up|wassup|wsg|what's up|whats up|sup)[!.?\\s]*$/i.test(question);
    const history = isQuickGreeting ? [] : previousMessages.slice(-16);
    const exportFormats = requestedAiExportFormats(question);
    const attachmentPreviews: AiChatAttachmentPreview[] = pendingFiles.map(({ id, name, mimeType, kind, previewUrl, extractedText }) => ({
      id, name, mimeType, kind, previewUrl,
      // Keep a short extract for later follow-ups, never the original binary.
      extractedText: String(extractedText || '').slice(0, 3500),
    }));
    const userConversation: AiChatMessage[] = [
      ...previousMessages,
      { role: 'user', content: question, attachments: attachmentPreviews },
    ];
    const pendingMemorySummary = buildCurrentChatSummary(userConversation, aiChatMemorySummary, 0);
    const pendingArchivedCount = Math.max(0, userConversation.length - 120);
    setAiChatMemorySummary(pendingMemorySummary);
    setAiChatInput('');
    setAiChatAttachments([]);
    setAiChatError('');
    if (!alreadyQueued) {
      setAiChatMessages(current => [...current, {
        role: 'user' as const,
        content: question,
        attachments: attachmentPreviews
      }].slice(-120));
    }
    setAiChatLoading(true);
    try {
      setAiChatMessages(current => [...current, { role: 'assistant' as const, content: '', exportFormats }].slice(-120));
      const data = await streamAiChatReply({
        action: 'chat',
        courseTitle: isQuickGreeting ? '' : (chatCourse?.title || ''),
        courseCode: isQuickGreeting ? '' : (chatCourse?.course_code || ''),
        courseId: isQuickGreeting ? '' : (chatCourse?.id || ''),
        userId: isQuickGreeting ? '' : (userId || ''),
        sections: isQuickGreeting ? [] : (chatCourseNotes?.body?.sections || []),
        studentPreferences: isQuickGreeting ? {} : studyPreferences,
        message: question,
        requestedExportFormats: exportFormats,
        attachments: pendingFiles,
        history,
        memorySummary: isQuickGreeting ? '' : aiChatMemorySummary,
        studyContext: isQuickGreeting ? null : (aiChatStudyContext?.content ? aiChatStudyContext : null),
        appContext: {
          page,
          courseSection: page === 'Course Workspace' ? courseSection : '',
          courseTitle: chatCourse?.title || '',
          courseCode: chatCourse?.course_code || '',
          masterNotesTitle: masterNotes && selectedCourse?.id === chatCourse?.id ? masterNotes.title : '',
          masterNotesSearch: page === 'Course Workspace' && courseSection === 'notes' ? masterNotesSearch : '',
          selectedAssignment: chatAssignment ? {
            title: String(chatAssignment.title || '').slice(0, 180),
            description: String(chatAssignment.description || '').slice(0, 1200),
            dueAt: chatAssignment.due_at || null,
          } : null,
          librarySearch: page === 'Lecture Library' ? librarySearch : '',
          libraryFolder: page === 'Lecture Library' ? libraryFolderFilter : '',
          studyRoomGoal: page === 'Study Room' ? studyPreferences.goal : '',
        },
      }, streamedText => {
        setAiChatMessages(current => {
          const next = [...current];
          const target = next.length - 1;
          if (target >= 0 && next[target]?.role === 'assistant') next[target] = { ...next[target], content: streamedText };
          return next.slice(-120);
        });
      });
      if (!data?.answer) throw new Error('StudyMate AI returned an empty answer.');
      const assistantAskedForMissingSource = /(?:\b(?:file|brief|document)\b.{0,90}\b(?:hasn't|has not|didn't|did not|has not come through|isn't attached|is not attached|is missing)\b|\b(?:please|if you can|could you)\b.{0,90}\b(?:upload|attach|paste|send)\b.{0,90}\b(?:file|brief|document|details)\b|\bcan't (?:see|access|find)\b.{0,50}\b(?:file|brief|document)\b)/i.test(data.answer);
      const finalExportFormats = assistantAskedForMissingSource ? [] : exportFormats;
      setAiChatMessages(current => {
        const next = [...current];
        const target = next.length - 1;
        if (target >= 0 && next[target]?.role === 'assistant') {
          next[target] = { ...next[target], content: data.answer, exportFormats: finalExportFormats };
        }
        return next.slice(-120);
      });
      const completedConversation: AiChatMessage[] = [
        ...userConversation,
        {
          role: 'assistant',
          content: data.answer,
          exportFormats: finalExportFormats,
        },
      ];
      const nextMemorySummary = buildCurrentChatSummary(completedConversation, pendingMemorySummary, pendingArchivedCount);
      setAiChatMemorySummary(nextMemorySummary);
    } catch (error) {
      setAiChatError(error instanceof Error ? error.message : 'Could not get an AI answer. Your question is still visible above; please try again.');
    } finally {
      setAiChatLoading(false);
    }
  }

  async function refreshMasterNotesRevision() {
    if (!supabase || !selectedCourse?.id) {
      setMasterNotesActionMessage('Select a course before refreshing its saved Master Notes.');
      return;
    }
    setMasterNotesRevisionRefreshing(true);
    setMasterNotesActionMessage('');
    try {
      const { data, error } = await supabase
        .from('master_notes')
        .select('id, course_id, title, body, revision, updated_at')
        .eq('course_id', selectedCourse.id)
        .maybeSingle();
      if (error) throw error;
      setMasterNotes(data ?? null);
      setMasterNotesActionMessage(data ? 'Latest saved Master Notes revision loaded.' : 'No saved Master Notes record was found for this course.');
    } catch (error) {
      setMasterNotesActionMessage(error instanceof Error ? error.message : 'Could not refresh the saved Master Notes revision.');
    } finally {
      setMasterNotesRevisionRefreshing(false);
    }
  }

  async function downloadMasterNotesPdf() {
    const sections = Array.isArray(masterNotes?.body?.sections) ? masterNotes.body.sections : [];
    if (!sections.length) {
      setMasterNotesActionMessage('There are no Master Notes chapters to export yet.');
      return;
    }
    const pdfModule = masterNotesPdfModuleRef.current;
    if (!pdfModule) {
      setMasterNotesPdfStatus('loading');
      setMasterNotesActionMessage('Preparing the PDF exporter. Please try again in a moment.');
      try {
        const module = await import('jspdf');
        masterNotesPdfModuleRef.current = module;
        setMasterNotesPdfStatus('ready');
      } catch {
        setMasterNotesPdfStatus('error');
        setMasterNotesActionMessage('PDF tools could not be loaded. Please reopen Master Notes and try again.');
        return;
      }
    }
    try {
      // Use the already-loaded module so the PDF is built inside the user's
      // tap gesture instead of waiting for a network chunk on iOS Safari.
      const jsPDF = masterNotesPdfModuleRef.current!.jsPDF;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const left = 18;
      const right = 18;
      const width = 210 - left - right;
      let y = 22;
      const safe = (value: unknown) => String(value ?? '')
        .replace(/[’‘]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[–—]/g, '-')
        .replace(/…/g, '...')
        .replace(/[•▪◦]/g, '-')
        .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '')
        .trim();
      const addPageIfNeeded = (height: number) => {
        if (y + height > 277) {
          pdf.addPage();
          y = 20;
        }
      };
      const writeText = (value: unknown, options: { size?: number; bold?: boolean; gap?: number; indent?: number } = {}) => {
        const text = safe(value);
        if (!text) return;
        const size = options.size ?? 10.5;
        const gap = options.gap ?? 4;
        pdf.setFont('helvetica', options.bold ? 'bold' : 'normal');
        pdf.setFontSize(size);
        const wrapped = pdf.splitTextToSize(text, width - (options.indent ?? 0));
        const lineHeight = size * 0.42;
        addPageIfNeeded(wrapped.length * lineHeight + gap);
        pdf.text(wrapped, left + (options.indent ?? 0), y);
        y += wrapped.length * lineHeight + gap;
      };
      const addSectionHeading = (value: unknown, level: 1 | 2 | 3 = 2) => {
        const size = level === 1 ? 17 : level === 2 ? 13 : 11.5;
        addPageIfNeeded(size * 0.6 + 10);
        y += 3;
        writeText(value, { size, bold: true, gap: 5 });
      };

      pdf.setFillColor(239, 245, 253);
      pdf.rect(0, 0, 210, 297, 'F');
      pdf.setTextColor(36, 67, 110);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.text('STUDYMATE AI  /  COURSE COMPANION', left, 35);
      pdf.setFontSize(26);
      const coverTitle = safe(selectedCourse?.title || masterNotes?.title || 'Master Notes');
      const titleLines = pdf.splitTextToSize(coverTitle, width);
      pdf.text(titleLines, left, 82);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(14);
      pdf.text(safe(selectedCourse?.course_code || 'Consolidated learning document'), left, 102);
      pdf.setFontSize(11);
      pdf.setTextColor(83, 104, 132);
      pdf.text(sections.length + ' learning chapters', left, 119);
      const keyIdeaCount = sections.reduce((total: number, section: GeneratedNoteSection) => total + (section.keyPoints?.length || 0), 0);
      pdf.text(keyIdeaCount + ' key ideas', left, 127);
      pdf.text('Revision ' + String(masterNotes?.revision || 1), left, 135);
      pdf.text('Generated ' + new Date().toLocaleDateString('en-GB'), left, 143);

      pdf.addPage();
      y = 20;
      pdf.setTextColor(36, 67, 110);
      addSectionHeading('Contents', 1);
      sections.forEach((section: GeneratedNoteSection, index: number) => {
        writeText((index + 1) + '. ' + safe(section.title || section.sourceTitle), { size: 10.5, gap: 3 });
      });
      if (Array.isArray(masterNotes?.body?.aiStudyGuide?.learningObjectives) && masterNotes.body.aiStudyGuide.learningObjectives.length) {
        addSectionHeading('Learning objectives', 2);
        masterNotes?.body?.aiStudyGuide?.learningObjectives?.forEach((item: string) => writeText('• ' + item, { indent: 2 }));
      }

      sections.forEach((section: GeneratedNoteSection, index: number) => {
        pdf.addPage();
        y = 20;
        pdf.setTextColor(36, 67, 110);
        addSectionHeading('CHAPTER ' + String(index + 1).padStart(2, '0'), 3);
        addSectionHeading(section.title || section.sourceTitle || 'Course topic', 1);
        writeText('Based on ' + String(section.sourceTitle || 'lecturer material') + (section.weekLabel ? ' · ' + section.weekLabel : ''), { size: 9, gap: 8 });
        pdf.setTextColor(42, 52, 68);

        if (Array.isArray(section.topicBlocks) && section.topicBlocks.length) {
          section.topicBlocks.forEach((topic: StudyTopicBlock) => {
            addSectionHeading(topic.title, 2);
            (Array.isArray(topic.paragraphs) ? topic.paragraphs : []).forEach(paragraph => writeText(paragraph));
          });
        } else if (section.content) {
          addSectionHeading('Lecturer content', 2);
          String(section.content).split(/\n{2,}/).forEach(paragraph => writeText(paragraph));
        }

        if (section.summary) {
          addSectionHeading('Chapter summary', 2);
          writeText(section.summary);
        }
        if (section.keyPoints?.length) {
          addSectionHeading('Key ideas', 2);
          section.keyPoints.forEach((point: string) => writeText('• ' + point, { indent: 2 }));
        }
        if (section.glossary?.length) {
          addSectionHeading('Terms and definitions', 2);
          section.glossary.forEach((item: { term: string; definition: string }) => {
            writeText(item.term, { bold: true, gap: 1 });
            writeText(item.definition, { indent: 3, gap: 4 });
          });
        }
      });

      const pageCount = pdf.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        pdf.setPage(page);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(118, 132, 153);
        pdf.text('StudyMate AI · ' + safe(selectedCourse?.course_code || 'Master Notes'), left, 288);
        pdf.text(page + ' / ' + pageCount, 192, 288, { align: 'right' });
      }

      const fileBase = safe((selectedCourse?.course_code || selectedCourse?.title || 'Master-Notes').replace(/[^a-z0-9-]/gi, '-')).replace(/\s+/g, '-').toLowerCase();
      const fileName = (fileBase || 'studymate-master-notes') + '-master-notes.pdf';
      const pdfBlob = pdf.output('blob') as Blob;
      const shareNavigator = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
        share?: (data: ShareData) => Promise<void>;
      };
      const pdfFile = typeof File !== 'undefined'
        ? new File([pdfBlob], fileName, { type: 'application/pdf' })
        : null;
      const shareData: ShareData = pdfFile
        ? { title: safe(selectedCourse?.title || 'StudyMate Master Notes'), files: [pdfFile] }
        : { title: safe(selectedCourse?.title || 'StudyMate Master Notes') };

      // iOS: use the native share sheet so students can choose "Save to Files".
      // Calling share synchronously after PDF generation preserves user activation.
      if (pdfFile && shareNavigator.share && shareNavigator.canShare?.(shareData)) {
        try {
          await shareNavigator.share(shareData);
          setMasterNotesActionMessage('PDF ready. Choose “Save to Files” in the iPhone share sheet to keep a copy.');
          return;
        } catch (shareError) {
          if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
          // Continue to the regular browser download if the share sheet is unavailable.
        }
      }

      // Browser fallback: create a real PDF Blob download rather than relying
      // on jsPDF's delayed hidden-link save, which Safari may silently ignore.
      const objectUrl = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      link.target = '_blank';
      link.rel = 'noopener';
      link.style.position = 'fixed';
      link.style.left = '-9999px';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setMasterNotesActionMessage('Your PDF has been prepared. On iPhone, use Share → Save to Files if Safari opens the document instead of downloading it.');
    } catch (error) {
      setMasterNotesActionMessage(error instanceof Error ? error.message : 'Master Notes PDF could not be created. Please try again.');
    }
  }

  function askAiAboutMasterNotes(topic?: string) {
    const course = selectedCourse || selectedStudyCourse;
    const notes = masterNotes?.course_id === course?.id
      ? masterNotes
      : selectedStudyNotes?.course_id === course?.id
        ? selectedStudyNotes
        : masterNotes || selectedStudyNotes;
    const sections = Array.isArray(notes?.body?.sections) ? notes.body.sections : [];
    if (!sections.length) {
      setAiChatError('There are no lecturer-note chapters available for this course yet.');
      return;
    }

    const normalizedTopic = String(topic || '').trim().toLowerCase();
    const activeSection = normalizedTopic
      ? sections.find((section: GeneratedNoteSection) => {
          const title = String(section.title || '').trim().toLowerCase();
          const sourceTitle = String(section.sourceTitle || '').trim().toLowerCase();
          return title === normalizedTopic
            || sourceTitle === normalizedTopic
            || title.includes(normalizedTopic)
            || sourceTitle.includes(normalizedTopic);
        }) || null
      : null;
    const selectedSections = activeSection ? [activeSection] : sections;
    const courseLabel = [course?.course_code, course?.title].filter(Boolean).join(' — ');

    const chapterContent = selectedSections.map((section: GeneratedNoteSection, index: number) => {
      const title = cleanMasterNoteText(section.title || section.sourceTitle || 'Course topic');
      const lecturerBlocks = Array.isArray(section.topicBlocks)
        ? section.topicBlocks.map((block: StudyTopicBlock) =>
            [cleanMasterNoteText(block.title), ...(block.paragraphs || []).map(cleanMasterNoteText)].filter(Boolean).join('\n')
          ).filter(Boolean).join('\n\n')
        : '';
      const keyPoints = Array.isArray(section.keyPoints) ? section.keyPoints.map(cleanMasterNoteText).filter(Boolean) : [];
      const glossary = Array.isArray(section.glossary)
        ? section.glossary.map((item: any) => [cleanMasterNoteText(item.term), cleanMasterNoteText(item.definition)].filter(Boolean).join(': '))
        : [];
      return [
        'CHAPTER: ' + title,
        section.sourceTitle ? 'LECTURER SOURCE: ' + cleanMasterNoteText(section.sourceTitle) : '',
        section.weekLabel ? 'WEEK: ' + cleanMasterNoteText(section.weekLabel) : '',
        lecturerBlocks ? 'LECTURER CONTENT:\n' + lecturerBlocks : '',
        section.content ? 'LECTURER CONTENT:\n' + cleanMasterNoteText(section.content) : '',
        section.summary ? 'CHAPTER SUMMARY:\n' + cleanMasterNoteText(section.summary) : '',
        keyPoints.length ? 'KEY IDEAS:\n' + keyPoints.map(item => '• ' + item).join('\n') : '',
        glossary.length ? 'TERMS AND DEFINITIONS:\n' + glossary.join('\n') : '',
      ].filter(Boolean).join('\n\n');
    }).filter(Boolean).join('\n\n---\n\n').slice(0, 16000);

    const sourceMaterialIds: string[] = Array.from(new Set<string>(
      selectedSections
        .map((section: GeneratedNoteSection): string => String(section.sourceMaterialId || '').trim())
        .filter((id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    ));

    const activeTitle = activeSection
      ? cleanMasterNoteText(activeSection.title || activeSection.sourceTitle || topic || 'Selected chapter')
      : cleanMasterNoteText(notes?.title || 'Master Notes');

    if (course?.id) {
      setAiChatContextCourseId(course.id);
      setStudyRoomCourseId(course.id);
    }
    setAiChatStudyContext({
      title: activeTitle,
      content: chapterContent,
      mode: 'master_notes',
      sourceMaterialIds,
    });

    const prompt = activeSection
      ? 'I am revising the "' + activeTitle + '" chapter in my ' + (courseLabel || 'course') + ' Master Notes. Teach me from this chapter and its linked lecturer source only. Explain difficult ideas clearly, use examples supported by the notes, and test my understanding.'
      : 'I am revising my ' + (courseLabel || 'course') + ' Master Notes. Use the supplied lecturer-note chapters and their linked lecturer sources only. Help me revise, explain difficult ideas and test my understanding. Keep assignments and coursework briefs separate.';
    setAiChatInput(prompt);
    setAiChatError('');
    setAiChatBubbleOpen(true);
  }

  async function generateMasterNotesDocument() {
    if (!supabase || !isManager || !selectedCourse || !masterNotes || !(masterNotes.body?.sections?.length)) return;
    setMasterGuideLoading(true);
    setMasterGuideError('');
    try {
      // Generate in small batches so every uploaded lecture source is covered.
      // The old single-request path silently discarded sources after the first ten.
      const allSections = [...masterNotes.body.sections]
        .filter((section: GeneratedNoteSection) => Boolean(section && (section.content || section.summary || section.topicBlocks?.length)))
        .sort(compareNoteSections);
      const batches: GeneratedNoteSection[][] = [];
      for (let index = 0; index < allSections.length; index += 2) batches.push(allSections.slice(index, index + 2));
      const generatedGuides: any[] = [];
      setMasterGuideProgress('Preparing ' + allSections.length + ' lecturer sources…');
      for (let index = 0; index < batches.length; index += 1) {
        setMasterGuideError('');
        setMasterGuideProgress('Creating topic group ' + (index + 1) + ' of ' + batches.length + '…');
        const data = await invokeStudyMateAI({
          action: 'study_guide',
          courseTitle: selectedCourse.title,
          courseCode: selectedCourse.course_code || '',
          sections: batches[index],
          studentPreferences: studyPreferences,
        });
        if (!data?.guide?.chapters?.length) {
          throw new Error('StudyMate could not finish batch ' + (index + 1) + ' of ' + batches.length + '. Your previous saved study guide is still available. Please retry.');
        }
        generatedGuides.push(data.guide);
        setMasterGuideProgress('Completed ' + Math.min((index + 1) * 2, allSections.length) + ' of ' + allSections.length + ' lecturer sources…');
      }
      const uniqueStrings = (items: unknown[]) => [...new Set(items.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(item => item.trim()))];
      const mergedGuide = {
        courseOverview: uniqueStrings(generatedGuides.map(guide => guide.courseOverview))[0] || 'A structured guide to the uploaded lecturer materials.',
        learningObjectives: uniqueStrings(generatedGuides.flatMap(guide => Array.isArray(guide.learningObjectives) ? guide.learningObjectives : [])),
        chapters: generatedGuides.flatMap(guide => Array.isArray(guide.chapters) ? guide.chapters : []),
        revisionQuestions: generatedGuides.flatMap(guide => Array.isArray(guide.revisionQuestions) ? guide.revisionQuestions : []),
        flashcards: generatedGuides.flatMap(guide => Array.isArray(guide.flashcards) ? guide.flashcards : []),
        studyTips: uniqueStrings(generatedGuides.flatMap(guide => Array.isArray(guide.studyTips) ? guide.studyTips : [])),
        sourceCoverage: {
          sourceCount: allSections.length,
          generatedBatchCount: generatedGuides.length,
          sourceTitles: allSections.map(section => section.sourceTitle || section.title || 'Course material'),
          generatedAt: new Date().toISOString(),
        },
      };
      if (!mergedGuide.chapters.length) throw new Error('The study guide did not contain any chapters. Your previous version has been kept.');
      const updatedBody = { ...masterNotes.body, aiStudyGuide: mergedGuide, aiStudyGuideGeneratedAt: new Date().toISOString(), aiStudyGuideStale: false };
      const { data: saved, error: saveError } = await supabase.from('master_notes')
        .update({ body: updatedBody, revision: (masterNotes.revision || 0) + 1 })
        .eq('id', masterNotes.id).select('id, course_id, title, body, revision').single();
      if (saveError) throw saveError;
      setMasterNotes(saved);
      setMasterGuideError('');
    } catch (error) {
      setMasterGuideError(error instanceof Error ? error.message : 'Could not create the study document. Your previous saved notes have been kept.');
    } finally { setMasterGuideLoading(false); }
  }

  // Build the AI-explained course document automatically the first time an
  // authorised uploader opens a course's Master Notes. Each course/revision is
  // attempted once per session; failed generations remain available for manual retry.
  // Master Notes are lecturer-material only. AI help is available exclusively through the floating chat bubble.

  async function generateAiStudyGuide() {
    if (!supabase || !selectedStudyNotes || !selectedStudyCourse) return;
    setAiStudyLoading(true);
    setAiStudyError('');
    // Keep the last successful guide visible until a replacement is fully generated.
    resetAiQuiz();
    try {
      const data = await invokeStudyMateAI({
        action: 'study_guide',
        courseTitle: selectedStudyCourse.title,
        courseCode: selectedStudyCourse.course_code || '',
        sections: selectedStudyNotes?.body?.sections || [],
        studentPreferences: studyPreferences,
      });
      if (!data?.guide) throw new Error('The AI response did not contain a study guide.');
      setAiStudyGuide(data.guide);
    } catch (error) {
      setAiStudyError(error instanceof Error ? error.message : 'Something went wrong while generating your study guide.');
    } finally {
      setAiStudyLoading(false);
    }
  }


  // Keep the full-screen assignment reader from scrolling the page behind it.
  useEffect(() => {
    if (!selectedAssignmentId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedAssignmentId(null);
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleEscape);
    };
  }, [selectedAssignmentId]);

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
    setSelectedAssignmentId(null);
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

  function closeCourseWorkspace() {
    if (window.history.state?.studyMatePage === 'Course Workspace') {
      window.history.back();
      return;
    }
    setSelectedCourseId(null);
    setPage('My Courses');
  }

  function goBack() {
    if (page !== 'Home') {
      window.history.back();
    }
  }

  async function auth(_mode: 'in' | 'up' = 'in') {
    if (!supabase) { setMessage('StudyMate backend is not configured.'); return; }
    if (!email || !password) { setMessage('Enter your manager email and password.'); return; }
    setLoading(true);
    setMessage('');
    try {
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) { setMessage(result.error.message); return; }
      const { data: managerAccess, error: managerError } = await supabase.rpc('is_studymate_manager');
      if (managerError || managerAccess !== true) {
        await supabase.auth.signOut();
        setSession(false);
        setUserId(null);
        setUserEmail('');
        setIsManager(false);
        setMessage('This account is not authorised to manage StudyMate. The public classroom remains available without signing in.');
        return;
      }
      setIsManager(true);
      setManagerSignInOpen(false);
      setPassword('');
      setMessage('');
    } catch {
      setMessage('Could not verify manager access. Please try again.');
    } finally { setLoading(false); }
  }

  async function signInWithProvider(provider: 'google' | 'apple') {
    if (!supabase) {
      setMessage('StudyMate backend is not configured.');
      return;
    }

    setLoading(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin }
      });
      if (error) {
        setMessage(error.message);
        setLoading(false);
      }
    } catch {
      setMessage('Could not start secure sign-in. Please try again.');
      setLoading(false);
    }
  }

  async function updateAssignmentStatus(id: string, status: string) {
    if (!supabase || !isManager) return;
    const { error } = await supabase.from('assignments').update({ status }).eq('id', id);
    if (error) { setWorkspaceError(`Could not update assignment: ${error.message}`); return; }
    setAllAssignments(current => current.map(item => item.id === id ? { ...item, status } : item));
    setAssignments(current => current.map(item => item.id === id ? { ...item, status } : item));
  }

  async function updateCourseAssignmentDueDate(id: string, dateValue: string) {
    if (!supabase || !isManager) return;
    const due_at = dateValue ? new Date(dateValue + 'T23:59:00').toISOString() : null;
    const { error } = await supabase.from('assignments').update({ due_at }).eq('id', id);
    if (error) { setWorkspaceError(`Could not update deadline: ${error.message}`); return; }
    setAssignments(current => current.map(item => item.id === id ? { ...item, due_at } : item));
    setAllAssignments(current => current.map(item => item.id === id ? { ...item, due_at } : item));
  }

  async function saveProfile() {
    if (!supabase || !isManager || !userId) return;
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
    setIsManager(false);
    setPage('Home');
    setSelectedCourseId(null);
  }

  function formatDate(value: string | null) {
    if (!value) return 'No due date';

    return new Date(value).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  // iOS Home Screen web apps display notifications through an active service worker.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.isSecureContext || !('serviceWorker' in navigator)) return;
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Other browsers can still use the Notifications API fallback below.
    });
  }, []);

  // Send one advance notification when an assignment enters the 30-day deadline window.
  useEffect(() => {
    if (!deadlinePushEnabled || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    let cancelled = false;

    const sendUpcomingDeadlineNotifications = async () => {
      let serviceWorkerRegistration: ServiceWorkerRegistration | null = null;
      if ('serviceWorker' in navigator) {
        try {
          serviceWorkerRegistration = await navigator.serviceWorker.ready;
        } catch {
          // Use the standard Notification constructor when service workers are unavailable.
        }
      }
      if (cancelled) return;

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const noticeEnd = new Date(today);
      noticeEnd.setDate(noticeEnd.getDate() + 30);
      const readNotificationHistory = (key: string): string[] => {
        try {
          const value = JSON.parse(window.localStorage.getItem(key) || '[]');
          return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
        } catch {
          return [];
        }
      };
      // Merge the old mismatched key so deadlines already notified are not announced again.
      const notified: string[] = [...new Set([
        ...readNotificationHistory('studymate-15-day-deadline-notifications-v1'),
        ...readNotificationHistory('studymate-30-day-deadline-notifications-v1')
      ])];
      const notifiedSet = new Set(notified);
      const newlyNotified: string[] = [];

      for (const item of visibleAssignments) {
        if (!item.due_at || ['completed', 'submitted'].includes(String(item.status || '').toLowerCase())) continue;
        const due = new Date(item.due_at as string);
        due.setHours(0, 0, 0, 0);
        const key = String(item.id) + ':' + String(item.due_at).slice(0, 10);
        if (!Number.isFinite(due.getTime()) || due < today || due > noticeEnd || notifiedSet.has(key)) continue;

        const daysLeft = Math.ceil((due.getTime() - today.getTime()) / 86400000);
        const title = 'Upcoming StudyMate deadline';
        const options: NotificationOptions = {
          body: (item.title || 'Assessment') + ' is due in ' + daysLeft + ' day(s) · ' + (item.courses?.title || 'Course'),
          tag: 'studymate-deadline-' + key,
          data: { url: '/' }
        };
        try {
          if (serviceWorkerRegistration && typeof serviceWorkerRegistration.showNotification === 'function') {
            await serviceWorkerRegistration.showNotification(title, options);
          } else {
            new Notification(title, options);
          }
          newlyNotified.push(key);
        } catch {
          // Do not mark a notice as sent when the browser failed to display it.
        }
      }

      if (!cancelled && newlyNotified.length) {
        try {
          window.localStorage.setItem('studymate-30-day-deadline-notifications-v1', JSON.stringify([...notified, ...newlyNotified]));
        } catch {
          // The visible notification still appears when storage is unavailable.
        }
      }
    };

    void sendUpcomingDeadlineNotifications();
    return () => { cancelled = true; };
  }, [visibleAssignments, deadlineNotificationPermission, deadlinePushEnabled]);

  useEffect(() => {
    let cancelled = false;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || Notification.permission !== 'granted') return;
    void (async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) return;
        await callStudyMatePushApi('subscribe', {
          deviceId: getStudyMatePushDeviceId(),
          subscription: subscription.toJSON(),
        });
        if (!cancelled) setDeadlinePushEnabled(true);
      } catch {
        if (!cancelled) setDeadlinePushEnabled(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function enableDeadlineNotifications() {
    setDeadlineNotificationMessage('');
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setDeadlineNotificationMessage('This browser does not support web notifications. On iPhone, install StudyMate using Safari Share → Add to Home Screen.');
      return;
    }
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInstalledWebApp = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isIOS && !isInstalledWebApp) {
      setDeadlineNotificationMessage('On iPhone, first tap Safari Share → Add to Home Screen, open StudyMate from its new icon, then enable notifications here.');
      return;
    }

    setDeadlinePushLoading(true);
    try {
      const permission = await Notification.requestPermission();
      setDeadlineNotificationPermission(permission);
      if (permission === 'granted') {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
          throw new Error('This browser supports local alerts but not background Web Push. Keep StudyMate installed and open to receive local reminders.');
        }
        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        const registration = await navigator.serviceWorker.ready;
        const publicKey = await getStudyMateVapidPublicKey();
        const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeStudyMateVapidKey(publicKey) as BufferSource,
        });
        await callStudyMatePushApi('subscribe', {
          deviceId: getStudyMatePushDeviceId(),
          subscription: subscription.toJSON(),
        });
        setDeadlinePushEnabled(true);
        setDeadlineNotificationMessage('');
      } else if (permission === 'denied') {
        setDeadlineNotificationMessage('Notifications are blocked. Open your device or browser Settings → Notifications → StudyMate and allow them, then try again.');
      } else {
        setDeadlineNotificationMessage('No permission was given. Tap Allow and choose Allow in the browser prompt.');
      }
    } catch (error) {
      setDeadlineNotificationMessage(error instanceof Error ? error.message : 'Background notifications could not be enabled. Local reminders while StudyMate is open will still work.');
    } finally {
      setDeadlinePushLoading(false);
    }
  }

  async function disableDeadlineNotifications() {
    setDeadlinePushLoading(true);
    setDeadlineNotificationMessage('');
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await callStudyMatePushApi('unsubscribe', {
          deviceId: getStudyMatePushDeviceId(),
          endpoint: subscription.endpoint,
        });
        await subscription.unsubscribe();
      }
      setDeadlinePushEnabled(false);
      setDeadlineNotificationMessage('');
    } catch (error) {
      setDeadlineNotificationMessage(error instanceof Error ? error.message : 'Background reminders could not be disabled.');
    } finally {
      setDeadlinePushLoading(false);
    }
  }

  const reminderDateKey = new Date().toLocaleDateString();
  const { upcomingReminders, overdueReminders, toSubmitReminders } = useMemo(() => {
    const reminderToday = new Date();
    reminderToday.setHours(0, 0, 0, 0);
    const reminderWindowEnd = new Date(reminderToday);
    reminderWindowEnd.setDate(reminderWindowEnd.getDate() + 30);
    const eligible = visibleAssignments.filter(item =>
      !['completed', 'submitted'].includes(String(item.status || '').toLowerCase())
    );
    const upcoming = eligible.filter(item => {
      if (!item.due_at) return false;
      const due = new Date(item.due_at as string);
      due.setHours(0, 0, 0, 0);
      return Number.isFinite(due.getTime()) && due > reminderToday && due <= reminderWindowEnd;
    }).sort((a, b) => new Date(a.due_at as string).getTime() - new Date(b.due_at as string).getTime());
    const overdue = eligible.filter(item => {
      if (!item.due_at) return false;
      const due = new Date(item.due_at as string);
      due.setHours(0, 0, 0, 0);
      const overdueWindowStart = new Date(reminderToday);
      overdueWindowStart.setDate(overdueWindowStart.getDate() - 10);
      // Keep an assessment overdue from its due date through 10 days after it.
      return Number.isFinite(due.getTime()) && due <= reminderToday && due >= overdueWindowStart;
    }).sort((a, b) => new Date(a.due_at as string).getTime() - new Date(b.due_at as string).getTime());
    const toSubmit = eligible.filter(item => {
      if (!item.due_at) return true;
      const due = new Date(item.due_at as string);
      due.setHours(0, 0, 0, 0);
      const overdueWindowStart = new Date(reminderToday);
      overdueWindowStart.setDate(overdueWindowStart.getDate() - 10);
      // Move an unsubmitted assessment to pending submission only after its 10-day overdue period.
      return Number.isFinite(due.getTime()) && (due > reminderWindowEnd || due < overdueWindowStart);
    }).sort((a, b) => (a.due_at && b.due_at ? new Date(a.due_at).getTime() - new Date(b.due_at).getTime() : a.due_at ? -1 : b.due_at ? 1 : String(a.title).localeCompare(String(b.title))));
    return { upcomingReminders: upcoming, overdueReminders: overdue, toSubmitReminders: toSubmit };
  }, [visibleAssignments, reminderDateKey]);
  const visibleReminders = reminderView === 'upcoming' ? upcomingReminders : reminderView === 'overdue' ? overdueReminders : reminderView === 'to-submit' ? toSubmitReminders : [];

  const pageMotionRef = useRef<HTMLDivElement | null>(null);
  useStaggeredEntrance(pageMotionRef, `${authReady}:${page}:${selectedCourseId ?? ''}`);

  if (!authReady) {
    return (
      <div className="auth-screen">
        <div className="auth-loading">
          <div className="auth-brandmark"><StudyMateAiLogo size="brand" /></div>
          <b>StudyMate AI</b>
          <span>Preparing your learning space…</span>
        </div>
      </div>
    );
  }

  return (
    <div className={dark ? 'app dark' : 'app'} data-theme={dark ? 'dark' : 'light'}>
      <svg className="studymate-glass-defs" aria-hidden="true" focusable="false">
        <defs>
          <filter id="studymate-glass-refraction" x="-8%" y="-8%" width="116%" height="116%">
            <feTurbulence type="fractalNoise" baseFrequency="0.018 0.024" numOctaves="1" seed="7" result="glassNoise" />
            <feDisplacementMap in="SourceGraphic" in2="glassNoise" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {/* DESKTOP SIDEBAR */}
      <aside className="sidebar">

        <div className="brand">
          <div className="brandmark"><StudyMateAiLogo size="brand" /></div>
          <div>
            <b>StudyMate AI</b>
            <small>Your AI learning companion</small>
          </div>
        </div>

        <div className="navlabel">WORKSPACE</div>

        {nav.filter(item => item.name !== 'Settings' || isManager).map(item => (
          <button
            key={item.name}
            className={activeNavPage === item.name ? 'navitem active' : 'navitem'}
            onClick={() => navigate(item.name)}
            aria-current={activeNavPage === item.name ? 'page' : undefined}
          >
            <item.icon size={18} />
            {item.name}
          </button>
        ))}

        <div className="sidebottom">
          <span className="statusdot" />
          {isManager ? 'Manager access active' : 'Shared classroom access'}
          <small>Your personal learning workspace</small>
        </div>

      </aside>

      {/* MAIN */}
      <main className="main">

        <header className="lg-header lg-surface">
          <div className="mobilebrand">
            <StudyMateAiLogo size="brand" /> StudyMate AI
          </div>

          <div className="search">
            <Search size={17} />
            <span>Search courses, notes and materials</span>
          </div>

          <button
            className="iconbtn lg-icon-btn"
            type="button"
            onClick={refreshWorkspace}
            disabled={refreshing}
            aria-label={refreshing ? 'Refreshing workspace' : 'Refresh workspace'}
            title="Refresh, repair assignment records and clean Master Notes"
          >
            <RefreshCw className={refreshing ? 'spin' : ''} />
          </button>

          <div className="preferences-area" ref={preferencesAreaRef}>
            <button
              className="iconbtn lg-icon-btn preferences-trigger"
              type="button"
              onClick={() => { setProfileOpen(false); setPreferencesOpen(open => !open); }}
              aria-label="Open StudyMate preferences"
              aria-haspopup="dialog"
              aria-expanded={preferencesOpen}
              aria-controls="studymate-preferences-menu"
              title="Preferences"
            >
              <Settings size={18} />
            </button>
            {preferencesOpen && (
              <section className="preferences-menu" id="studymate-preferences-menu" role="dialog" aria-label="StudyMate preferences">
                <div className="preferences-menu-heading">
                  <span className="preferences-menu-symbol"><Settings size={17} /></span>
                  <span><strong>Preferences</strong><small>Personalise this StudyMate workspace</small></span>
                </div>

                <div className="preferences-group">
                  <span className="preferences-group-label">Appearance</span>
                  <div className="preferences-theme-options" role="group" aria-label="Appearance">
                    <button type="button" className={!dark ? 'is-selected' : ''} aria-pressed={!dark} onClick={() => setDark(false)}>
                      <Sun size={15} /> Light
                    </button>
                    <button type="button" className={dark ? 'is-selected' : ''} aria-pressed={dark} onClick={() => setDark(true)}>
                      <Moon size={15} /> Dark
                    </button>
                  </div>
                </div>

                <div className="preferences-group">
                  <span className="preferences-group-label">Display</span>
                  <label className="preferences-switch-row">
                    <span><strong>Compact layout</strong><small>Tighter spacing and more content on screen</small></span>
                    <input type="checkbox" checked={interfacePreferences.compactLayout} onChange={event => updateInterfacePreference('compactLayout', event.target.checked)} />
                  </label>
                  <label className="preferences-switch-row">
                    <span><strong>Larger text</strong><small>Increase supporting text for readability</small></span>
                    <input type="checkbox" checked={interfacePreferences.largerText} onChange={event => updateInterfacePreference('largerText', event.target.checked)} />
                  </label>
                </div>

                <div className="preferences-group">
                  <span className="preferences-group-label">Accessibility</span>
                  <label className="preferences-switch-row">
                    <span><strong>Reduce motion</strong><small>Limit decorative movement and transitions</small></span>
                    <input type="checkbox" checked={interfacePreferences.reduceMotion} onChange={event => updateInterfacePreference('reduceMotion', event.target.checked)} />
                  </label>
                  <label className="preferences-switch-row">
                    <span><strong>Reduce transparency</strong><small>Use clearer, more solid surfaces</small></span>
                    <input type="checkbox" checked={interfacePreferences.reduceTransparency} onChange={event => updateInterfacePreference('reduceTransparency', event.target.checked)} />
                  </label>
                </div>

                <button
                  type="button"
                  className="preferences-reset"
                  onClick={() => { setDark(false); setInterfacePreferences({ ...DEFAULT_INTERFACE_PREFERENCES }); }}
                >
                  Restore default preferences
                </button>
                <p className="preferences-footnote">Saved on this device only.</p>
              </section>
            )}
          </div>

          {isManager ? (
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
          ) : (
            <button className="manager-signin-trigger" type="button" onClick={() => { if (session) void signOut(); setEmail(''); setPassword(''); setMessage(''); setManagerSignInOpen(true); }} aria-label="Manager sign in" title="Manager sign in">
              <LogIn size={17} /><span>Manager sign in</span>
            </button>
          )}
        </header>

        <section className="content" key={`${page}-${selectedCourseId ?? ''}`}>
          <motion.div
            ref={pageMotionRef}
            className="page-motion"
            initial={{ opacity: 0, y: 13, scale: 0.994, filter: 'blur(3px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ type: 'spring', stiffness: 310, damping: 31, mass: 0.78 }}
          >
            {refreshMessage && <p className="workspace-refresh-message" role="status">{refreshMessage}</p>}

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
                <section className={`reminders-panel home-deadline-reminders${reminderView ? ' expanded' : ''}`} aria-label="Home page assignment and exam reminders">
                  <div className="reminders-panel-toggle">
                    <span className="reminders-panel-icon"><AlarmClock size={22} /></span>
                    <span className="reminders-panel-heading">
                      <strong>Deadline reminders</strong>
                      <small>Tracks deadlines due within 30 days; overdue items remain visible for 10 days.</small>
                      <div className="reminder-notification-row">
                        <strong>Background notifications</strong>
                        <button
                          type="button"
                          className={'reminder-notification-toggle' + (deadlinePushEnabled ? ' is-on' : '')}
                          onClick={() => deadlinePushEnabled ? void disableDeadlineNotifications() : void enableDeadlineNotifications()}
                          disabled={deadlinePushLoading}
                          aria-pressed={deadlinePushEnabled}
                          aria-busy={deadlinePushLoading}
                          aria-label={'Background notifications ' + (deadlinePushEnabled ? 'On' : 'Off') + (deadlinePushLoading ? ', updating' : '')}
                          title="Turn background deadline notifications on or off"
                        >
                          <span>{deadlinePushLoading ? '…' : deadlinePushEnabled ? 'On' : 'Off'}</span>
                          <span className="reminder-notification-switch" aria-hidden="true"><i /></span>
                        </button>
                      </div>
                      {deadlineNotificationMessage && <small className="reminder-notification-message" role="alert">{deadlineNotificationMessage}</small>}
                    </span>
                  </div>
                  {workspaceLoading && <p className="reminders-status" role="status">Checking your saved deadlines…</p>}
                  {workspaceError && <p className="reminders-status reminders-status-error" role="status">Reminders could not load: {workspaceError}</p>}
                  <div className="reminders-category-actions">
                    <button type="button" className={`reminders-category-button${reminderView === 'upcoming' ? ' active' : ''}`} aria-expanded={reminderView === 'upcoming'} onClick={() => setReminderView(current => current === 'upcoming' ? null : 'upcoming')}>
                      <span>Upcoming</span><b>{upcomingReminders.length}</b>
                    </button>
                    <button type="button" className={`reminders-category-button overdue${reminderView === 'overdue' ? ' active' : ''}`} aria-expanded={reminderView === 'overdue'} onClick={() => setReminderView(current => current === 'overdue' ? null : 'overdue')}>
                      <span>Overdue</span><b>{overdueReminders.length}</b>
                    </button>
                    <button type="button" className={`reminders-category-button${reminderView === 'to-submit' ? ' active' : ''}`} aria-expanded={reminderView === 'to-submit'} onClick={() => setReminderView(current => current === 'to-submit' ? null : 'to-submit')}>
                      <span>Submission status to verify</span><b>{toSubmitReminders.length}</b>
                    </button>
                  </div>
                  {reminderView && (
                    <div className="reminders-detail-list" aria-live="polite">
                      <div className="reminders-detail-heading">{reminderView === 'upcoming' ? 'Due within the next 30 days' : reminderView === 'overdue' ? 'Due today or within 10 days after the deadline' : 'Submission status to verify · due later, no date set or overdue for more than 10 days'}</div>
                      {visibleReminders.length === 0 ? (
                        <p className="reminders-empty">{reminderView === 'upcoming' ? 'No assessments are due within the next 30 days.' : reminderView === 'overdue' ? 'No assessments are due today or within the 10-day overdue period.' : 'There are no assessments requiring submission-status verification.'}</p>
                      ) : visibleReminders.map(item => (
                        <div className="reminder-detail-item" key={item.id}>
                          <span className={`reminder-detail-dot${reminderView === 'overdue' ? ' overdue' : ''}`} />
                          <div className="reminder-detail-copy">
                            <strong>{item.title}</strong>
                            <small>{item.courses?.title || 'Course'} · {detectAssignmentKind(item.title || '', item.description || '')}</small>
                          </div>
                          <span className="reminder-detail-date">{formatDate(item.due_at)}</span>
                          {reminderView === 'to-submit' && <small className="reminder-submission-prompt">Please verify whether this assessment has already been submitted.</small>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <div className="gridcards home-actions-stack">

                  <article className="tile glass-hover home-action-card lg-pressable" role="button" tabIndex={0} aria-label="Open My Courses" onClick={() => navigate('My Courses')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('My Courses'); } }}>
                    <div className="tileicon"><GraduationCap /></div>
                    <span className="home-card-kicker">YOUR LEARNING</span>
                    <h3>My Courses</h3>
                    <p>All your subjects, course materials and learning spaces in one place.</p>
                    <span className="card-action-label">Explore courses <BookOpen size={14} aria-hidden="true" /></span>
                  </article>

                  <article className="tile glass-hover home-action-card lg-pressable" role="button" tabIndex={0} aria-label="Open Assignments" onClick={() => navigate('Assignments')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('Assignments'); } }}>
                    <div className="tileicon"><CalendarDays /></div>
                    <span className="home-card-kicker">STAY ON TRACK</span>
                    <h3>Assignments</h3>
                    <p>Check coursework, presentations, reports and upcoming deadlines.</p>
                    <span className="card-action-label">View deadlines <CalendarDays size={14} aria-hidden="true" /></span>
                  </article>

                  <article className="tile glass-hover home-action-card lg-pressable" role="button" tabIndex={0} aria-label="Open Master Notes courses" onClick={() => navigate('My Courses')} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('My Courses'); } }}>
                    <div className="tileicon"><NotebookPen /></div>
                    <span className="home-card-kicker">YOUR KNOWLEDGE HUB</span>
                    <h3>Master Notes</h3>
                    <p>Open a course to read its organised chapters and key ideas.</p>
                    <span className="card-action-label">Browse notes <NotebookPen size={14} aria-hidden="true" /></span>
                  </article>


                </div>


                <section className="assignment-help-hub" aria-labelledby="assignment-help-title">
                  <div className="assignment-help-heading">
                    <div>
                      <span className="home-card-kicker">PERSONALISED ACADEMIC SUPPORT</span>
                      <h2 id="assignment-help-title">Assignment Help Centre</h2>
                      <p>Plan, understand and complete your coursework with guidance tailored to your selected courses.</p>
                    </div>
                    <span className="assignment-help-heading-icon"><Sparkles size={21} /></span>
                  </div>
                  <label className="assignment-help-course-label" htmlFor="assignment-help-course">Choose a course</label>
                  <select id="assignment-help-course" className="assignment-help-course-select" value={assignmentHelpCourse?.id || ''} onChange={event => setAssignmentHelpCourseId(event.target.value)}>
                    {visibleCourses.map(course => <option key={course.id} value={course.id}>{course.title} · {course.course_code || 'Course'}</option>)}
                  </select>
                  <div className="assignment-help-tools">
                    {[
                      { icon: FileText, title: 'Understand the brief', prompt: 'Help me understand my assignment brief. Break down the task, requirements, deliverables and marking criteria. Ask me to share the brief if it is not available.' },
                      { icon: NotebookPen, title: 'Plan my assignment', prompt: 'Help me create a clear assignment plan with sections, key points, research tasks and a realistic writing schedule. Do not invent assignment requirements.' },
                      { icon: Search, title: 'Research & sources', prompt: 'Help me identify suitable academic research topics, search terms and credible sources for my assignment. Explain how to evaluate sources and avoid fabricated references.' },
                      { icon: BookOpen, title: 'Writing & structure', prompt: 'Guide me through academic writing, paragraph structure, critical analysis and a clear introduction and conclusion. Keep the work original and explain improvements.' },
                      { icon: GraduationCap, title: 'Referencing & citations', prompt: 'Help me apply APA 7 referencing and in-text citations. Check the details I provide and never invent publication details or references.' },
                      { icon: Sparkles, title: 'Presentation support', prompt: 'Help me turn my assignment topic into a clear presentation outline with slide-by-slide content and speaker notes.' }
                    ].map(tool => <button type="button" className="assignment-help-tool" key={tool.title} onClick={() => { if (!assignmentHelpCourse) return; setStudyRoomCourseId(assignmentHelpCourse.id); setAiChatContextCourseId(assignmentHelpCourse.id); setAiChatStudyContext(null); setAiChatInput(tool.prompt); setAiChatError(''); setAiChatBubbleOpen(true); }}>
                      <span className="assignment-help-tool-icon"><tool.icon size={18} /></span>
                      <span><strong>{tool.title}</strong><small>Get step-by-step AI guidance</small></span>
                      <ChevronRight size={16} />
                    </button>)}
                  </div>
                  <div className="assignment-help-current">
                    <div className="assignment-help-current-heading">
                      <div><strong>Coursework to work on</strong><small>{assignmentHelpCourse?.title || 'Choose a course above'}</small></div>
                      <button type="button" onClick={() => navigate('Assignments')}>All assignments <ChevronRight size={14} /></button>
                    </div>
                    {!assignmentHelpCourse ? <p className="assignment-help-empty">Select your courses to see relevant assignment support.</p> : assignmentHelpItems.length === 0 ? <p className="assignment-help-empty">No assignments are currently listed for this course. You can still ask AI for help planning your coursework.</p> : assignmentHelpItems.map(item => <button type="button" className="assignment-help-item" key={item.id} onClick={() => { setSelectedAssignmentId(item.id); navigate('Assignments'); }}>
                      <span className="assignment-help-item-copy"><strong>{item.title}</strong><small>{detectAssignmentKind(item.title || '', item.description || '')} · Due {formatDate(item.due_at)}</small></span>
                      <span className="assignment-help-item-status">{assignmentDeadlineState(item.due_at, item.status)}</span>
                    </button>)}
                  </div>
                  <div className="assignment-help-ai">
                    <div><Sparkles size={18} /><span><strong>StudyMate AI assignment coach</strong><small>Get help understanding tasks, planning, drafting, research and checking your work.</small></span></div>
                    <button type="button" onClick={() => { if (!assignmentHelpCourse) return; setStudyRoomCourseId(assignmentHelpCourse.id); setAiChatContextCourseId(assignmentHelpCourse.id); setAiChatStudyContext(null); setAiChatInput('Act as my assignment coach for ' + assignmentHelpCourse.title + ' (' + (assignmentHelpCourse.course_code || 'course') + '). Help me work through my assignment step by step. First ask me to share the assignment brief and marking rubric, then help me plan the work, research credible sources, structure my response and check APA 7 referencing. Do not invent requirements or references, and help me learn rather than writing deceptive work.'); setAiChatError(''); setAiChatBubbleOpen(true); }}>Ask AI for assignment help <Send size={15} /></button>
                  </div>
                </section>
              </>
            )}

            {/* MY COURSES */}
            {page === 'My Courses' && (
              <>
                <div className="sectionhead">
                  <div>
                    <h2>Your selected courses</h2>
                    <p>Choose a course to open its workspace. Your choices are saved in this browser.</p>
                    <button type="button" className="secondary-button" onClick={() => { setCourseSelectionDraft(selectedCourseIds); setCourseSelectionMessage(''); setCourseSelectionOpen(true); }}>Change my courses</button>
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
                      Add your courses manually in the Lecture Library to get started.
                    </p>
                    <small className="muted">
                      No sample or invented courses are being displayed.
                    </small>
                  </div>
                )}

                <div className="gridcards course-picker-stack">
                  {visibleCourses.map(course => (
                    <article className="tile glass-hover course-picker-card lg-pressable" key={course.id} role="button" tabIndex={0} aria-label={`Open ${course.title} workspace`} onClick={() => openCourse(course)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openCourse(course); } }}>
                      <div className="tileicon"><BookOpen /></div>
                      <h3>{course.title}</h3>
                      <p>
                        {course.course_code || 'Course'}
                        {course.description
                          ? ` · ${course.description}`
                          : ''}
                      </p>
                      <small className="muted">Tap anywhere to open your course workspace</small>
                      <span className="card-action-label">Open workspace <BookOpen size={14} aria-hidden="true" /></span>
                    </article>
                  ))}
                </div>
              </>
            )}

            {/* COURSE WORKSPACE */}
            {page === 'Course Workspace' && selectedCourse && createPortal(
              <div className="course-workspace-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeCourseWorkspace(); }}>
                <section ref={courseWorkspaceRef} className="course-workspace-window" role="dialog" aria-modal="true" aria-labelledby="course-workspace-title">
                  <header className="course-workspace-window-header">
                    <div className="course-workspace-window-heading">
                      <span className="assignment-modal-eyebrow">Course workspace</span>
                      <h2 id="course-workspace-title">{selectedCourse.title}</h2>
                      <p>{selectedCourse.course_code || 'Your course'}</p>
                    </div>
                    <button ref={courseWorkspaceCloseRef} type="button" className="assignment-modal-close" onClick={closeCourseWorkspace} aria-label="Close course workspace">×</button>
                  </header>
                  <div className="course-workspace-window-content">
                    <>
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
                    <small>{sectionLoading ? 'Loading notes…' : Array.isArray(masterNotes?.body?.sections) && masterNotes.body.sections.length > 0 ? `${masterNotes.body.sections.length} learning chapters ready` : 'No lecturer notes uploaded yet'}</small>
                  </button>

                  <button onClick={() => {
                    setStudyRoomCourseId(selectedCourse.id);
                    navigate('Study Room');
                  }}>
                    <Sparkles />
                    Revision &amp; Quiz
                    <small>Flashcards, practice quizzes and exam revision</small>
                  </button>
                </div>

                <div className="sectionhead">
                  <div>
                    <h2>
                      {courseSection === 'overview'
                        ? 'Choose a section'
                        : courseSection === 'assignments'
                        ? 'Course assignments'
                        : courseSection === 'tutorials'
                        ? 'Course tutorials'
                        : 'Master Notes'}
                    </h2>
                    <p>
                      Open the course area you need.
                    </p>
                  </div>
                </div>

                {sectionLoading && (
                  <div className="notice">
                    <RefreshCw size={18} /> Loading course content...
                  </div>
                )}

                {!sectionLoading && courseSection === 'assignments' && (
                  <div className="assignment-category-list">
                    {assignments.length === 0 && (
                      <div className="authcard">
                        <h3>No assessments yet</h3>
                        <p>Upload a brief, report, presentation or exam document. StudyMate will identify the course and organise each component.</p>
                      </div>
                    )}
                    {assignmentCategoryGroups.map(group => {
                      const groupItems = sortAssignmentsByDeadline(assignments.filter(item =>
                        detectAssignmentKind(item.title, item.description) === group.kind
                      ));
                      if (!groupItems.length) return null;
                      return (
                        <section className="assignment-category-group" key={group.kind}>
                          <h3 className="assignment-category-heading">{group.label} <span>{groupItems.length}</span></h3>
                          <div className="gridcards">
                            {groupItems.map(item => (
                              <button type="button" className="tile glass-hover course-assignment-card" key={item.id} onClick={() => setSelectedAssignmentId(item.id)} aria-haspopup="dialog">
                                <span className="course-assignment-card-heading"><h3>{item.title}</h3><FileText size={16} aria-hidden="true" /></span>
                                <p>{item.description || 'Open to view assessment details.'}</p>
                                <small className="muted"><Clock size={13} /> Due: {formatDate(item.due_at)}</small>
                                <span className="pill">{item.status || 'Not started'}</span>
                              </button>
                            ))}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                )}

                {!sectionLoading && courseSection === 'tutorials' && (
                  <div className="gridcards">
                    {tutorials.length === 0 && (
                      <div className="authcard">
                        <h3>No learning materials yet</h3>
                        <p>Upload your lecture notes and study materials in the Lecture Library.</p>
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
                  masterNotesMinimized ? (
                    <button type="button" className="master-notes-restore" onClick={() => setMasterNotesMinimized(false)}><NotebookPen size={18} /> Continue Master Notes <span>{selectedCourse?.course_code || selectedCourse?.title}</span></button>
                  ) : createPortal(<div className={`master-notes-view master-notes-window${masterNotesExpanded ? ' is-expanded' : ''}`}>
                    <div className="master-notes-window-toolbar">
                      <div className="master-notes-toolbar-brand">
                        <strong>Master Notes</strong>
                        <small>{selectedCourse?.course_code || selectedCourse?.title || 'Course study document'}</small>
                      </div>
                      <div className="master-notes-window-controls" aria-label="Master Notes window controls">
                        <button type="button" onClick={() => setMasterNotesMinimized(true)} aria-label="Minimize Master Notes" title="Minimize"><Minus size={16} /></button>
                        <button type="button" onClick={() => setMasterNotesExpanded(value => !value)} aria-label={masterNotesExpanded ? 'Exit full screen' : 'Full screen'} aria-pressed={masterNotesExpanded} title={masterNotesExpanded ? 'Exit full screen' : 'Full screen'}>{masterNotesExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
                        <button type="button" onClick={() => { setMasterNotesMinimized(false); setCourseSection('overview'); }} aria-label="Close Master Notes" title="Close"><X size={16} /></button>
                      </div>
                    </div>
                    <div className="master-notes-reader-header">
                      <div className="master-notes-reader-topline">
                        <button type="button" className="master-notes-reader-back" onClick={() => setCourseSection('overview')} aria-label="Back to course sections"><ChevronLeft size={15} /> Sections</button>
                        <span className="assignment-modal-eyebrow">COURSE COMPANION</span>
                      </div>
                      <div className="master-notes-reader-actions">
                        {masterNotes && (
                          <button
                            type="button"
                            className="pill master-notes-revision-pill"
                            aria-expanded={masterNotesRevisionInfoOpen}
                            aria-controls="master-notes-revision-info"
                            onClick={() => setMasterNotesRevisionInfoOpen(open => !open)}
                            title="View the current saved revision"
                          >
                            Revision {masterNotes.revision || 1} <ChevronRight size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="master-notes-ai-action pdf-action"
                          onClick={() => void downloadMasterNotesPdf()}
                          disabled={!masterNotes?.body?.sections?.length || masterNotesPdfStatus === 'loading' || masterNotesPdfStatus === 'idle'}
                          aria-busy={masterNotesPdfStatus === 'loading'}
                          title="Prepare and save all Master Notes chapters as a PDF"
                        >
                          {masterNotesPdfStatus === 'loading' ? <RefreshCw size={15} className="spin" /> : <Download size={15} />}
                          {masterNotesPdfStatus === 'loading' ? 'Preparing PDF…' : masterNotesPdfStatus === 'error' ? 'Retry PDF' : 'Download PDF'}
                        </button>
                        <button type="button" className="master-notes-ai-action primary" onClick={() => askAiAboutMasterNotes()} title="Open StudyMate AI with this course's Master Notes context">
                          <MessageCircle size={15} /> Study with AI
                        </button>
                      </div>
                      {masterNotesRevisionInfoOpen && masterNotes && (
                        <div className="master-notes-revision-panel" id="master-notes-revision-info" role="region" aria-label="Master Notes revision details">
                          <div>
                            <span className="master-notes-revision-label">CURRENT SAVED VERSION</span>
                            <strong>Revision {masterNotes.revision || 1}</strong>
                            <small>{masterNotes.updated_at ? 'Last saved ' + new Date(masterNotes.updated_at).toLocaleString() : 'Saved version number for this course'}</small>
                          </div>
                          <p>This counter identifies the latest saved Master Notes. Older revision snapshots are not stored here.</p>
                          <button type="button" onClick={() => { setMasterNotesRevisionInfoOpen(false); void refreshMasterNotesRevision(); }} disabled={masterNotesRevisionRefreshing}>
                            <RefreshCw size={13} className={masterNotesRevisionRefreshing ? 'spin' : ''} /> {masterNotesRevisionRefreshing ? 'Refreshing…' : 'Refresh saved notes'}
                          </button>
                          <button type="button" className="master-notes-revision-close" onClick={() => setMasterNotesRevisionInfoOpen(false)} aria-label="Close revision details"><X size={14} /></button>
                        </div>
                      )}
                      {masterNotesActionMessage && <p className="master-notes-action-status" role="status">{masterNotesActionMessage}</p>}
                    </div>
                    {Array.isArray(masterNotes?.body?.sections) && masterNotes.body.sections.length > 0 ? (
                      <article className="master-notes-document">
                        <header className="master-notes-cover">
                          <span className="master-notes-cover-kicker">STUDYMATE AI · COURSE COMPANION</span>
                          <h1>{selectedCourse?.title || masterNotes?.title || 'Master Notes'}</h1>
                          <p>{selectedCourse?.course_code || 'Consolidated learning document'}</p>
                          <div className="master-notes-cover-meta"><span>{masterNotes.body.sections.length} learning chapters</span><span>{masterNotes.body.sections.reduce((total: number, section: GeneratedNoteSection) => total + (section.keyPoints?.length || 0), 0)} key ideas</span></div>
                        </header>
                        <section className="master-notes-contents">
                          <div className="master-notes-contents-heading"><div><h3>Contents & quick find</h3><p>Search topics, concepts or lecturer source titles, then jump straight to that part.</p></div><span>{masterNotes.body.sections.length} chapters</span></div>
                          <label className="master-notes-search">
                            <Search size={17} aria-hidden="true" />
                            <input type="search" value={masterNotesSearch} onChange={event => setMasterNotesSearch(event.target.value)} placeholder="Find a topic, keyword or concept…" aria-label="Search Master Notes" />
                            {masterNotesSearch && <button type="button" onClick={() => setMasterNotesSearch('')} aria-label="Clear Master Notes search">Clear</button>}
                          </label>
                          <ol>
                            {masterNotes.body.sections.map((section: GeneratedNoteSection, index: number) => ({section,index})).filter(({section}: any) => !masterNotesSearch.trim() || [section.title,section.sourceTitle,section.weekLabel,section.summary,section.content,...(section.keyPoints || []),...(section.glossary || []).flatMap((item:any) => [item.term,item.definition])].join(' ').toLowerCase().includes(deferredMasterNotesSearch.trim().toLowerCase())).map(({section,index}: any) => (
                              <li key={section.sourceMaterialId || index}><a href={`#master-note-chapter-${index}`} onClick={event => { event.preventDefault(); const target = document.getElementById(`master-note-chapter-${index}`); target?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{section.title || section.sourceTitle}</a><span>{section.weekLabel || section.materialType}</span></li>
                            ))}
                          </ol>
                          {masterNotesSearch.trim() && <p className="master-notes-search-hint">Showing matching chapter links. Clear the search to restore the full contents.</p>}
                          <p className="master-notes-editorial-note">These chapters are compiled from your uploaded lecture notes and presentations. Coursework briefs, assignments and exam papers are kept separate.</p>
                        </section>
                        {masterNotes.body.sections.map((section: GeneratedNoteSection, index: number) => (
                          <section className="master-notes-chapter" id={`master-note-chapter-${index}`} key={section.sourceMaterialId || index}>
                            <div className="master-notes-chapter-heading">
                              <div>
                                <div className="master-notes-chapter-number">CHAPTER {String(index + 1).padStart(2, '0')}</div>
                                <h2>{cleanMasterNoteText(section.title || section.sourceTitle)}</h2>
                              </div>
                              <button type="button" className="master-notes-chapter-ai" onClick={() => askAiAboutMasterNotes(section.title || section.sourceTitle)} title="Ask StudyMate AI about this chapter">
                                <MessageCircle size={14} /> Ask AI
                              </button>
                            </div>
                            <p className="master-notes-source-line">Based on {section.sourceTitle}{section.weekLabel ? ' · ' + section.weekLabel : ''}</p>
                            <div className="master-notes-chapter-body">
                              {Array.isArray(section.topicBlocks) && section.topicBlocks.length > 0 ? (
                                <div className="master-notes-topic-blocks">
                                  <h3>Lecturer content</h3>
                                  {section.topicBlocks.map((topic: StudyTopicBlock, topicIndex: number) => (
                                    <section className="master-notes-topic" key={topicIndex}>
                                      <h4>{cleanMasterNoteText(topic.title)}</h4>
                                      {topic.paragraphs.map((paragraph: string, paragraphIndex: number) => <p key={paragraphIndex}>{cleanMasterNoteText(paragraph)}</p>)}
                                    </section>
                                  ))}
                                </div>
                              ) : section.content ? (
                                <div className="master-notes-topic-blocks">
                                  <h3>Lecturer content</h3>
                                  {section.content.split(/\n{2,}/).map((paragraph: string, paragraphIndex: number) => paragraph.trim() ? <p key={paragraphIndex}>{cleanMasterNoteText(paragraph.trim())}</p> : null)}
                                </div>
                              ) : null}
                              {section.content && (
                                <details className="master-notes-original-source">
                                  <summary>View original extracted source text</summary>
                                  {section.content.split(/\n{2,}/).map((paragraph: string, paragraphIndex: number) => paragraph.trim() ? <p key={paragraphIndex}>{paragraph.trim()}</p> : null)}
                                </details>
                              )}
                              {section.keyPoints?.length > 0 && (
                                <div className="master-notes-key-ideas">
                                  <h3>Key ideas from this material</h3>
                                  <ol>{section.keyPoints.map((point: string, pointIndex: number) => <li key={pointIndex}>{point}</li>)}</ol>
                                </div>
                              )}
                              {section.glossary?.length > 0 && (
                                <div className="master-notes-glossary">
                                  <h3>Terms and definitions</h3>
                                  <dl>{section.glossary.map((item: {term:string;definition:string}, termIndex: number) => <div key={termIndex}><dt>{cleanMasterNoteText(item.term)}</dt><dd>{cleanMasterNoteText(item.definition)}</dd></div>)}</dl>
                                </div>
                              )}
                            </div>
                          </section>
                        ))}
                        <footer className="master-notes-document-footer">End of course study document · Prepared from uploaded learning materials. Check original lecturer sources for complete detail.</footer>
                      </article>
                    ) : (
                      <div className="authcard glass-hover"><div className="authicon"><NotebookPen /></div><h2>Your Master Notes will appear here</h2><p>No lecturer notes or presentation slides have been saved for this course yet. Upload learning materials in Lecture Library and StudyMate will organise them into chapters, key ideas and terminology. Assignment briefs, coursework and exam papers are kept separate.</p></div>
                    )}
                  </div>, document.body)
                )}

                {courseSection !== 'overview' && (
                  <button
                    className="secondary"
                    onClick={() => setCourseSection('overview')}
                  >
                    <ChevronLeft size={17} /> All course sections
                  </button>
                )}
                  </>
                  </div>
                </section>
              </div>,
              document.body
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
                  <div><h2>Your assignments</h2><p>Choose a course first, then browse its assignments.</p></div>
                  <span className="pill">{visibleAssignments.length} total</span>
                </div>
                <section className="assignment-course-picker" aria-label="Choose a course">
                  <div className="assignment-picker-heading"><h3>Choose a course</h3><span>{courses.length} courses</span></div>
                  <div className="assignment-course-options">
                    <button type="button" className={assignmentCourseFilter === '' ? 'assignment-course-option active' : 'assignment-course-option'} onClick={() => setAssignmentCourseFilter('')}>
                      <span className="assignment-course-option-icon"><GraduationCap size={18} /></span>
                      <span><strong>All courses</strong><small>Show every assignment</small></span>
                    </button>
                    {courses.map(course => (
                      <button type="button" key={course.id} className={assignmentCourseFilter === course.id ? 'assignment-course-option active' : 'assignment-course-option'} onClick={() => setAssignmentCourseFilter(course.id)}>
                        <span className="assignment-course-option-icon"><BookOpen size={18} /></span>
                        <span><strong>{course.title}</strong><small>{course.course_code || 'Course workspace'}</small></span>
                      </button>
                    ))}
                  </div>
                </section>
                {workspaceLoading && <div className="notice"><RefreshCw size={17} /> Loading assignments…</div>}
                {workspaceError && <div className="notice">{workspaceError}</div>}
                {!workspaceLoading && !workspaceError && visibleAssignments.filter(item => !assignmentCourseFilter || item.course_id === assignmentCourseFilter).length === 0 && (
                  <div className="authcard glass-hover"><div className="authicon"><CalendarDays /></div><h2>{assignmentCourseFilter ? 'No assignments for this course yet' : 'No assignments yet'}</h2><p>Choose another course or upload an assignment brief to organise your deadlines and progress here.</p></div>
                )}
                {!workspaceLoading && visibleAssignments.length > 0 && (
                  <div className="assignment-summary-row">
                    <span><b>{visibleAssignments.filter(item => (!assignmentCourseFilter || item.course_id === assignmentCourseFilter) && (assignmentDeadlineState(item.due_at, item.status) === 'Upcoming' || assignmentDeadlineState(item.due_at, item.status) === 'Due today')).length}</b> upcoming</span>
                    <span><b>{allAssignments.filter(item => (!assignmentCourseFilter || item.course_id === assignmentCourseFilter) && assignmentDeadlineState(item.due_at, item.status) === 'Overdue').length}</b> overdue</span>
                    <span><b>{allAssignments.filter(item => (!assignmentCourseFilter || item.course_id === assignmentCourseFilter) && ['submitted', 'completed'].includes(String(item.status || '').toLowerCase())).length}</b> submitted</span>
                  </div>
                )}
                <div className="assignment-category-list assignment-grid">
                  {assignmentCategoryGroups.map(group => {
                    const groupItems = sortAssignmentsByDeadline(visibleAssignments.filter(item =>
                      (!assignmentCourseFilter || item.course_id === assignmentCourseFilter) && detectAssignmentKind(item.title, item.description) === group.kind
                    ));
                    if (!groupItems.length) return null;
                    return (
                      <section className="assignment-category-group" key={group.kind}>
                        <h3 className="assignment-category-heading">{group.label} <span>{groupItems.length}</span></h3>
                        <div className="gridcards">
                          {groupItems.map(item => {
                            const kind = detectAssignmentKind(item.title, item.description);
                            const deadlineState = assignmentDeadlineState(item.due_at, item.status);
                            return (
                              <article className="tile glass-hover assignment-card" key={item.id}>
                                <button type="button" className="assignment-card-toggle" aria-haspopup="dialog" onClick={() => setSelectedAssignmentId(item.id)}>
                                  <span className="tileicon"><CalendarDays /></span>
                                  <span className="assignment-card-main">
                                    <strong>{item.title}</strong>
                                    <small>{item.courses?.title || 'Course'} · {kind}</small>
                                    <span className={`assignment-deadline-state state-${deadlineState.toLowerCase().replace(/\s+/g, '-')}`}>{deadlineState} · {formatDate(item.due_at)}</span>
                                  </span>
                                  <span className="assignment-expand-icon" aria-hidden="true"><FileText size={15} /></span>
                                </button>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>

              </>
            )}

            {page === 'Lecture Library' && (
              <>
                <div className="sectionhead">
                  <div><h2>Your lecture library</h2><p>Upload and organise your study materials by course.</p></div>
                  <span className="pill">{libraryMaterials.length} materials</span>
                </div>
{isManager && (
                  <>
                <section className="library-upload-panel">
                  <div className="library-panel-heading">
                    <div className="library-panel-icon"><UploadCloud size={21} /></div>
                    <div><h3>Upload inbox</h3><p>Add PDF, DOCX, PPTX or TXT files · 25 MB each. StudyMate will identify the course and sort each file into its document folder.</p></div>
                  </div>
                  {courses.length === 0 && !coursesLoading ? (
                    <div className="library-empty-course">
                      <p>Create a course first, then add its lecture files and resources.</p>
                      <button type="button" className="primary-button" onClick={() => setShowCreateCourse(true)}><FolderPlus size={16} /> Create your first course</button>
                    </div>
                  ) : (
                    <form className="library-upload-form" onSubmit={uploadLibraryFile}>
                      <label>Course (optional fallback)
                        <select className="settings-input" value={uploadCourseId} onChange={event => setUploadCourseId(event.target.value)}>
                          <option value="">Detect automatically</option>
                          {courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
                        </select>
                      </label>
                      <p className="muted">StudyMate first checks the document name and contents to identify the correct course, document type, week/topic and any clearly stated assignment deadline. Choose a course only if automatic matching cannot identify it.</p>
                      <div className="library-picker-actions">
                        <label className="library-file-picker">Choose documents
                          <input ref={uploadFileInputRef} type="file" accept=".pdf,.docx,.pptx,.txt,.csv,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" multiple onChange={event => {
                            const picked = Array.from(event.target.files || []);
                            if (userId) picked.forEach(file => { void saveUploadForRecovery(userId, file).catch(() => setUploadMessage('This browser could not save a recovery copy. Keep this page open until the upload finishes.')); });
                            setSelectedFiles(current => {
                              const combined = [...current];
                              for (const file of picked) {
                                const exists = combined.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified);
                                if (!exists) combined.push(file);
                              }
                              return combined;
                            });
                            if (picked.length) setUploadMessage(`${picked.length} document${picked.length === 1 ? '' : 's'} added. You can add more before uploading.`);
                            event.target.value = '';
                          }} />
                        </label>
                        <label className="library-file-picker library-folder-picker">Choose a folder
                          <input type="file" multiple accept=".pdf,.docx,.pptx,.txt,.csv,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" ref={node => {
                            if (node) {
                              node.setAttribute('webkitdirectory', '');
                              node.setAttribute('directory', '');
                            }
                          }} onChange={event => {
                            const picked = Array.from(event.target.files || []);
                            const supported = picked.filter(file => /\.(pdf|docx|pptx|txt)$/i.test(file.name));
                            if (userId) supported.forEach(file => { void saveUploadForRecovery(userId, file).catch(() => setUploadMessage('This browser could not save a recovery copy. Keep this page open until the upload finishes.')); });
                            setSelectedFiles(current => {
                              const combined = [...current];
                              for (const file of supported) {
                                const exists = combined.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified);
                                if (!exists) combined.push(file);
                              }
                              return combined;
                            });
                            setUploadMessage(supported.length
                              ? `${supported.length} supported document${supported.length === 1 ? '' : 's'} added from the selected folder.`
                              : 'No supported PDF, DOCX, PPTX or TXT files were found in that folder.');
                            event.target.value = '';
                          }} />
                        </label>
                      </div>
                      <p className="muted">StudyMate packs each batch into a ZIP archive and keeps each original file intact for later opening. PDF, Word and PowerPoint files are read for Master Notes. On iPhone, try Choose a folder to add the documents together. If folder selection is unavailable in Safari, use Choose documents; each selection is added to the same upload queue.</p>
                      {selectedFiles.length > 0 && (
                        <div className="library-selected-files">
                          <p className="library-selected-file"><FileText size={15} /> {selectedFiles.length} document{selectedFiles.length === 1 ? '' : 's'} queued to be packed into compressed archive batch{selectedFiles.length === 1 ? '' : 'es'}</p>
                          <ul>{selectedFiles.map((file, index) => <li key={file.name + file.size + file.lastModified}>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB <button type="button" className="secondary-button" disabled={uploadingFile} onClick={() => {
                            const file = selectedFiles[index];
                            setSelectedFiles(current => current.filter((_, itemIndex) => itemIndex !== index));
                            if (userId && file) void removeUploadFromRecovery(userId, file).catch(() => undefined);
                          }}>Remove</button></li>)}</ul>
                        </div>
                      )}
                      <button type="submit" className="primary-button" disabled={uploadingFile || selectedFiles.length === 0}>
                        {uploadingFile ? <><RefreshCw size={16} className="spin" /> Processing documents…</> : <><UploadCloud size={16} /> Upload to library</>}
                      </button>
                    </form>
                  )}
                  {processingStep && <p className="library-feedback"><RefreshCw size={15} className="spin" /> {processingStep}</p>}{uploadMessage && <p className="library-feedback" role={uploadMessage.toLowerCase().includes('already uploaded') ? 'alert' : 'status'}>{uploadMessage}</p>}
                </section>
                <section className="library-course-tools">
                  <div><h3>Your courses</h3><p>Create and manage your own courses.</p></div>
                  <button type="button" className="secondary-button" onClick={() => setShowCreateCourse(value => !value)}><FolderPlus size={16} /> Add course</button>
                </section>
                {showCreateCourse && (
                  <form className="library-create-course" onSubmit={createManualCourse}>
                    <label>Course name<input className="settings-input" value={newCourseTitle} onChange={event => setNewCourseTitle(event.target.value)} placeholder="e.g. Human Resource Development" required maxLength={120} /></label>
                    <label>Course code (optional)<input className="settings-input" value={newCourseCode} onChange={event => setNewCourseCode(event.target.value)} placeholder="e.g. HRM101" maxLength={40} /></label>
                    <button type="submit" className="primary-button" disabled={creatingCourse || !newCourseTitle.trim()}>{creatingCourse ? 'Creating…' : 'Create course'}</button>
                  </form>
                )}

                  </>
                )}
                <div className="library-search-row">
                  <label className="library-search"><Search size={17} /><input value={librarySearch} onChange={event => setLibrarySearch(event.target.value)} placeholder="Search your documents…" /></label>
                  <span className="muted">{libraryMaterials.length} saved</span>
                </div>
                {workspaceLoading && <div className="notice"><RefreshCw size={17} /> Loading lecture materials…</div>}
                {workspaceError && <div className="notice">{workspaceError}</div>}
                {!workspaceLoading && !workspaceError && libraryMaterials.length === 0 && (
                  <div className="authcard glass-hover"><div className="authicon"><Library /></div><h2>Your library is ready</h2><p>Upload your first lecture document to start building your personal study library.</p></div>
                )}
                <div className="library-folder-tabs" aria-label="Document folders">
                  <button type="button" className={libraryFolderFilter === 'all' ? 'active' : ''} onClick={() => setLibraryFolderFilter('all')}>All documents ({libraryMaterials.length})</button>
                  <button type="button" className={libraryFolderFilter === 'notes' ? 'active' : ''} onClick={() => setLibraryFolderFilter('notes')}>Lecture notes ({libraryMaterials.filter(item => isMasterNotesMaterialType(item.material_type || '', item.title || '', item.content_text || '')).length})</button>
                  <button type="button" className={libraryFolderFilter === 'assessments' ? 'active' : ''} onClick={() => setLibraryFolderFilter('assessments')}>Assignments &amp; assessments ({libraryMaterials.filter(item => isAssessmentDocument(item.title || '', item.material_type || '', item.content_text || '')).length})</button>
                  <button type="button" className={libraryFolderFilter === 'readings' ? 'active' : ''} onClick={() => setLibraryFolderFilter('readings')}>Other materials ({libraryMaterials.filter(item => !isMasterNotesMaterialType(item.material_type || '', item.title || '', item.content_text || '') && !isAssessmentDocument(item.title || '', item.material_type || '', item.content_text || '')).length})</button>
                </div>
                <div className="library-course-folders">
                  {libraryCourseGroups.map(([courseName, courseItems]) => {
                    const learningItems = courseItems.filter(item => isMasterNotesMaterialType(item.material_type || '', item.title || '', item.content_text || ''));
                    const assessmentItems = courseItems.filter(item => isAssessmentDocument(item.title || '', item.material_type || '', item.content_text || ''));
                    const otherItems = courseItems.filter(item => !isMasterNotesMaterialType(item.material_type || '', item.title || '', item.content_text || '') && !isAssessmentDocument(item.title || '', item.material_type || '', item.content_text || ''));
                    const weekGroups = Array.from(learningItems.reduce((groups: Map<string, any[]>, item: any) => {
                      const week = item.week_label || detectWeekLabel(item.title || '', item.content_text || '') || 'Unassigned week';
                      const group = groups.get(week) || [];
                      group.push(item);
                      groups.set(week, group);
                      return groups;
                    }, new Map<string, any[]>()).entries()).sort((a, b) =>
                      a[0] === 'Unassigned week' ? 1 : b[0] === 'Unassigned week' ? -1 : compareStudyOrder(a[0], b[0])
                    );
                    const renderMaterialCard = (item: any) => {
                      const extension = String(item.title || '').match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toUpperCase() || String(item.material_type || 'FILE').toUpperCase();
                      return (
                        <article className="library-material-card library-material-card-compact" key={item.id}>
                          <div className="library-material-copy">
                            <div className="library-file-meta"><span>{extension}</span><span>{item.material_type || 'Course document'}</span></div>
                            <h3>{item.title}</h3>
                            <p className="library-material-summary">{summarizeLibraryPreview(item.content_text, item.title)}</p>
                          </div>
                          <div className="library-material-actions">
                            <button type="button" className="library-square-action" aria-label={'Open ' + item.title} title="Open original document" onClick={() => openLibraryFile(item.id)}><FileText size={17}/></button>
                            <button type="button" className="library-square-action" aria-label={'Download ' + item.title} title="Open document to download" onClick={() => openLibraryFile(item.id)}><Download size={17}/></button>
                          </div>
                        </article>
                      );
                    };
                    return (
                      <section className="library-course-folder" key={courseName}>
                        <header className="library-course-folder-header">
                          <div><span className="library-folder-eyebrow">COURSE FOLDER</span><h3><BookOpen size={18} /> {courseName}</h3></div>
                          <span>{courseItems.length} document{courseItems.length === 1 ? '' : 's'}</span>
                        </header>
                        {(libraryFolderFilter === 'all' || libraryFolderFilter === 'notes') && (
                          <section className="library-document-category">
                            <div className="library-category-heading"><div><BookOpen size={16} /><h4>Weekly notes &amp; lecture materials</h4></div><span>{learningItems.length}</span></div>
                            {weekGroups.length ? weekGroups.map(([week, items]) => (
                              <section className={`library-week-folder${week === 'Unassigned week' ? ' library-week-folder-unassigned' : ''}`} key={week}>
                                <h5>{week === 'Unassigned week' ? 'Other learning materials' : week}</h5>
                                <div className="gridcards">{items.sort((a, b) => studyCollator.compare(a.title || '', b.title || '')).map(renderMaterialCard)}</div>
                              </section>
                            )) : <p className="library-empty-category">No weekly notes or lecture slides in this course yet.</p>}
                          </section>
                        )}
                        {(libraryFolderFilter === 'all' || libraryFolderFilter === 'assessments') && (
                          <section className="library-document-category">
                            <div className="library-category-heading"><div><FileText size={16} /><h4>Assignments &amp; coursework</h4></div><span>{assessmentItems.length}</span></div>
                            {assessmentItems.length ? <div className="gridcards">{assessmentItems.sort((a, b) => compareStudyOrder(a.week_label || a.title, b.week_label || b.title)).map(renderMaterialCard)}</div> : <p className="library-empty-category">No assignment or coursework files in this course yet.</p>}
                          </section>
                        )}
                        {(libraryFolderFilter === 'all' || libraryFolderFilter === 'readings') && (
                          <section className="library-document-category">
                            <div className="library-category-heading"><div><Library size={16} /><h4>Additional course materials</h4></div><span>{otherItems.length}</span></div>
                            {otherItems.length ? <div className="gridcards">{otherItems.sort((a, b) => compareStudyOrder(a.week_label || a.title, b.week_label || b.title)).map(renderMaterialCard)}</div> : <p className="library-empty-category">No additional materials in this course yet.</p>}
                          </section>
                        )}
                      </section>
                    );
                  })}
                </div>
              </>
            )}

            {page === 'Study Room' && (
              <section className="study-room">
                <div className="study-room-intro">
                  <div className="authicon"><Sparkles /></div>
                  <div><h2>Your revision space</h2><p>Practise key terms and concepts drawn from your own course Master Notes. Your lecturer material stays the source of truth.</p></div>
                </div>
                <label className="study-room-course-label">Choose a course
                  <select className="settings-input" value={selectedStudyCourseId} onChange={event => {
                    setStudyRoomCourseId(event.target.value);
                    setAiChatContextCourseId(event.target.value || null);
                    setAiChatStudyContext(null);
                    setStudyRoomCardIndex(0);
                    setStudyRoomCardRevealed(false);
                    setAiStudyGuide(null);
                    setAiStudyError('');
                    resetAiQuiz();
                    
                    setAiChatInput('');
                    setAiChatError('');
                  }}>
                    <option value="">Select a course</option>
                    {visibleCourses.map(course => <option key={course.id} value={course.id}>{course.title} · {course.course_code || 'Course'}</option>)}
                  </select>
                </label>
                                <AcademicTools
                                  courses={visibleCourses}
                                  materials={libraryMaterials.filter((item: any) => visibleCourseIds.has(item.course_id))}
                                  assignments={visibleAssignments}
                                  clientId={aiChatMemoryClientId}
                                  selectedCourseId={selectedStudyCourseId}
                                  onOpenSource={openLibraryFile}
                                />

                {selectedStudyCourse && !studyRoomLoading && (
                  <>
                  <section className="study-personalization authcard glass-hover">
                    <div className="settings-card-heading">
                      <div className="authicon"><UserRound /></div>
                      <div><h3>Make StudyMate teach your way</h3><p>These learning preferences are saved on this device. They do not create a student account.</p></div>
                    </div>
                    <div className="study-preference-grid">
                      <label className="settings-label">Your current level
                        <select className="settings-input" value={studyPreferences.level} onChange={event => setStudyPreferences((p: any) => ({ ...p, level: event.target.value }))}>
                          <option value="beginner">New to the subject</option><option value="intermediate">Know the basics</option><option value="advanced">Confident / advanced</option>
                        </select>
                      </label>
                      <label className="settings-label">How should it explain?
                        <select className="settings-input" value={studyPreferences.explanation} onChange={event => setStudyPreferences((p: any) => ({ ...p, explanation: event.target.value }))}>
                          <option value="simple">Simple words</option><option value="step-by-step">Step by step</option><option value="examples">Examples and real-life situations</option><option value="socratic">Ask me guiding questions</option>
                        </select>
                      </label>
                      <label className="settings-label">Main study goal
                        <select className="settings-input" value={studyPreferences.goal} onChange={event => setStudyPreferences((p: any) => ({ ...p, goal: event.target.value }))}>
                          <option value="understanding">Understand the subject</option><option value="exam preparation">Prepare for exams</option><option value="assignment support">Understand and plan assignments</option><option value="quick revision">Quick revision</option>
                        </select>
                      </label>
                      <label className="settings-label">Answer detail
                        <select className="settings-input" value={studyPreferences.detail} onChange={event => setStudyPreferences((p: any) => ({ ...p, detail: event.target.value }))}>
                          <option value="concise">Short and focused</option><option value="balanced">Balanced</option><option value="detailed">Detailed explanations</option>
                        </select>
                      </label>
                    </div>
                  </section>
                  </>
                )}
                {studyRoomLoading && <div className="notice"><RefreshCw size={16} className="spin" /> Loading your revision material…</div>}
                {studyRoomError && <div className="notice">Could not load Master Notes: {studyRoomError}</div>}
                {!studyRoomLoading && !studyRoomError && selectedStudyCourse && selectedStudyNotes && (
                  <>
                    <div className="study-room-stats">
                      <span><b>{selectedStudyNotes.body?.sections?.length || 0}</b> chapters</span>
                      <span><b>{studyRoomCards.length}</b> revision cards</span>
                    </div>
                    {activeStudyCard ? (
                      <section className="study-flashcard" aria-live="polite">
                        <span className="study-flashcard-kicker">REVISION CARD {studyRoomCardIndex + 1} OF {studyRoomCards.length}</span>
                        <small className="study-flashcard-kind">{activeStudyCard.kind === 'term' ? 'KEY TERM' : 'KEY POINT'}</small>
                        <small>{activeStudyCard.chapter}</small>
                        <h3>{activeStudyCard.front}</h3>
                        {studyRoomCardRevealed ? <p>{activeStudyCard.back}</p> : <p className="study-flashcard-hidden">Think through your answer, then reveal the explanation.</p>}
                        <div className="study-flashcard-actions">
                          <button type="button" className="secondary-button" onClick={() => setStudyRoomCardRevealed(value => !value)}>{studyRoomCardRevealed ? 'Hide answer' : 'Reveal answer'}</button>
                          <button type="button" className="primary-button" onClick={() => { setStudyRoomCardIndex(value => (value + 1) % studyRoomCards.length); setStudyRoomCardRevealed(false); }}>Next card <ChevronRight size={14} aria-hidden="true" /></button>
                        </div>
                      </section>
                    ) : (
                      <div className="authcard glass-hover"><h3>Your revision cards are not ready yet</h3><p>Once this course has Master Notes with key ideas or defined terms, StudyMate will turn them into revision cards.</p><button type="button" className="secondary-button" onClick={() => navigate('Lecture Library')}>Open Lecture Library</button></div>
                    )}
                    <section className="study-room-chapters">
                      <h3>Course chapters</h3>
                      {(selectedStudyNotes.body?.sections || []).map((section: GeneratedNoteSection, index: number) => (
                        <article key={section.sourceMaterialId || index}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{section.title || section.sourceTitle}</strong><small>{section.keyPoints?.length || 0} key ideas · {section.glossary?.length || 0} terms</small></div></article>
                      ))}
                    </section>
                  </>
                )}
                {!studyRoomLoading && !studyRoomError && !selectedStudyNotes && (
                  <div className="authcard glass-hover"><div className="authicon"><NotebookPen /></div><h2>No Master Notes yet</h2><p>Upload lecture notes or slides for this course. StudyMate will organise them into your course study document and revision cards. Assessment briefs remain separate.</p><button type="button" className="primary-button" onClick={() => navigate('Lecture Library')}>Add learning materials</button></div>
                )}
              </section>
            )}


            <footer className="studymate-footer-brand">
              <StudyMateAiLogo size="brand" />
              <strong>StudyMate AI</strong>
              <span aria-hidden="true">•</span>
              <span>Built for focused learning</span>
            </footer>

          </motion.div>
        </section>
      </main>

            {createPortal((
              <>
                <div className="lg-dock-wrap">
                  
                  <nav
                  className={`mobile-nav liquid-nav lg-dock lg-surface${dockCollapsed ? ' is-shrunk' : ''}`}
                  aria-label="Main navigation"
                  data-glass-version="3"
                  onPointerMove={event => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  event.currentTarget.style.setProperty('--glass-x', `${((event.clientX - rect.left) / rect.width) * 100}%`);
                  event.currentTarget.style.setProperty('--glass-y', `${((event.clientY - rect.top) / rect.height) * 100}%`);
                  }}
                  onPointerLeave={event => {
                  event.currentTarget.style.setProperty('--glass-x', '50%');
                  event.currentTarget.style.setProperty('--glass-y', '0%');
                  }}
                  >
                  {mobileNav.filter(item => item.name !== 'Settings' || isManager).map(item => {
                    const active = activeNavPage === item.name;
                    const label = item.name === 'My Courses'
                      ? 'Courses'
                      : item.name === 'Lecture Library'
                      ? 'Library'
                      : item.name === 'Study Room'
                      ? 'AI Tools'
                      : item.name;
                    return (
                      <motion.button
                        key={item.name}
                        type="button"
                        onClick={() => navigate(item.name)}
                        className={active ? 'selected lg-dock-tab lg-pressable' : 'lg-dock-tab lg-pressable'}
                        aria-selected={active}
                        aria-current={active ? 'page' : undefined}
                        aria-label={label}
                        title={item.name}
                        whileTap={{ scale: 0.91 }}
                        transition={MOTION_TRANSITIONS.tap}
                      >
                        {active && (
                          <motion.span
                            layoutId="studymate-mobile-nav-active"
                            className="lg-dock-indicator"
                            aria-hidden="true"
                            transition={{ type: 'spring', stiffness: 470, damping: 34, mass: 0.72 }}
                          />
                        )}
                        <motion.span
                          className="lg-dock-icon"
                          animate={{ y: active ? -1.5 : 0, scale: active ? 1.08 : 1 }}
                          transition={MOTION_TRANSITIONS.spring}
                          aria-hidden="true"
                        >
                          <item.icon size={21} strokeWidth={active ? 2.25 : 1.8} />
                        </motion.span>
                        <motion.small
                          className="lg-dock-label"
                          animate={{ opacity: active ? 1 : 0.76, y: active ? 0 : 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        >
                          {label}
                        </motion.small>
                      </motion.button>
                    );
                  })}
                  </nav>
                </div>
                <motion.button
                  ref={aiChatBubbleRef}
                  type="button"
                  data-global-ai-launcher="true"
                  className={`global-ai-chat-bubble lg-ai-fab lg-surface${aiBubbleDragging ? ' dragging' : ''}${aiBubblePosition ? ' is-detached' : ''}${aiChatLoading ? ' is-thinking' : ''}`}
                  style={aiBubblePosition ? { position: 'fixed', left: aiBubblePosition.x, top: aiBubblePosition.y, right: 'auto', bottom: 'auto' } : undefined}
                  whileHover={{ scale: 1.045, y: -2 }}
                  whileTap={{ scale: aiBubbleDragging ? 0.985 : 0.925, y: 0 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 30, mass: 0.62 }}
                  onPointerDown={event => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Window listeners remain as fallback. */ }
                  aiBubbleDrag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: rect.left, originY: rect.top, currentX: rect.left, currentY: rect.top, moved: false };
                  setAiBubbleDragging(false);
                  }}
                  onPointerMove={() => { if (aiBubbleDrag.current?.moved) setAiBubbleDragging(true); }}
                  onClick={() => {
                  if (suppressAiBubbleClick.current) { suppressAiBubbleClick.current = false; return; }

                  const pageCourseContext = page === 'Course Workspace'
                    ? selectedCourse
                    : page === 'Study Room'
                      ? selectedStudyCourse
                      : page === 'Assignments'
                        ? assignmentPageCourse
                        : null;

                  if (pageCourseContext?.id) {

                    setAiChatContextCourseId(pageCourseContext.id);

                    if (page === 'Course Workspace') setStudyRoomCourseId(pageCourseContext.id);

                  }

                  if (aiChatBubbleOpen) closeAiChat(); else setAiChatBubbleOpen(true);
                  }}
                  aria-expanded={aiChatBubbleOpen}
                  aria-busy={aiChatLoading}
                  aria-controls="studymate-floating-chat"
                  aria-label={aiChatBubbleOpen ? "Minimize StudyMate AI chat" : aiChatLoading ? "Return to StudyMate AI; answer still in progress" : "Open StudyMate AI chat"}
                  title={aiChatLoading && !aiChatBubbleOpen ? "StudyMate is still answering — tap to return" : "Drag to move · tap to chat"}
                  >
                  <span className="sm-ai-launcher-halo" aria-hidden="true" />
                  <span className="sm-ai-launcher-core" aria-hidden="true">
                    <StudyMateAiChatbotIcon size="launcher" />
                  </span>
                </motion.button>
<AnimatePresence initial={false}>
            {aiChatBubbleOpen && (
              <>
              <motion.div
                key="studymate-chat-backdrop"
                className="sm-chat-backdrop is-open"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: MOTION_TRANSITIONS.page.ease }}
                onClick={closeAiChat}
              />
              <motion.section
                key="studymate-chat-sheet"
                id="studymate-floating-chat"
                className={`floating-ai-chat sm-chat-sheet is-open sm-siri-shell${aiChatLoading ? ' is-thinking' : ''}${aiVoiceListening ? ' is-listening' : ''}`}
                initial={{ opacity: 0, y: 18, scale: 0.994 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.996 }}
                transition={MOTION_TRANSITIONS.spring}
                role="dialog"
                aria-modal="true"
                aria-label="StudyMate AI chat"
              >
                <header className="floating-ai-chat-header">
                                    <button
                    type="button"
                    className="sm-ai-minimize-chat lg-pressable"
                    onClick={closeAiChat}
                    aria-label={aiChatLoading ? "Minimize chat; StudyMate will keep answering" : "Minimize chat; keep this conversation"}
                    title={aiChatLoading ? "Minimize — your answer will continue" : "Minimize chat"}
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <div className="sm-ai-header-identity">
                    <div className="sm-ai-header-brand" aria-label="StudyMate AI"><span className="sm-ai-header-logo"><StudyMateAiChatbotIcon size="header" /></span><span className="sm-ai-header-title">StudyMate AI</span></div>
                  </div>
                  <button type="button" className="sm-ai-clear-chat lg-pressable" onClick={clearAiChatConversation} disabled={!aiChatMessages.length || aiChatLoading || aiChatFilesProcessing || aiVoiceTranscribing} aria-label="Clear current conversation" title="Clear conversation"><Trash2 size={17} /></button>
                </header>
                <div
                  ref={aiChatMessagesRef}
                  className="floating-ai-chat-messages"
                  aria-live="polite"
                  onScroll={event => {
                    const panel = event.currentTarget;
                    aiChatStickToBottomRef.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 140;
                  }}
                >
                  {aiChatMessages.length === 0 && (
                    <div className="floating-ai-chat-empty">
                      <div className="sm-ai-hero-orb" aria-hidden="true"><span className="sm-ai-3d-orb"><StudyMateAiChatbotIcon size="hero" /></span></div>
                      <p className="sm-ai-greeting">What can I help you with?</p>
                      <p className="floating-ai-chat-welcome">What would you like to explore today?</p>
                      <div className="floating-ai-chat-suggestions" aria-label="Conversation suggestions">
                        {[
                          { label: 'Explain a topic', prompt: 'Can you explain a topic to me in simple, clear steps?' },
                          { label: 'Assignment help', prompt: 'Help me understand an assignment. Ask me for the brief if you need it.' },
                          { label: 'Practice quiz', prompt: 'Make me a short practice quiz from my course notes, if they are available.' },
                          { label: 'Just chat', prompt: 'I just feel like chatting for a bit.' }
                        ].map(item => (
                          <button key={item.label} type="button" className="lg-pressable" onClick={() => { setAiChatInput(item.prompt); aiChatInputRef.current?.focus(); }}>
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {aiChatMessages.map((message, index) => {
                    // The empty assistant item is only a streaming placeholder;
                    // show the named three-dot indicator instead of a blank bubble.
                    if (message.role === "assistant" && !message.content.trim()) return null;
                    return (
                      <motion.article
                        className={`floating-ai-chat-message ${message.role} sm-msg sm-msg--${message.role === "assistant" ? "ai" : "user"}`}
                        key={index}
                        initial={{ opacity: 0, y: 7, scale: 0.995 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.22, ease: MOTION_TRANSITIONS.page.ease, delay: Math.min(index * 0.018, 0.1) }}
                      >
                        {message.role === "assistant" && <small className="sm-ai-message-brand">StudyMate AI</small>}
                        {message.attachments?.length ? (
                          <div className="sm-chat-message-attachments">
                            {message.attachments.map(file => file.kind === 'image' && file.previewUrl
                              ? <img key={file.id} src={file.previewUrl} alt={file.name} className="sm-chat-message-image" />
                              : <span className="sm-chat-message-file" key={file.id}><FileText size={15} />{file.name}</span>
                            )}
                          </div>
                        ) : null}
                        <div className="chat-markdown">{renderChatMarkdown(message.content)}</div>
                        {message.role === 'assistant' && message.exportFormats?.length ? (
                          <div className="sm-chat-export-actions" aria-label="Download this answer">
                            {message.exportFormats.includes('pptx') && (
                              <button type="button" className="sm-chat-preview-trigger" onClick={() => { setPptPreviewMessage(message); setPptPreviewIndex(0); }} title="Preview PowerPoint slides before downloading">
                                <Eye size={13} />Preview slides
                              </button>
                            )}
                            {message.exportFormats.filter(format => format === 'docx' || format === 'pdf').map(format => (
                              <button
                                key={'preview-' + format}
                                type="button"
                                className="sm-chat-preview-trigger"
                                onClick={() => { setDocumentPreviewMessage(message); setDocumentPreviewFormat(format); }}
                                title={format === 'docx' ? 'Preview Word document before downloading' : 'Preview PDF before downloading'}
                              >
                                <Eye size={13} />Preview {format === 'docx' ? 'Word' : 'PDF'}
                              </button>
                            ))}
                            <span>Download</span>
                            {message.exportFormats.map(format => (
                              <button key={format} type="button" onClick={() => void exportAiChatMessage(message, format)} title={format === 'docx' ? 'Download Word document' : format === 'pptx' ? 'Download PowerPoint presentation' : 'Download PDF'}>
                                <Download size={13} />{format === 'docx' ? 'Word' : format === 'pptx' ? 'PowerPoint' : 'PDF'}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </motion.article>
                    );
                  })}
                  {aiChatLoading && aiChatMessages[aiChatMessages.length - 1]?.role === 'assistant' && !aiChatMessages[aiChatMessages.length - 1]?.content?.trim() && <div className="sm-thinking-wrap" role="status" aria-label="StudyMate AI is typing"><small className="sm-ai-message-brand">StudyMate AI</small><div className="sm-thinking-indicator"><span className="sm-thinking-dots" aria-hidden="true"><i/><i/><i/></span></div></div>}
                  {aiChatError && <p className="floating-ai-chat-error" role="alert">{aiChatError}</p>}
                </div>
                {aiChatAttachments.length > 0 && (
                  <div className="sm-chat-attachments-strip" aria-label="Files ready to send">
                    {aiChatAttachments.map(file => (
                      <div className="sm-chat-attachment-chip" key={file.id}>
                        {file.kind === 'image' && file.previewUrl ? <img src={file.previewUrl} alt="" /> : <FileText size={15} />}
                        <span title={file.name}>{file.name}</span>
                        <button type="button" onClick={() => removeAiChatAttachment(file.id)} aria-label={'Remove ' + file.name}><X size={13}/></button>
                      </div>
                    ))}
                  </div>
                )}
                {aiChatFilesProcessing && <div className="sm-chat-processing-label" role="status"><FileText size={13} />Reading your files…</div>}
                {aiVoiceTranscribing && <div className="sm-chat-processing-label" role="status"><Mic size={13} />Transcribing voice…</div>}
                <input
                  ref={aiChatFileInputRef}
                  className="sm-chat-file-input"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,application/pdf,.pdf,.docx,.pptx,.txt,.csv"
                  onChange={handleAiChatAttachmentSelection}
                  aria-label="Attach images or documents"
                />
                <form className="floating-ai-chat-composer" onSubmit={event => { event.preventDefault(); void sendAiChatMessage(); }}>
                  <button type="button" className="sm-attach-btn lg-pressable" onClick={() => aiChatFileInputRef.current?.click()} disabled={aiChatLoading || aiChatFilesProcessing || aiChatAttachments.length >= 5} aria-label="Attach image or document" title="Attach image or document"><Plus size={21}/></button>
                  <textarea
                    ref={aiChatInputRef}
                    rows={1}
                    value={aiChatInput}
                    onChange={event => setAiChatInput(event.target.value)}
                    onFocus={() => { aiChatViewportBaselineRef.current = Math.max(window.innerHeight, window.screen?.height || 0); setAiChatInputFocused(true); }}
                    onBlur={() => setAiChatInputFocused(false)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        void sendAiChatMessage();
                      }
                    }}
                    placeholder="Message StudyMate AI…"
                    aria-label="Message StudyMate AI"
                    autoComplete="off"
                    autoCapitalize="sentences"
                    enterKeyHint="enter"
                  />
                  <button type="button" className={`sm-mic-btn lg-pressable${aiVoiceListening ? ' is-listening' : ''}`} onClick={toggleAiVoiceTyping} disabled={aiChatLoading || aiVoiceTranscribing} aria-label={aiVoiceRecording ? 'Stop voice recording' : aiVoiceTranscribing ? 'Transcribing voice' : aiVoiceListening ? 'Stop voice typing' : 'Start voice typing'} title={aiVoiceRecording ? 'Stop voice recording' : aiVoiceTranscribing ? 'Transcribing voice' : aiVoiceSupported ? 'Voice typing' : 'Voice typing is unavailable in this browser'}>
                    {aiVoiceListening ? <MicOff size={17}/> : <Mic size={17}/>}
                  </button>
                  <button type="submit" className="sm-send-btn lg-pressable" disabled={aiChatLoading || aiChatFilesProcessing || (!aiChatInput.trim() && !aiChatAttachments.length)} aria-label="Send message" title="Send message"><ArrowUp size={19} strokeWidth={2.6} /></button>
                </form>
              </motion.section>

              {pptPreviewMessage && (
                <div className="sm-ppt-preview-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setPptPreviewMessage(null); }}>
                  <section className="sm-ppt-preview-dialog" role="dialog" aria-modal="true" aria-label="PowerPoint slide preview">
                    <header className="sm-ppt-preview-header">
                      <div><strong>PowerPoint preview</strong><small>Preview slides and speaker notes before downloading</small></div>
                      <button type="button" onClick={() => setPptPreviewMessage(null)} aria-label="Close PowerPoint preview" title="Close preview"><X size={19}/></button>
                    </header>
                    <div className="sm-ppt-preview-content">
                      <div className="sm-ppt-theme-section">
                        <div className="sm-ppt-theme-heading">
                          <strong>Choose a theme</strong>
                          <span>{AI_PPT_THEMES.length} designs</span>
                        </div>
                        <div className="sm-ppt-theme-grid">
                          {AI_PPT_THEMES.map(theme => (
                            <button
                              key={theme.id}
                              type="button"
                              className={'sm-ppt-theme-card' + (pptThemeId === theme.id ? ' is-selected' : '')}
                              style={{ borderColor: pptThemeId === theme.id ? '#' + theme.accent : undefined }}
                              aria-pressed={pptThemeId === theme.id}
                              onClick={() => setPptThemeId(theme.id)}
                              title={theme.description}
                            >
                              <span className={'sm-ppt-theme-sample sm-ppt-theme-sample-' + theme.style} style={{ background: '#' + theme.background, '--sample-accent': '#' + theme.accent } as React.CSSProperties}>
                                <i style={{ background: '#' + theme.accent }} />
                                <b style={{ background: '#' + theme.title }} />
                                <em style={{ background: '#' + theme.accent2 }} />
                              </span>
                              <span className="sm-ppt-theme-card-name">{theme.name}</span>
                              <span className="sm-ppt-theme-card-description">{theme.description}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      {pptPreviewSlides.length ? (
                        <>
                          <div className="sm-ppt-preview-counter">SLIDE {pptPreviewIndex + 1} OF {pptPreviewSlides.length}</div>
                          <div
                            className={'sm-ppt-slide-canvas sm-ppt-slide-layout-' + activePptTheme.style + (activePptPreviewVisualItems.length >= 2 ? ' has-visual' : '')}
                            style={{
                              background: '#' + activePptTheme.background,
                              color: '#' + activePptTheme.text,
                              '--ppt-accent': '#' + activePptTheme.accent,
                              '--ppt-accent2': '#' + activePptTheme.accent2,
                              '--ppt-surface': '#' + activePptTheme.surface,
                              '--ppt-title': (activePptTheme.style === 'top-band' || activePptTheme.style === 'split' ? '#FFFFFF' : '#' + activePptTheme.title),
                              '--ppt-text': '#' + activePptTheme.text,
                              '--ppt-muted': '#' + activePptTheme.muted,
                            } as React.CSSProperties}
                          >
                            <div className="sm-ppt-slide-brand" style={{ color: '#' + activePptTheme.muted }}>PRESENTATION PREVIEW · {activePptTheme.name.toUpperCase()}</div>
                            <h2 style={{ color: '#' + activePptTheme.title }}>{activePptPreviewSlide?.title}</h2>
                            <div className="sm-ppt-slide-rule" style={{ background: '#' + (activePptTheme.style === 'top-band' || activePptTheme.style === 'split' ? activePptTheme.accent2 : activePptTheme.accent) }}/>
                            <ul style={{ color: '#' + activePptTheme.text }}>{(activePptPreviewSlide?.body || []).map((line, index) => <li key={index}>{line.replace(/^(?:On-slide bullets?|Content):\s*/i, '')}</li>)}</ul>
                            {activePptPreviewVisualItems.length >= 2 && activePptPreviewVisual?.type === 'bars' && activePptPreviewBars.length >= 2 && (
                              <div className="sm-ppt-bar-chart">
                                {activePptPreviewBars.map((bar, index) => (
                                  <div className="sm-ppt-bar-preview" key={index}>
                                    <span className="sm-ppt-bar-label">{bar.label}</span>
                                    <div className="sm-ppt-bar-track">
                                      <i style={{ width: (bar.value / maxPptPreviewBarValue * 100) + '%', background: '#' + activePptTheme.accent }}/>
                                    </div>
                                    <b className="sm-ppt-bar-value">{bar.value}{bar.unit}</b>
                                  </div>
                                ))}
                              </div>
                            )}
                            {activePptPreviewVisualItems.length >= 2 && activePptPreviewVisual?.type !== 'bars' && (
                              <div className={'sm-ppt-visual-row sm-ppt-visual-row-' + (activePptPreviewVisual?.type || 'process')} style={{ '--ppt-accent': '#' + activePptTheme.accent, '--ppt-surface': '#' + activePptTheme.surface, '--ppt-text': '#' + activePptTheme.text, '--ppt-accent2': '#' + activePptTheme.accent2 } as React.CSSProperties}>
                                {activePptPreviewVisualItems.map((item, index, items) => (
                                  <React.Fragment key={index}>
                                    <span>{item}</span>
                                    {index < items.length - 1 && <b aria-hidden="true">›</b>}
                                  </React.Fragment>
                                ))}
                              </div>
                            )}
                            <div className="sm-ppt-slide-footer" style={{ color: '#' + activePptTheme.muted }}>{(pptPreviewIndex + 1).toString().padStart(2, '0')} / {pptPreviewSlides.length}</div>
                          </div>
                          <div className="sm-ppt-speaker-notes">
                            <div><strong>Speaker notes</strong><span>Presenter view</span></div>
                            <p>{pptPreviewSlides[Math.min(pptPreviewIndex, pptPreviewSlides.length - 1)]?.notes.join('\n') || 'No separate speaker notes were supplied for this slide.'}</p>
                          </div>
                        </>
                      ) : <p className="sm-ppt-preview-empty">No slide headings were found in this presentation.</p>}
                    </div>
                    <footer className="sm-ppt-preview-footer">
                      <button type="button" className="sm-ppt-nav-button" disabled={pptPreviewIndex <= 0} onClick={() => setPptPreviewIndex(index => Math.max(0, index - 1))}><ChevronLeft size={16}/>Previous</button>
                      <button type="button" className="sm-ppt-nav-button" disabled={pptPreviewIndex >= pptPreviewSlides.length - 1} onClick={() => setPptPreviewIndex(index => Math.min(pptPreviewSlides.length - 1, index + 1))}>Next<ChevronRight size={16}/></button>
                      <button type="button" className="sm-ppt-download-button" onClick={() => { const selectedMessage = pptPreviewMessage; const selectedThemeId = pptThemeId; setPptPreviewMessage(null); if (selectedMessage) void exportAiChatMessage(selectedMessage, 'pptx', selectedThemeId); }} disabled={!pptPreviewSlides.length}><Download size={15}/>Download PowerPoint</button>
                    </footer>
                  </section>
                </div>
              )}


              {documentPreviewMessage && (
                <div className="sm-ppt-preview-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setDocumentPreviewMessage(null); }}>
                  <section className="sm-ppt-preview-dialog sm-doc-preview-dialog" role="dialog" aria-modal="true" aria-label={documentPreviewFormat === 'docx' ? 'Word document preview' : 'PDF document preview'}>
                    <header className="sm-ppt-preview-header">
                      <div>
                        <strong>{documentPreviewFormat === 'docx' ? 'Word document preview' : 'PDF preview'}</strong>
                        <small>Review the content inside StudyMate before downloading · final page breaks may vary</small>
                      </div>
                      <button type="button" onClick={() => setDocumentPreviewMessage(null)} aria-label="Close document preview" title="Close preview"><X size={19}/></button>
                    </header>
                    <div className="sm-doc-preview-content">
                      <article className="sm-doc-preview-page">
                        <div className="sm-doc-preview-file-label">{documentPreviewFormat === 'docx' ? 'WORD DOCUMENT' : 'PDF DOCUMENT'} · STUDYMATE AI</div>
                        <div className="chat-markdown sm-doc-preview-markdown">
                          {renderChatMarkdown(documentPreviewMessage.content)}
                        </div>
                      </article>
                    </div>
                    <footer className="sm-ppt-preview-footer">
                      <button type="button" className="sm-ppt-nav-button" onClick={() => setDocumentPreviewMessage(null)}>Close</button>
                      <button
                        type="button"
                        className="sm-ppt-download-button"
                        onClick={() => { const selectedMessage = documentPreviewMessage; const selectedFormat = documentPreviewFormat; setDocumentPreviewMessage(null); if (selectedMessage) void exportAiChatMessage(selectedMessage, selectedFormat); }}
                      ><Download size={15}/>Download {documentPreviewFormat === 'docx' ? 'Word' : 'PDF'}</button>
                    </footer>
                  </section>
                </div>
              )}
              </>
            )}
            </AnimatePresence>

              </>
            ), document.body)}

      {managerSignInOpen && (
        <div className="manager-auth-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { setManagerSignInOpen(false); setMessage(''); } }}>
          <section className="manager-auth-card" role="dialog" aria-modal="true" aria-labelledby="manager-auth-title">
            <button type="button" className="manager-auth-close" onClick={() => { setManagerSignInOpen(false); setMessage(''); }} aria-label="Close manager sign in">×</button>
            <span className="manager-auth-kicker">STUDYMATE ADMINISTRATION</span>
            <div className="manager-auth-icon"><ShieldCheck size={22} /></div>
            <h2 id="manager-auth-title">Manager sign in</h2>
            <p>Students can use the classroom without an account. Sign in here only to manage courses, uploads and Master Notes.</p>
            <form className="manager-auth-form" onSubmit={event => { event.preventDefault(); void auth('in'); }}>
              <label htmlFor="manager-email">Manager email</label>
              <input id="manager-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required />
              <label htmlFor="manager-password">Password</label>
              <input id="manager-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />
              <button type="submit" disabled={loading}>{loading ? 'Verifying access…' : 'Sign in securely'} <LogIn size={16} /></button>
            </form>
            {message && <p className="manager-auth-message" role="status">{message}</p>}
            <small>Only the two authorised managers can sign in.</small>
          </section>
        </div>
      )}
      {courseSelectionOpen && (
        <div className="manager-auth-backdrop course-selection-backdrop" role="presentation">
          <section className="manager-auth-card course-selection-card" role="dialog" aria-modal="true" aria-labelledby="course-selection-title">
            <span className="manager-auth-kicker">PERSONALISE YOUR STUDY SPACE</span>
            <div className="manager-auth-icon"><GraduationCap size={22} /></div>
            <h2 id="course-selection-title">Choose your courses</h2>
            <p className="course-selection-description">Select the four courses you are studying. We’ll remember your choices on this device.</p>
            <div className="course-selection-progress"><span>YOUR COURSES</span><strong>{courseSelectionDraft.length} <i>/ {Math.min(4, courses.length)} selected</i></strong></div>
            <div className="course-selection-list">
              {courses.map(course => <label className={`course-selection-option${courseSelectionDraft.includes(course.id) ? ' is-selected' : ''}`} key={course.id}>
                <input type="checkbox" checked={courseSelectionDraft.includes(course.id)} disabled={!courseSelectionDraft.includes(course.id) && courseSelectionDraft.length >= 4} onChange={event => setCourseSelectionDraft(current => event.target.checked ? [...current, course.id] : current.filter(id => id !== course.id))} />
                <span className="course-selection-option-copy"><strong>{course.title}</strong><small>{course.course_code || 'Course'}</small></span>
                <span className="course-selection-check" aria-hidden="true">{courseSelectionDraft.includes(course.id) ? '✓' : ''}</span>
              </label>)}
            </div>
            {courseSelectionMessage && <p className="course-selection-error" role="alert">{courseSelectionMessage}</p>}
            <button type="button" className="primary-button course-selection-save" onClick={saveCourseSelection} disabled={courseSelectionDraft.length !== Math.min(4, courses.length)}>Save my courses <ChevronRight size={17} /></button>
            <small className="course-selection-footnote">You can change these any time from My Courses.</small>
          </section>
        </div>
      )}
      {selectedAssignment && (
        <div className="assignment-modal-backdrop" role="presentation" onMouseDown={event => {
          if (event.target === event.currentTarget) setSelectedAssignmentId(null);
        }}>
          <section ref={assignmentModalRef} className="assignment-modal" role="dialog" aria-modal="true" aria-labelledby="global-assignment-modal-title">
            <div className="assignment-modal-header">
              <div>
                <span className="assignment-modal-eyebrow">Assignment details</span>
                <h2 id="global-assignment-modal-title">{selectedAssignment.title}</h2>
              </div>
              <button ref={assignmentModalCloseRef} type="button" className="assignment-modal-close" onClick={() => setSelectedAssignmentId(null)} aria-label="Close assignment details">×</button>
            </div>
            <div className="assignment-modal-body">
              <div className="assignment-detail-row"><span>Course</span><b>{selectedAssignment.courses?.title || selectedCourse?.title || 'Course'}</b></div>
              <div className="assignment-detail-row"><span>Type</span><b>{detectAssignmentKind(selectedAssignment.title, selectedAssignment.description)}</b></div>
              <div className="assignment-detail-row"><span>Deadline</span><b>{formatDate(selectedAssignment.due_at)}</b></div>
              <div className="assignment-detail-row"><span>Deadline status</span><b>{assignmentDeadlineState(selectedAssignment.due_at, selectedAssignment.status)}</b></div>
              {selectedAssignment.description && <p className="assignment-modal-description">{selectedAssignment.description}</p>}
              {selectedAssignment.source_material_id && (
                <button type="button" className="secondary-button" onClick={() => openLibraryFile(selectedAssignment.source_material_id)}>
                  <Download size={16} /> Open original assignment brief
                </button>
              )}
              {isManager ? (
                <>
              <label className="settings-label">Correct deadline
                <input className="settings-input" type="date" value={selectedAssignment.due_at ? new Date(selectedAssignment.due_at).toISOString().slice(0,10) : ''} onChange={event => updateCourseAssignmentDueDate(selectedAssignment.id, event.target.value)} />
              </label>
              <label className="settings-label" htmlFor={'global-assignment-' + selectedAssignment.id}>Progress</label>
              <select id={'global-assignment-' + selectedAssignment.id} className="settings-input assignment-status" value={selectedAssignment.status || 'not_started'} onChange={event => updateAssignmentStatus(selectedAssignment.id, event.target.value)}>
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="submitted">Submitted</option>
                <option value="completed">Completed</option>
              </select>
                </>
              ) : <p className="muted">Deadlines and assessment status are maintained by the StudyMate managers.</p>}
            </div>
          </section>
        </div>
      )}


    </div>
  );
}
