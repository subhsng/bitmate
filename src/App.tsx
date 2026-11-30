const DEFAULT_SUPABASE_URL = "https://kevwqyibeycbirbushfn.supabase.co/rest/v1/";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_s3H5tRT7Mzx7KLo7dO89Jg_7Ngwcl3Z";
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Home,
  Calendar,
  Sliders,
  BookOpen,
  CheckSquare,
  FileText,
  User,
  Shield,
  Plus,
  Trash2,
  Edit3,
  Download,
  Upload,
  Search,
  AlertTriangle,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Clock,
  Award,
  ExternalLink,
  Copy,
  RefreshCw,
  LogOut,
  LogIn,
  Cloud,
  CloudOff,
  Smartphone,
  Database,
  Megaphone,
  Eye,
  Scissors,
  Layers,
  GraduationCap,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ArrowLeft,
  Sparkles,
  Lock,
} from "lucide-react";

// ============================================================================
// 1. SUPABASE CONFIGURATION (Pre-fill before deploying, or leave blank for offline)
// ============================================================================
const DEFAULT_SUPABASE_URL = "";
const DEFAULT_SUPABASE_ANON_KEY = "";

const STORAGE_BUCKET = "pyq-notes";
const STORAGE_KEY = "bitmate_workspace_v2";
const RESOURCES_KEY = "bitmate_local_resources_v2";
const SPONSORS_KEY = "bitmate_local_sponsors_v2";
const AUTH_KEY = "bitmate_auth_session_v2";
const SUPABASE_CFG_KEY = "bitmate_supabase_cfg_v2";
const PWA_DISMISSED_KEY = "bitmate_pwa_banner_dismissed_v2";

// ============================================================================
// 2. UTILITIES & DATE HELPERS
// ============================================================================
function normalizeSupabaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    return u.origin;
  } catch {
    return trimmed
      .replace(/\/rest\/v1.*$/i, "")
      .replace(/\/storage\/v1.*$/i, "")
      .replace(/\/auth\/v1.*$/i, "")
      .replace(/\/+$/, "");
  }
}

function formatDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateKey(str) {
  const [y, m, d] = (str || "").split("-").map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function addDays(dateStr, delta) {
  const d = parseDateKey(dateStr);
  d.setDate(d.getDate() + delta);
  return formatDateKey(d);
}

function daysBetween(fromStr, toStr) {
  const a = parseDateKey(fromStr);
  const b = parseDateKey(toStr);
  return Math.round((b - a) / 86400000);
}

function formatReadableDate(dateStr) {
  const d = parseDateKey(dateStr);
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function getDayOfWeek(dateStr) {
  // 0 = Sun, 1 = Mon ... 6 = Sat
  return parseDateKey(dateStr).getDay();
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS = [
  { id: 1, label: "Mon", full: "Monday" },
  { id: 2, label: "Tue", full: "Tuesday" },
  { id: 3, label: "Wed", full: "Wednesday" },
  { id: 4, label: "Thu", full: "Thursday" },
  { id: 5, label: "Fri", full: "Friday" },
  { id: 6, label: "Sat", full: "Saturday" },
];

const GRADE_POINTS = {
  O: 10,
  "A+": 9,
  A: 8,
  "B+": 7,
  B: 6,
  C: 5,
  P: 4,
  F: 0,
};

const RESOURCE_CATEGORIES = [
  "PYQ Papers",
  "Lecture Notes",
  "Lab Manuals",
  "Formula Sheets",
];

function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ============================================================================
// 3. ZERO-DEPENDENCY SUPABASE REST / AUTH / STORAGE ADAPTER
// ============================================================================
function createSupabaseAdapter(rawUrl, anonKey) {
  const baseUrl = normalizeSupabaseUrl(rawUrl);
  const key = (anonKey || "").trim();
  const isConfigured = Boolean(baseUrl && key);

  const headers = (accessToken, extra = {}) => ({
    apikey: key,
    Authorization: `Bearer ${accessToken || key}`,
    "Content-Type": "application/json",
    ...extra,
  });

  async function req(path, options = {}) {
    if (!isConfigured) throw new Error("Supabase is not configured.");
    const res = await fetch(`${baseUrl}${path}`, options);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    if (!res.ok) {
      const msg =
        (json && (json.error_description || json.msg || json.message || json.error)) ||
        `HTTP ${res.status}`;
      throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
    }
    return json;
  }

  return {
    isConfigured,
    baseUrl,
    async signUp(email, password) {
      return req("/auth/v1/signup", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ email, password }),
      });
    },
    async signInWithPassword(email, password) {
      return req("/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ email, password }),
      });
    },
    async signOut(accessToken) {
      if (!accessToken) return;
      try {
        await req("/auth/v1/logout", {
          method: "POST",
          headers: headers(accessToken),
        });
      } catch {
        // Ignore logout network errors
      }
    },
    async fetchWorkspace(userId, accessToken) {
      const rows = await req(
        `/rest/v1/student_workspaces?user_id=eq.${encodeURIComponent(userId)}&select=*`,
        {
          method: "GET",
          headers: headers(accessToken),
        }
      );
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    },
    async upsertWorkspace(userId, username, workspaceData, accessToken) {
      return req("/rest/v1/student_workspaces?on_conflict=user_id", {
        method: "POST",
        headers: headers(accessToken, {
          Prefer: "resolution=merge-duplicates,return=representation",
        }),
        body: JSON.stringify({
          user_id: userId,
          username,
          workspace_data: workspaceData,
          updated_at: new Date().toISOString(),
        }),
      });
    },
    async fetchResources() {
      const rows = await req("/rest/v1/resources?select=*&order=created_at.desc", {
        method: "GET",
        headers: headers(),
      });
      return Array.isArray(rows) ? rows : [];
    },
    async insertResource(row, accessToken) {
      const res = await req("/rest/v1/resources", {
        method: "POST",
        headers: headers(accessToken, { Prefer: "return=representation" }),
        body: JSON.stringify(row),
      });
      return Array.isArray(res) ? res[0] : res;
    },
    async updateResource(id, patch, accessToken) {
      const res = await req(`/rest/v1/resources?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: headers(accessToken, { Prefer: "return=representation" }),
        body: JSON.stringify(patch),
      });
      return Array.isArray(res) ? res[0] : res;
    },
    async deleteResource(id, accessToken) {
      return req(`/rest/v1/resources?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: headers(accessToken),
      });
    },
    async uploadFile(file, filePath, accessToken) {
      if (!isConfigured) throw new Error("Supabase not configured.");
      const safePath = filePath
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const res = await fetch(
        `${baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${safePath}`,
        {
          method: "POST",
          headers: {
            apikey: key,
            Authorization: `Bearer ${accessToken || key}`,
            "Content-Type": file.type || "application/octet-stream",
            "x-upsert": "true",
          },
          body: file,
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Upload failed (${res.status}): ${errText}`);
      }
      return {
        file_path: filePath,
        file_url: `${baseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${safePath}`,
        file_name: file.name,
        file_size: file.size,
      };
    },
    async deleteFile(filePath, accessToken) {
      if (!filePath || !isConfigured) return;
      const safePath = filePath
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      await fetch(`${baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${safePath}`, {
        method: "DELETE",
        headers: {
          apikey: key,
          Authorization: `Bearer ${accessToken || key}`,
        },
      });
    },
    async fetchSponsors() {
      const rows = await req("/rest/v1/sponsors?select=*&order=created_at.desc", {
        method: "GET",
        headers: headers(),
      });
      return Array.isArray(rows) ? rows : [];
    },
    async insertSponsor(row, accessToken) {
      const res = await req("/rest/v1/sponsors", {
        method: "POST",
        headers: headers(accessToken, { Prefer: "return=representation" }),
        body: JSON.stringify(row),
      });
      return Array.isArray(res) ? res[0] : res;
    },
    async updateSponsor(id, patch, accessToken) {
      const res = await req(`/rest/v1/sponsors?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: headers(accessToken, { Prefer: "return=representation" }),
        body: JSON.stringify(patch),
      });
      return Array.isArray(res) ? res[0] : res;
    },
    async deleteSponsor(id, accessToken) {
      return req(`/rest/v1/sponsors?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: headers(accessToken),
      });
    },
  };
}

// ============================================================================
// 4. SEED DATA GENERATOR (Realistic Engineering Semester)
// ============================================================================
function createSeedWorkspace() {
  const today = formatDateKey(new Date());
  const semStart = addDays(today, -45);
  const semEnd = addDays(today, 55);

  const subjects = [
    {
      id: "sub_os",
      code: "CS301",
      name: "Operating Systems",
      credits: 4,
      tentativeTotalClasses: 42,
      targetGrade: "A+",
      syllabus: [
        { id: "syl_1", topic: "Process Management & CPU Scheduling", done: true },
        { id: "syl_2", topic: "Synchronization & Semaphores", done: true },
        { id: "syl_3", topic: "Deadlocks & Banker's Algorithm", done: true },
        { id: "syl_4", topic: "Paging, Segmentation & Virtual Memory", done: false },
        { id: "syl_5", topic: "File Systems & Disk Scheduling", done: false },
      ],
      marks: [
        { id: "m_1", title: "Quiz 1", scored: 13, max: 15 },
        { id: "m_2", title: "Mid-Semester Exam", scored: 22, max: 25 },
      ],
    },
    {
      id: "sub_cn",
      code: "CS302",
      name: "Computer Networks",
      credits: 4,
      tentativeTotalClasses: 40,
      targetGrade: "A",
      syllabus: [
        { id: "syl_cn1", topic: "OSI & TCP/IP Reference Models", done: true },
        { id: "syl_cn2", topic: "Data Link Layer & Framing", done: true },
        { id: "syl_cn3", topic: "IPv4 Subnetting & Routing (OSPF/BGP)", done: false },
        { id: "syl_cn4", topic: "TCP Congestion Control & Flow", done: false },
      ],
      marks: [
        { id: "m_cn1", title: "Quiz 1", scored: 11, max: 15 },
        { id: "m_cn2", title: "Mid-Semester Exam", scored: 19, max: 25 },
      ],
    },
    {
      id: "sub_dbms",
      code: "CS303",
      name: "Database Management Systems",
      credits: 3,
      tentativeTotalClasses: 36,
      targetGrade: "O",
      syllabus: [
        { id: "syl_db1", topic: "ER Modeling & Relational Algebra", done: true },
        { id: "syl_db2", topic: "SQL Queries & Normalization (BCNF)", done: true },
        { id: "syl_db3", topic: "Indexing, B+ Trees & Hashing", done: true },
        { id: "syl_db4", topic: "ACID Transactions & Concurrency Control", done: false },
      ],
      marks: [
        { id: "m_db1", title: "Mid-Semester Exam", scored: 24, max: 25 },
      ],
    },
    {
      id: "sub_mp",
      code: "EC304",
      name: "Microprocessors & Interfacing",
      credits: 3,
      tentativeTotalClasses: 34,
      targetGrade: "B+",
      syllabus: [
        { id: "syl_mp1", topic: "8086 Architecture & Pin Diagram", done: true },
        { id: "syl_mp2", topic: "Addressing Modes & Assembly Instructions", done: true },
        { id: "syl_mp3", topic: "8255 PPI & 8259 Interrupt Controller", done: false },
        { id: "syl_mp4", topic: "DMA Controller (8257) & Timers", done: false },
      ],
      marks: [
        { id: "m_mp1", title: "Quiz 1", scored: 9, max: 15 },
        { id: "m_mp2", title: "Mid-Semester Exam", scored: 17, max: 25 },
      ],
    },
    {
      id: "sub_se",
      code: "CS305",
      name: "Software Engineering",
      credits: 3,
      tentativeTotalClasses: 32,
      targetGrade: "A",
      syllabus: [
        { id: "syl_se1", topic: "SDLC Models & Agile Scrum", done: true },
        { id: "syl_se2", topic: "SRS Documentation & UML Diagrams", done: true },
        { id: "syl_se3", topic: "Software Testing & COCOMO Estimation", done: false },
      ],
      marks: [
        { id: "m_se1", title: "Mid-Semester Exam", scored: 21, max: 25 },
      ],
    },
    {
      id: "sub_lab",
      code: "CS306L",
      name: "OS & Networks Lab",
      credits: 2,
      tentativeTotalClasses: 18,
      targetGrade: "O",
      syllabus: [
        { id: "syl_l1", topic: "Linux System Calls & Fork/Exec", done: true },
        { id: "syl_l2", topic: "Socket Programming (TCP/UDP)", done: true },
        { id: "syl_l3", topic: "Wireshark Packet Capture Analysis", done: false },
      ],
      marks: [
        { id: "m_l1", title: "Lab Internal 1", scored: 19, max: 20 },
      ],
    },
  ];

  const timetable = [
    // Monday (1)
    { id: "tt_1", day: 1, subjectId: "sub_os", start: "09:00", end: "09:50", type: "Lecture", room: "LH-204" },
    { id: "tt_2", day: 1, subjectId: "sub_cn", start: "10:00", end: "10:50", type: "Lecture", room: "LH-204" },
    { id: "tt_3", day: 1, subjectId: "sub_dbms", start: "11:00", end: "11:50", type: "Lecture", room: "LH-201" },
    { id: "tt_4", day: 1, subjectId: "sub_lab", start: "14:00", end: "16:30", type: "Lab", room: "CS-Lab 3" },
    // Tuesday (2)
    { id: "tt_5", day: 2, subjectId: "sub_mp", start: "09:00", end: "09:50", type: "Lecture", room: "EC-102" },
    { id: "tt_6", day: 2, subjectId: "sub_os", start: "10:00", end: "10:50", type: "Lecture", room: "LH-204" },
    { id: "tt_7", day: 2, subjectId: "sub_se", start: "11:00", end: "11:50", type: "Lecture", room: "LH-205" },
    // Wednesday (3)
    { id: "tt_8", day: 3, subjectId: "sub_cn", start: "09:00", end: "09:50", type: "Lecture", room: "LH-204" },
    { id: "tt_9", day: 3, subjectId: "sub_dbms", start: "10:00", end: "10:50", type: "Lecture", room: "LH-201" },
    { id: "tt_10", day: 3, subjectId: "sub_mp", start: "11:00", end: "11:50", type: "Tutorial", room: "EC-105" },
    { id: "tt_11", day: 3, subjectId: "sub_os", start: "14:00", end: "14:50", type: "Tutorial", room: "LH-204" },
    // Thursday (4)
    { id: "tt_12", day: 4, subjectId: "sub_se", start: "09:00", end: "09:50", type: "Lecture", room: "LH-205" },
    { id: "tt_13", day: 4, subjectId: "sub_cn", start: "10:00", end: "10:50", type: "Lecture", room: "LH-204" },
    { id: "tt_14", day: 4, subjectId: "sub_mp", start: "11:00", end: "11:50", type: "Lecture", room: "EC-102" },
    { id: "tt_15", day: 4, subjectId: "sub_lab", start: "14:00", end: "16:30", type: "Lab", room: "CS-Lab 3" },
    // Friday (5)
    { id: "tt_16", day: 5, subjectId: "sub_os", start: "09:00", end: "09:50", type: "Lecture", room: "LH-204" },
    { id: "tt_17", day: 5, subjectId: "sub_dbms", start: "10:00", end: "10:50", type: "Lecture", room: "LH-201" },
    { id: "tt_18", day: 5, subjectId: "sub_se", start: "11:00", end: "11:50", type: "Lecture", room: "LH-205" },
    // Saturday (6)
    { id: "tt_19", day: 6, subjectId: "sub_cn", start: "09:30", end: "10:30", type: "Tutorial", room: "LH-204" },
    { id: "tt_20", day: 6, subjectId: "sub_mp", start: "10:40", end: "11:40", type: "Lecture", room: "EC-102" },
  ];

  // Seed realistic past overrides (cuts & holidays) so attendance stats look authentic immediately
  const overrides = {};
  let cursor = semStart;
  let mpCutCount = 0;
  let cnCutCount = 0;
  let osCutCount = 0;
  let holidaySeeded = false;

  while (cursor < today) {
    const dow = getDayOfWeek(cursor);
    const slots = timetable.filter((s) => s.day === dow);
    if (slots.length > 0) {
      const diff = daysBetween(semStart, cursor);
      // Seed one full holiday ~20 days into semester
      if (!holidaySeeded && diff >= 18) {
        overrides[cursor] = {};
        slots.forEach((s) => {
          overrides[cursor][s.id] = "off";
        });
        holidaySeeded = true;
      } else {
        slots.forEach((s) => {
          // Make EC304 hover right below/near 75% to demonstrate warning banners
          if (s.subjectId === "sub_mp" && mpCutCount < 5 && diff % 6 <= 1) {
            overrides[cursor] = { ...(overrides[cursor] || {}), [s.id]: "absent" };
            mpCutCount++;
          } else if (s.subjectId === "sub_cn" && cnCutCount < 3 && diff % 11 === 0) {
            overrides[cursor] = { ...(overrides[cursor] || {}), [s.id]: "absent" };
            cnCutCount++;
          } else if (s.subjectId === "sub_os" && osCutCount < 2 && diff % 14 === 0) {
            overrides[cursor] = { ...(overrides[cursor] || {}), [s.id]: "absent" };
            osCutCount++;
          }
        });
      }
    }
    cursor = addDays(cursor, 1);
  }

  const exams = [
    { id: "ex_1", title: "OS Quiz 2 (Virtual Memory)", subjectCode: "CS301", date: addDays(today, 4), type: "Quiz" },
    { id: "ex_2", title: "Microprocessors Lab Viva", subjectCode: "EC304", date: addDays(today, 11), type: "Viva" },
    { id: "ex_3", title: "Computer Networks End-Sem", subjectCode: "CS302", date: addDays(today, 26), type: "End-Sem" },
    { id: "ex_4", title: "DBMS Practical Evaluation", subjectCode: "CS303", date: addDays(today, 18), type: "Lab" },
  ];

  const tasks = [
    {
      id: "tsk_1",
      title: "Implement Banker's Algorithm in C++",
      subjectCode: "CS301",
      dueDate: addDays(today, 2),
      priority: "High",
      done: false,
    },
    {
      id: "tsk_2",
      title: "8086 Assembly Lab Record (Exp 4–6)",
      subjectCode: "EC304",
      dueDate: addDays(today, 3),
      priority: "High",
      done: false,
    },
    {
      id: "tsk_3",
      title: "Subnetting Problem Set #4",
      subjectCode: "CS302",
      dueDate: addDays(today, 6),
      priority: "Medium",
      done: false,
    },
    {
      id: "tsk_4",
      title: "Normalize Hospital Schema to BCNF",
      subjectCode: "CS303",
      dueDate: addDays(today, 8),
      priority: "Low",
      done: true,
    },
  ];

  return {
    profile: {
      handle: "ece_wolf",
      threshold: 75,
      localAdminPin: "1234",
      priorCredits: 78,
      priorCgpa: 8.42,
    },
    activeSemesterId: "sem_5",
    semesters: [
      {
        id: "sem_5",
        name: "Semester 5 (Autumn)",
        startDate: semStart,
        endDate: semEnd,
        subjects,
        timetable,
        overrides,
        exams,
        tasks,
      },
    ],
  };
}

function createSeedResources() {
  return [
    {
      id: "res_1",
      title: "CS301 Operating Systems — End-Sem PYQ (2024)",
      subject: "CS301",
      semester: "Semester 5",
      category: "PYQ Papers",
      notes:
        "Q1. Compare SJF, SRTF, and Round Robin scheduling with Gantt charts.\nQ2. Explain Belady's Anomaly with FIFO page replacement on reference string 1,2,3,4,1,2,5,1,2,3,4,5.\nQ3. Derive effective access time (EAT) for a 2-level page table with 92% TLB hit ratio.\nQ4. Solve the Dining Philosophers deadlock using monitors.",
      file_path: "",
      file_url: "",
      file_name: "CS301_EndSem_2024.txt",
      file_size: 4820,
      created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
    {
      id: "res_2",
      title: "CS302 Computer Networks — Subnetting & TCP Formula Sheet",
      subject: "CS302",
      semester: "Semester 5",
      category: "Formula Sheets",
      notes:
        "• Efficiency (Stop & Wait) = 1 / (1 + 2a), where a = Tp / Tt\n• Optimal Window Size (Go-Back-N) = 1 + 2a\n• Usable Hosts per Subnet = 2^(32 - CIDR) - 2\n• Shannon Capacity: C = B * log2(1 + S/N)\n• Nyquist Bit Rate: 2 * B * log2(L)",
      file_path: "",
      file_url: "",
      file_name: "CS302_Formulas.txt",
      file_size: 2150,
      created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: "res_3",
      title: "EC304 8086 Microprocessor — Interrupts & 8255 PPI Notes",
      subject: "EC304",
      semester: "Semester 5",
      category: "Lecture Notes",
      notes:
        "8255 Programmable Peripheral Interface (PPI):\n- 24 I/O pins grouped into Port A (8), Port B (8), Port C (Upper 4 + Lower 4).\n- Mode 0: Simple I/O without handshaking.\n- Mode 1: Strobed I/O with handshaking via Port C.\n- Mode 2: Bidirectional Bus (Port A only).\n- BSR Mode (D7 = 0) sets/resets individual bits of Port C.",
      file_path: "",
      file_url: "",
      file_name: "EC304_8255_Notes.txt",
      file_size: 6340,
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: "res_4",
      title: "CS306L Socket Programming Lab Manual",
      subject: "CS306L",
      semester: "Semester 5",
      category: "Lab Manuals",
      notes:
        "Experiment 4: Concurrent TCP Echo Server in C\n1. socket(AF_INET, SOCK_STREAM, 0)\n2. bind() to INADDR_ANY and port 8080\n3. listen(fd, 5)\n4. accept() loop with fork() for multi-client handling\n5. Verify packet handshake using Wireshark loopback capture.",
      file_path: "",
      file_url: "",
      file_name: "CS306L_Sockets_Manual.txt",
      file_size: 3910,
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
  ];
}

function createSeedSponsors() {
  return [
    {
      id: "sp_1",
      name: "BitStack Student Cloud",
      tagline: "Free Linux sandboxes, PostgreSQL instances & $100 student credits — no credit card required.",
      link_url: "https://github.com/education",
      image_url: "",
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ];
}

// ============================================================================
// 5. DEFAULT-PRESENT ("CUT ATTENDANCE") ENGINE
// ============================================================================
function getEffectiveStatus(dateStr, slotId, overrides) {
  return overrides?.[dateStr]?.[slotId] || "present";
}

function computeAttendanceStats(semester, threshold) {
  const today = formatDateKey(new Date());
  const effectiveEnd = semester.endDate && semester.endDate < today ? semester.endDate : today;
  const start = semester.startDate || today;

  const subjectMap = {};
  semester.subjects.forEach((sub) => {
    subjectMap[sub.id] = {
      subject: sub,
      present: 0,
      absent: 0,
      off: 0,
      held: 0,
      lecturePresent: 0,
      lectureHeld: 0,
      labPresent: 0,
      labHeld: 0,
      events: [],
    };
  });

  const dailySummary = {}; // dateStr -> { present, absent, off, total, items: [] }

  if (start <= effectiveEnd) {
    let cursor = start;
    let safety = 0;
    while (cursor <= effectiveEnd && safety < 400) {
      safety++;
      const dow = getDayOfWeek(cursor);
      const daySlots = semester.timetable
        .filter((s) => s.day === dow)
        .sort((a, b) => a.start.localeCompare(b.start));

      if (daySlots.length > 0) {
        const dayObj = { present: 0, absent: 0, off: 0, total: daySlots.length, items: [] };
        daySlots.forEach((slot) => {
          const rec = subjectMap[slot.subjectId];
          const status = getEffectiveStatus(cursor, slot.id, semester.overrides);
          dayObj[status] = (dayObj[status] || 0) + 1;
          dayObj.items.push({ date: cursor, slot, status });

          if (rec) {
            if (status === "present") {
              rec.present++;
              rec.held++;
              if (slot.type === "Lab") {
                rec.labPresent++;
                rec.labHeld++;
              } else {
                rec.lecturePresent++;
                rec.lectureHeld++;
              }
            } else if (status === "absent") {
              rec.absent++;
              rec.held++;
              if (slot.type === "Lab") {
                rec.labHeld++;
              } else {
                rec.lectureHeld++;
              }
            } else {
              rec.off++;
            }

            if (status !== "off") {
              const cumPct = rec.held > 0 ? (rec.present / rec.held) * 100 : 100;
              rec.events.push({
                date: cursor,
                slot,
                status,
                cumulativePct: Number(cumPct.toFixed(1)),
              });
            }
          }
        });
        dailySummary[cursor] = dayObj;
      }
      cursor = addDays(cursor, 1);
    }
  }

  let overallPresent = 0;
  let overallHeld = 0;
  let totalRemainingSemesterLeaves = 0;
  let totalSafeBunksNow = 0;

  const bySubject = {};
  semester.subjects.forEach((sub) => {
    const r = subjectMap[sub.id];
    const pct = r.held > 0 ? (r.present / r.held) * 100 : 100;
    const safeBunksNow =
      r.held > 0 ? Math.max(0, Math.floor((r.present * 100) / threshold - r.held)) : 0;
    const classesNeededNow =
      pct < threshold && threshold < 100
        ? Math.max(0, Math.ceil((threshold * r.held - 100 * r.present) / (100 - threshold)))
        : 0;

    const tentativeTotal = Math.max(1, Number(sub.tentativeTotalClasses) || Math.max(r.held, 30));
    const minPresentNeeded = Math.ceil((threshold / 100) * tentativeTotal);
    const maxAllowedLeaves = Math.max(0, tentativeTotal - minPresentNeeded);
    const remainingSemesterLeaves = maxAllowedLeaves - r.absent;
    const remainingClassesToBeHeld = Math.max(0, tentativeTotal - r.held);

    overallPresent += r.present;
    overallHeld += r.held;
    totalRemainingSemesterLeaves += Math.max(0, remainingSemesterLeaves);
    totalSafeBunksNow += safeBunksNow;

    bySubject[sub.id] = {
      ...r,
      pct,
      safeBunksNow,
      classesNeededNow,
      tentativeTotal,
      minPresentNeeded,
      maxAllowedLeaves,
      remainingSemesterLeaves,
      remainingClassesToBeHeld,
      isBelowThreshold: r.held > 0 && pct < threshold,
      isZeroSafeBunks: r.held > 0 && safeBunksNow === 0,
    };
  });

  const overallPct = overallHeld > 0 ? (overallPresent / overallHeld) * 100 : 100;
  const atRiskSubjects = semester.subjects
    .map((s) => bySubject[s.id])
    .filter((st) => st.isBelowThreshold || st.isZeroSafeBunks);

  return {
    today,
    overallPresent,
    overallHeld,
    overallPct,
    totalRemainingSemesterLeaves,
    totalSafeBunksNow,
    bySubject,
    dailySummary,
    atRiskSubjects,
  };
}

// ============================================================================
// 6. SQL SETUP GUIDE FOR SUPABASE ADMIN PANEL
// ============================================================================
const SUPABASE_SQL_SETUP = `-- BITMate Supabase Schema & Row-Level Security Setup
-- Run this in your Supabase SQL Editor

-- 1. Student Workspaces (Cross-device sync for User ID + PIN accounts)
create table if not exists public.student_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  workspace_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.student_workspaces enable row level security;

create policy "Students manage own workspace"
  on public.student_workspaces
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. PYQs & Notes Resources Table
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text not null,
  semester text not null,
  category text not null,
  notes text default '',
  file_path text default '',
  file_url text default '',
  file_name text default '',
  file_size bigint default 0,
  created_at timestamptz not null default now()
);

alter table public.resources enable row level security;

create policy "Anyone can read resources"
  on public.resources for select using (true);

-- Replace YOUR_ADMIN_UID_HERE with your Supabase Auth Admin User UUID
create policy "Admin manages resources"
  on public.resources for all
  using (auth.uid() = 'YOUR_ADMIN_UID_HERE'::uuid)
  with check (auth.uid() = 'YOUR_ADMIN_UID_HERE'::uuid);

-- 3. Sponsors & Banners Table
create table if not exists public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tagline text not null,
  link_url text default '',
  image_url text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.sponsors enable row level security;

create policy "Anyone can read sponsors"
  on public.sponsors for select using (true);

create policy "Admin manages sponsors"
  on public.sponsors for all
  using (auth.uid() = 'YOUR_ADMIN_UID_HERE'::uuid)
  with check (auth.uid() = 'YOUR_ADMIN_UID_HERE'::uuid);

-- 4. Public Storage Bucket for PYQ PDFs & Notes
insert into storage.buckets (id, name, public)
values ('pyq-notes', 'pyq-notes', true)
on conflict (id) do nothing;

create policy "Public read pyq-notes"
  on storage.objects for select
  using (bucket_id = 'pyq-notes');

create policy "Admin upload/delete pyq-notes"
  on storage.objects for all
  using (bucket_id = 'pyq-notes' and auth.uid() = 'YOUR_ADMIN_UID_HERE'::uuid)
  with check (bucket_id = 'pyq-notes' and auth.uid() = 'YOUR_ADMIN_UID_HERE'::uuid);
`;

// ============================================================================
// 7. REUSABLE UI COMPONENTS
// ============================================================================
function StatusPill({ status, onClick, active = false, compact = false }) {
  const styles = {
    present: active
      ? "bg-neutral-900 text-white border-neutral-900"
      : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50",
    absent: active
      ? "bg-red-600 text-white border-red-600"
      : "bg-white text-neutral-600 border-neutral-200 hover:bg-red-50 hover:text-red-700",
    off: active
      ? "bg-neutral-500 text-white border-neutral-500"
      : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100",
  };
  const labels = { present: "Present", absent: "Cut", off: "Off" };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`border rounded-md font-medium transition-colors ${
        compact ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-xs"
      } ${styles[status]}`}
    >
      {labels[status]}
    </button>
  );
}

function SponsorCard({ sponsor }) {
  if (!sponsor) return null;
  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        {sponsor.image_url ? (
          <img
            src={sponsor.image_url}
            alt={sponsor.name}
            className="w-10 h-10 rounded-lg object-cover border border-neutral-200 grayscale shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-neutral-700" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200">
              Sponsored
            </span>
            <p className="text-sm font-semibold text-neutral-900 truncate">{sponsor.name}</p>
          </div>
          <p className="text-xs text-neutral-600 mt-0.5 line-clamp-1">{sponsor.tagline}</p>
        </div>
      </div>
      {sponsor.link_url && (
        <a
          href={sponsor.link_url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors"
        >
          Visit <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </div>
  );
}

function AttendanceTrendChart({ events, threshold }) {
  const width = 640;
  const height = 210;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  if (!events || events.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-lg bg-neutral-50/60">
        No held classes recorded yet to plot attendance trend.
      </div>
    );
  }

  const xScale = (i) =>
    events.length === 1 ? padL + innerW / 2 : padL + (i / (events.length - 1)) * innerW;
  const yScale = (pct) => padT + innerH - (Math.max(0, Math.min(100, pct)) / 100) * innerH;

  const pathD = events
    .map((e, i) => `${i === 0 ? "M" : "L"} ${xScale(i).toFixed(1)} ${yScale(e.cumulativePct).toFixed(1)}`)
    .join(" ");

  const areaD = `${pathD} L ${xScale(events.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xScale(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
  const threshY = yScale(threshold);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[320px]">
        {/* Horizontal grid lines */}
        {[0, 25, 50, 75, 100].map((val) => {
          const y = yScale(val);
          return (
            <g key={val}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#eaecf0" strokeWidth="1" />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#6b7280"
                fontFamily="JetBrains Mono, monospace"
              >
                {val}%
              </text>
            </g>
          );
        })}

        {/* Threshold dashed reference line */}
        <line
          x1={padL}
          y1={threshY}
          x2={width - padR}
          y2={threshY}
          stroke="#525252"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />
        <text
          x={width - padR}
          y={threshY - 5}
          textAnchor="end"
          fontSize="9.5"
          fill="#404040"
          fontFamily="JetBrains Mono, monospace"
        >
          Target {threshold}%
        </text>

        {/* Subtle monochrome fill */}
        <path d={areaD} fill="#111827" fillOpacity="0.04" />

        {/* Trend line */}
        <path
          d={pathD}
          fill="none"
          stroke="#111827"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data points — highlight absent (cut) markers */}
        {events.map((e, i) => {
          const cx = xScale(i);
          const cy = yScale(e.cumulativePct);
          const isAbsent = e.status === "absent";
          return (
            <g key={`${e.date}-${e.slot.id}-${i}`}>
              <circle
                cx={cx}
                cy={cy}
                r={isAbsent ? 4.2 : 2.2}
                fill={isAbsent ? "#dc2626" : "#111827"}
                stroke="#ffffff"
                strokeWidth={isAbsent ? 1.5 : 0.8}
              >
                <title>
                  {`${e.date} • ${e.slot.type} • ${e.status.toUpperCase()} (${e.cumulativePct}%)`}
                </title>
              </circle>
            </g>
          );
        })}

        {/* X-axis start & end dates */}
        <text
          x={padL}
          y={height - 6}
          textAnchor="start"
          fontSize="10"
          fill="#6b7280"
          fontFamily="JetBrains Mono, monospace"
        >
          {events[0].date}
        </text>
        <text
          x={width - padR}
          y={height - 6}
          textAnchor="end"
          fontSize="10"
          fill="#6b7280"
          fontFamily="JetBrains Mono, monospace"
        >
          {events[events.length - 1].date}
        </text>
      </svg>
    </div>
  );
}

// ============================================================================
// 8. MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // ---- Runtime Supabase Config ----
  const [supabaseCfg, setSupabaseCfg] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SUPABASE_CFG_KEY) || "null");
      return {
        url: saved?.url || DEFAULT_SUPABASE_URL,
        anonKey: saved?.anonKey || DEFAULT_SUPABASE_ANON_KEY,
      };
    } catch {
      return { url: DEFAULT_SUPABASE_URL, anonKey: DEFAULT_SUPABASE_ANON_KEY };
    }
  });

  const sb = useMemo(
    () => createSupabaseAdapter(supabaseCfg.url, supabaseCfg.anonKey),
    [supabaseCfg.url, supabaseCfg.anonKey]
  );

  // ---- Workspace State (Persisted to localStorage + Synced to Supabase) ----
  const [workspace, setWorkspace] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.semesters) && parsed.semesters.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback to seed
    }
    return createSeedWorkspace();
  });

  // ---- Resources & Sponsors State (Cloud + Offline Fallback) ----
  const [resources, setResources] = useState(() => {
    try {
      const saved = localStorage.getItem(RESOURCES_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return createSeedResources();
  });

  const [sponsors, setSponsors] = useState(() => {
    try {
      const saved = localStorage.getItem(SPONSORS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return createSeedSponsors();
  });

  // ---- Student Auth Session ----
  const [authSession, setAuthSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    } catch {
      return null;
    }
  });

  const [syncStatus, setSyncStatus] = useState("idle"); // idle | syncing | synced | offline | error

  // ---- Navigation & Modals ----
  const [activeTab, setActiveTab] = useState("dashboard");
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [pyqSubjectFilter, setPyqSubjectFilter] = useState("All");
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showCutDateModal, setShowCutDateModal] = useState(false);
  const [cutModalDate, setCutModalDate] = useState(() => formatDateKey(new Date()));
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [previewResource, setPreviewResource] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [toasts, setToasts] = useState([]);

  // ---- PWA Install Banner State ----
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [pwaDismissed, setPwaDismissed] = useState(() => {
    try {
      return localStorage.getItem(PWA_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  // ---- Toast Helper ----
  const pushToast = useCallback((message, tone = "neutral") => {
    const id = uid("toast");
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // ---- Persist Local State ----
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {}
  }, [workspace]);

  useEffect(() => {
    try {
      localStorage.setItem(RESOURCES_KEY, JSON.stringify(resources));
    } catch {}
  }, [resources]);

  useEffect(() => {
    try {
      localStorage.setItem(SPONSORS_KEY, JSON.stringify(sponsors));
    } catch {}
  }, [sponsors]);

  useEffect(() => {
    try {
      if (authSession) localStorage.setItem(AUTH_KEY, JSON.stringify(authSession));
      else localStorage.removeItem(AUTH_KEY);
    } catch {}
  }, [authSession]);

  useEffect(() => {
    try {
      localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(supabaseCfg));
    } catch {}
  }, [supabaseCfg]);

  // ---- PWA beforeinstallprompt listener ----
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  // ---- Fetch Cloud Resources & Sponsors when Supabase is configured ----
  const refreshCloudPublicData = useCallback(async () => {
    if (!sb.isConfigured) return;
    try {
      const [cloudRes, cloudSp] = await Promise.all([
        sb.fetchResources().catch(() => null),
        sb.fetchSponsors().catch(() => null),
      ]);
      if (Array.isArray(cloudRes)) setResources(cloudRes);
      if (Array.isArray(cloudSp)) setSponsors(cloudSp);
    } catch {
      // Keep local fallback
    }
  }, [sb]);

  useEffect(() => {
    refreshCloudPublicData();
  }, [refreshCloudPublicData]);

  // ---- Auto-sync Student Workspace to Supabase when logged in ----
  const syncTimerRef = useRef(null);
  useEffect(() => {
    if (!sb.isConfigured || !authSession?.accessToken || !authSession?.userId) {
      setSyncStatus(sb.isConfigured ? "idle" : "offline");
      return;
    }
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      setSyncStatus("syncing");
      try {
        await sb.upsertWorkspace(
          authSession.userId,
          authSession.username,
          workspace,
          authSession.accessToken
        );
        setSyncStatus("synced");
      } catch {
        setSyncStatus("error");
      }
    }, 900);
    return () => clearTimeout(syncTimerRef.current);
  }, [workspace, sb, authSession]);

  // ---- Active Semester & Derived Attendance Stats ----
  const activeSemester = useMemo(() => {
    return (
      workspace.semesters.find((s) => s.id === workspace.activeSemesterId) ||
      workspace.semesters[0]
    );
  }, [workspace]);

  const stats = useMemo(
    () => computeAttendanceStats(activeSemester, workspace.profile.threshold || 75),
    [activeSemester, workspace.profile.threshold]
  );

  const activeSponsor = useMemo(
    () => sponsors.find((sp) => sp.is_active) || null,
    [sponsors]
  );

  // ---- Workspace Mutators ----
  const updateActiveSemester = useCallback((updater) => {
    setWorkspace((prev) => ({
      ...prev,
      semesters: prev.semesters.map((sem) =>
        sem.id === prev.activeSemesterId ? updater(sem) : sem
      ),
    }));
  }, []);

  const setAttendanceOverride = useCallback(
    (dateStr, slotId, status) => {
      updateActiveSemester((sem) => {
        const nextOverrides = { ...(sem.overrides || {}) };
        const dayMap = { ...(nextOverrides[dateStr] || {}) };
        if (status === "present") {
          delete dayMap[slotId];
        } else {
          dayMap[slotId] = status;
        }
        if (Object.keys(dayMap).length === 0) delete nextOverrides[dateStr];
        else nextOverrides[dateStr] = dayMap;
        return { ...sem, overrides: nextOverrides };
      });
    },
    [updateActiveSemester]
  );

  const setWholeDayStatus = useCallback(
    (dateStr, status) => {
      const dow = getDayOfWeek(dateStr);
      const slots = activeSemester.timetable.filter((s) => s.day === dow);
      updateActiveSemester((sem) => {
        const nextOverrides = { ...(sem.overrides || {}) };
        if (status === "present") {
          delete nextOverrides[dateStr];
        } else {
          const dayMap = {};
          slots.forEach((s) => {
            dayMap[s.id] = status;
          });
          nextOverrides[dateStr] = dayMap;
        }
        return { ...sem, overrides: nextOverrides };
      });
      pushToast(
        `Marked ${formatReadableDate(dateStr)} as ${
          status === "present" ? "All Present" : status === "absent" ? "Full Cut Day" : "Holiday / Off"
        }`
      );
    },
    [activeSemester.timetable, updateActiveSemester, pushToast]
  );

  const updateSubjectField = useCallback(
    (subjectId, patch) => {
      updateActiveSemester((sem) => ({
        ...sem,
        subjects: sem.subjects.map((s) => (s.id === subjectId ? { ...s, ...patch } : s)),
      }));
    },
    [updateActiveSemester]
  );

  const openSubjectDetail = (subjectId) => {
    setSelectedSubjectId(subjectId);
    setActiveTab("subject-detail");
  };

  const openPyqsForSubject = (subjectCode) => {
    setPyqSubjectFilter(subjectCode || "All");
    setActiveTab("pyqs");
  };

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setPwaDismissed(true);
        localStorage.setItem(PWA_DISMISSED_KEY, "1");
      }
      setDeferredPrompt(null);
    } else {
      pushToast("Use your browser menu → 'Add to Home Screen' to install BITMate.");
    }
  };

  const dismissPwaBanner = () => {
    setPwaDismissed(true);
    try {
      localStorage.setItem(PWA_DISMISSED_KEY, "1");
    } catch {}
  };

  // ---- Navigation Items ----
  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: Home },
    { id: "schedule", label: "Schedule", icon: Calendar },
    { id: "simulator", label: "Bunk Sim", icon: Sliders },
    { id: "academics", label: "Academics", icon: CheckSquare },
    { id: "pyqs", label: "PYQs & Notes", icon: FileText },
    { id: "profile", label: "Profile & Data", icon: User },
  ];

  // ==========================================================================
  // RENDER
  // ==========================================================================
  return (
    <div className="min-h-screen bg-[#f8f9fa] text-neutral-900 font-sans antialiased selection:bg-neutral-900 selection:text-white">
      {/* Crisp Typography & Tabular Nums CSS */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
        body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; background: #f8f9fa; }
        .font-mono, .tabular-nums { font-variant-numeric: tabular-nums; }
        .font-mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace; }
      `}</style>

      <div className="flex min-h-screen">
        {/* ================= DESKTOP SIDEBAR ================= */}
        <aside className="hidden md:flex md:flex-col w-64 bg-white border-r border-neutral-200 fixed inset-y-0 left-0 z-30">
          <div className="px-5 py-5 border-b border-neutral-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center font-mono font-bold text-xs tracking-tighter">
                BM
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-neutral-900 leading-none">
                  BITMate
                </h1>
                <p className="text-[11px] text-neutral-500 mt-1 truncate max-w-[130px]">
                  {activeSemester.name}
                </p>
              </div>
            </div>
            <span
              title={
                syncStatus === "synced"
                  ? "Cloud synced"
                  : sb.isConfigured
                  ? "Cloud ready"
                  : "Offline mode"
              }
              className="text-neutral-400"
            >
              {syncStatus === "synced" || syncStatus === "syncing" ? (
                <Cloud className="w-4 h-4 text-neutral-800" />
              ) : (
                <CloudOff className="w-4 h-4" />
              )}
            </span>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id ||
                (activeTab === "subject-detail" && item.id === "dashboard");
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-neutral-900 text-white"
                      : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="pt-4 mt-4 border-t border-neutral-200 space-y-1">
              <button
                onClick={() => {
                  setCutModalDate(formatDateKey(new Date()));
                  setShowCutDateModal(true);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-neutral-700 hover:bg-neutral-100 transition-colors"
              >
                <Scissors className="w-4 h-4 shrink-0" />
                <span>Cut Any Date</span>
              </button>
              <button
                onClick={() => setShowAdminModal(true)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Admin Backend</span>
              </button>
            </div>
          </nav>

          {/* Student Account Footer */}
          <div className="p-3 border-t border-neutral-200">
            <button
              onClick={() => setShowAuthModal(true)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 transition-colors text-left"
            >
              <div className="min-w-0">
                <p className="text-xs font-mono font-semibold text-neutral-900 truncate">
                  @{authSession?.username || workspace.profile.handle || "guest"}
                </p>
                <p className="text-[11px] text-neutral-500">
                  {authSession ? "Cloud Sync Active" : "Local Device Only"}
                </p>
              </div>
              {authSession ? (
                <Cloud className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              )}
            </button>
          </div>
        </aside>

        {/* ================= MAIN CONTENT WRAPPER ================= */}
        <div className="flex-1 flex flex-col md:pl-64 min-w-0 pb-20 md:pb-8">
          {/* MOBILE TOP HEADER BAR */}
          <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-neutral-200 px-4 h-14 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-neutral-900 text-white flex items-center justify-center font-mono font-bold text-[11px]">
                BM
              </div>
              <div>
                <span className="text-sm font-bold tracking-tight block leading-none">BITMate</span>
                <span className="text-[10px] text-neutral-500 font-mono">
                  @{authSession?.username || workspace.profile.handle}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setCutModalDate(formatDateKey(new Date()));
                  setShowCutDateModal(true);
                }}
                className="p-2 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100"
                title="Cut Any Date"
              >
                <Scissors className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowAdminModal(true)}
                className="p-2 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100"
                title="Admin Backend"
              >
                <Shield className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowAuthModal(true)}
                className="p-2 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100"
                title="Student Login / Sync"
              >
                {authSession ? <Cloud className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* DISMISSIBLE PWA INSTALL BANNER */}
          {!pwaDismissed && (
            <div className="bg-white border-b border-neutral-200 px-4 md:px-8 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="w-4 h-4 text-neutral-700 shrink-0" />
                <p className="text-xs text-neutral-700 truncate">
                  Install <span className="font-semibold text-neutral-900">BITMate</span> to your
                  Home Screen for instant offline attendance logging.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleInstallPwa}
                  className="px-2.5 py-1 rounded-md bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                >
                  Add to Home
                </button>
                <button
                  onClick={dismissPwaBanner}
                  className="p-1 rounded-md text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100"
                  aria-label="Dismiss install banner"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* PAGE CONTENT */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 py-6">
            {activeTab === "dashboard" && (
              <DashboardView
                semester={activeSemester}
                stats={stats}
                threshold={workspace.profile.threshold}
                sponsor={activeSponsor}
                onToggleStatus={setAttendanceOverride}
                onOpenSubject={openSubjectDetail}
                onOpenCutModal={() => {
                  setCutModalDate(formatDateKey(new Date()));
                  setShowCutDateModal(true);
                }}
                onOpenPyqs={() => openPyqsForSubject("All")}
                onOpenAcademics={() => setActiveTab("academics")}
              />
            )}

            {activeTab === "schedule" && (
              <ScheduleView
                semester={activeSemester}
                stats={stats}
                onToggleStatus={setAttendanceOverride}
                onSetWholeDay={setWholeDayStatus}
                onUpdateSemester={updateActiveSemester}
                pushToast={pushToast}
              />
            )}

            {activeTab === "simulator" && (
              <SimulatorView
                semester={activeSemester}
                stats={stats}
                threshold={workspace.profile.threshold}
                onUpdateTentative={(subId, val) =>
                  updateSubjectField(subId, { tentativeTotalClasses: val })
                }
              />
            )}

            {activeTab === "subject-detail" && selectedSubjectId && (
              <SubjectDetailView
                semester={activeSemester}
                subjectId={selectedSubjectId}
                stats={stats}
                threshold={workspace.profile.threshold}
                onBack={() => setActiveTab("dashboard")}
                onUpdateSubject={updateSubjectField}
                onOpenPyqs={openPyqsForSubject}
                pushToast={pushToast}
              />
            )}

            {activeTab === "academics" && (
              <AcademicsView
                semester={activeSemester}
                profile={workspace.profile}
                onUpdateSemester={updateActiveSemester}
                onUpdateProfile={(patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    profile: { ...prev.profile, ...patch },
                  }))
                }
                pushToast={pushToast}
              />
            )}

            {activeTab === "pyqs" && (
              <PyqsView
                resources={resources}
                subjects={activeSemester.subjects}
                sponsor={activeSponsor}
                initialSubject={pyqSubjectFilter}
                onPreview={(res) => setPreviewResource(res)}
                onOpenAdmin={() => setShowAdminModal(true)}
              />
            )}

            {activeTab === "profile" && (
              <ProfileView
                workspace={workspace}
                activeSemester={activeSemester}
                stats={stats}
                authSession={authSession}
                sb={sb}
                onUpdateWorkspace={setWorkspace}
                onUpdateSemester={updateActiveSemester}
                onOpenAuth={() => setShowAuthModal(true)}
                onOpenAdmin={() => setShowAdminModal(true)}
                onRequestConfirm={setConfirmState}
                pushToast={pushToast}
              />
            )}
          </main>
        </div>

        {/* ================= MOBILE BOTTOM NAVIGATION BAR ================= */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-neutral-200 px-1 py-1.5 grid grid-cols-6 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeTab === item.id ||
              (activeTab === "subject-detail" && item.id === "dashboard");
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1 rounded-lg transition-colors ${
                  isActive ? "text-neutral-900 font-semibold" : "text-neutral-500"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "stroke-[2.25]" : ""}`} />
                <span className="text-[10px] mt-0.5 truncate max-w-full px-0.5">
                  {item.label.split(" ")[0]}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ================= MODALS ================= */}
      {showAuthModal && (
        <StudentAuthModal
          sb={sb}
          authSession={authSession}
          workspace={workspace}
          onClose={() => setShowAuthModal(false)}
          onSuccess={(session, pulledWorkspace) => {
            setAuthSession(session);
            if (pulledWorkspace && Array.isArray(pulledWorkspace.semesters)) {
              setWorkspace(pulledWorkspace);
              pushToast(`Signed in as @${session.username} — workspace synced.`);
            } else {
              setWorkspace((prev) => ({
                ...prev,
                profile: { ...prev.profile, handle: session.username },
              }));
              pushToast(`Signed in as @${session.username}.`);
            }
            setShowAuthModal(false);
          }}
          onSignOut={async () => {
            if (authSession?.accessToken) await sb.signOut(authSession.accessToken);
            setAuthSession(null);
            pushToast("Signed out. Continuing offline on this device.");
            setShowAuthModal(false);
          }}
          pushToast={pushToast}
        />
      )}

      {showCutDateModal && (
        <CutAnyDateModal
          date={cutModalDate}
          onChangeDate={setCutModalDate}
          semester={activeSemester}
          onToggleStatus={setAttendanceOverride}
          onSetWholeDay={setWholeDayStatus}
          onClose={() => setShowCutDateModal(false)}
        />
      )}

      {showAdminModal && (
        <AdminBackendModal
          sb={sb}
          supabaseCfg={supabaseCfg}
          onSaveSupabaseCfg={(cfg) => {
            setSupabaseCfg(cfg);
            pushToast("Supabase configuration updated.");
          }}
          localPin={workspace.profile.localAdminPin || "1234"}
          resources={resources}
          setResources={setResources}
          sponsors={sponsors}
          setSponsors={setSponsors}
          subjects={activeSemester.subjects}
          onRefreshCloud={refreshCloudPublicData}
          onClose={() => setShowAdminModal(false)}
          pushToast={pushToast}
        />
      )}

      {previewResource && (
        <ResourcePreviewModal
          resource={previewResource}
          onClose={() => setPreviewResource(null)}
        />
      )}

      {confirmState && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 rounded-xl max-w-sm w-full p-5 shadow-lg">
            <h3 className="text-sm font-semibold text-neutral-900">{confirmState.title}</h3>
            <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">
              {confirmState.message}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmState(null)}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  confirmState.onConfirm?.();
                  setConfirmState(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
              >
                {confirmState.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST STACK */}
      <div className="fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-3.5 py-2.5 rounded-lg border shadow-sm text-xs font-medium flex items-center gap-2 ${
              t.tone === "error"
                ? "bg-red-50 border-red-200 text-red-800"
                : "bg-neutral-900 border-neutral-800 text-white"
            }`}
          >
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 9. DASHBOARD VIEW
// ============================================================================
function DashboardView({
  semester,
  stats,
  threshold,
  sponsor,
  onToggleStatus,
  onOpenSubject,
  onOpenCutModal,
  onOpenPyqs,
  onOpenAcademics,
}) {
  const todayDow = getDayOfWeek(stats.today);
  const todaySlots = useMemo(
    () =>
      semester.timetable
        .filter((s) => s.day === todayDow)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [semester.timetable, todayDow]
  );

  const nextExam = useMemo(() => {
    const upcoming = [...semester.exams]
      .filter((e) => e.date >= stats.today)
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0] || null;
  }, [semester.exams, stats.today]);

  const highPriorityPending = useMemo(
    () => semester.tasks.filter((t) => !t.done && t.priority === "High").length,
    [semester.tasks]
  );

  const totalPendingTasks = useMemo(
    () => semester.tasks.filter((t) => !t.done).length,
    [semester.tasks]
  );

  const subjectLookup = useMemo(() => {
    const m = {};
    semester.subjects.forEach((s) => (m[s.id] = s));
    return m;
  }, [semester.subjects]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Dashboard</h2>
          <p className="text-xs text-neutral-500 mt-0.5 font-mono">
            {formatReadableDate(stats.today)} • Default-Present Engine Active
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenCutModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 transition-colors"
          >
            <Scissors className="w-3.5 h-3.5" />
            Cut Any Date
          </button>
          <button
            onClick={onOpenPyqs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-neutral-200 text-neutral-800 text-xs font-medium hover:bg-neutral-50 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            PYQs & Notes
          </button>
        </div>
      </div>

      {/* Low Attendance / Zero Bunk Warning Banners */}
      {stats.atRiskSubjects.length > 0 && (
        <div className="bg-red-50/70 border border-red-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-red-800 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Attendance Alert ({stats.atRiskSubjects.length} subject{stats.atRiskSubjects.length > 1 ? "s" : ""} need attention)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.atRiskSubjects.map((st) => (
              <button
                key={st.subject.id}
                onClick={() => onOpenSubject(st.subject.id)}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white border border-red-200 text-xs text-red-900 hover:bg-red-50 transition-colors"
              >
                <span className="font-mono font-semibold">{st.subject.code}</span>
                <span className="font-mono tabular-nums">{st.pct.toFixed(1)}%</span>
                <span className="text-red-600">
                  {st.isBelowThreshold
                    ? `Need ${st.classesNeededNow} class${st.classesNeededNow === 1 ? "" : "es"}`
                    : "0 safe bunks left"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-xs text-neutral-500 font-medium">Overall Attendance</p>
          <p className="text-2xl font-mono font-semibold tabular-nums mt-1.5 text-neutral-900">
            {stats.overallPct.toFixed(1)}%
          </p>
          <p className="text-[11px] text-neutral-500 font-mono tabular-nums mt-1">
            {stats.overallPresent} / {stats.overallHeld} held • Target {threshold}%
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-xs text-neutral-500 font-medium">Leaves Left</p>
          <p className="text-2xl font-mono font-semibold tabular-nums mt-1.5 text-neutral-900">
            {stats.totalRemainingSemesterLeaves}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono tabular-nums mt-1">
            Sem Plan • {stats.totalSafeBunksNow} safe bunks now
          </p>
        </div>

        <button
          onClick={onOpenAcademics}
          className="bg-white border border-neutral-200 rounded-xl p-4 text-left hover:border-neutral-300 transition-colors"
        >
          <p className="text-xs text-neutral-500 font-medium">Next Upcoming Exam</p>
          {nextExam ? (
            <>
              <p className="text-2xl font-mono font-semibold tabular-nums mt-1.5 text-neutral-900">
                T-{daysBetween(stats.today, nextExam.date)}d
              </p>
              <p className="text-[11px] text-neutral-500 truncate mt-1">
                {nextExam.subjectCode} • {nextExam.title}
              </p>
            </>
          ) : (
            <>
              <p className="text-2xl font-mono font-semibold mt-1.5 text-neutral-400">—</p>
              <p className="text-[11px] text-neutral-500 mt-1">No exams scheduled</p>
            </>
          )}
        </button>

        <button
          onClick={onOpenAcademics}
          className="bg-white border border-neutral-200 rounded-xl p-4 text-left hover:border-neutral-300 transition-colors"
        >
          <p className="text-xs text-neutral-500 font-medium">High-Priority Tasks</p>
          <p className="text-2xl font-mono font-semibold tabular-nums mt-1.5 text-neutral-900">
            {highPriorityPending}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono tabular-nums mt-1">
            {totalPendingTasks} total pending
          </p>
        </button>
      </div>

      {/* Active Sponsor Slot */}
      {sponsor && <SponsorCard sponsor={sponsor} />}

      {/* Today's Quick-Logger Schedule */}
      <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Today's Schedule</h3>
            <p className="text-xs text-neutral-500">
              Present by default — tap Cut or Off to log an override.
            </p>
          </div>
          <span className="text-xs font-mono text-neutral-500">{DAY_NAMES[todayDow]}</span>
        </div>

        {todaySlots.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No classes scheduled for {DAY_NAMES[todayDow]}. Enjoy your day off.
          </div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {todaySlots.map((slot) => {
              const sub = subjectLookup[slot.subjectId];
              const status = getEffectiveStatus(stats.today, slot.id, semester.overrides);
              return (
                <div
                  key={slot.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="text-xs font-mono tabular-nums text-neutral-500 w-24 shrink-0">
                      {slot.start}–{slot.end}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => sub && onOpenSubject(sub.id)}
                          className="text-sm font-semibold text-neutral-900 hover:underline truncate"
                        >
                          {sub ? `${sub.code} · ${sub.name}` : "Unknown Subject"}
                        </button>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {slot.type} • {slot.room}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {["present", "absent", "off"].map((st) => (
                      <StatusPill
                        key={st}
                        status={st}
                        active={status === st}
                        onClick={() => onToggleStatus(stats.today, slot.id, st)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Clickable Subject Standing Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-neutral-900">Subject Standing</h3>
          <span className="text-xs text-neutral-500">Click any subject for charts & syllabus</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {semester.subjects.map((sub) => {
            const st = stats.bySubject[sub.id];
            const barColor = st.isBelowThreshold ? "bg-red-600" : "bg-neutral-900";
            return (
              <button
                key={sub.id}
                onClick={() => onOpenSubject(sub.id)}
                className="bg-white border border-neutral-200 rounded-xl p-4 text-left hover:border-neutral-400 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono font-semibold text-neutral-500">
                      {sub.code} • {sub.credits} Cr
                    </span>
                    <h4 className="text-sm font-semibold text-neutral-900 truncate mt-0.5">
                      {sub.name}
                    </h4>
                  </div>
                  <span
                    className={`text-sm font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md border ${
                      st.isBelowThreshold
                        ? "bg-red-50 text-red-700 border-red-200"
                        : "bg-neutral-50 text-neutral-900 border-neutral-200"
                    }`}
                  >
                    {st.pct.toFixed(1)}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div>
                  <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, Math.max(0, st.pct))}%` }}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-600">
                    <span>
                      {st.present}/{st.held} held (Est {st.tentativeTotal})
                    </span>
                    <span
                      className={
                        st.remainingSemesterLeaves < 0
                          ? "text-red-600 font-semibold"
                          : "text-neutral-700"
                      }
                    >
                      {st.remainingSemesterLeaves >= 0
                        ? `${st.remainingSemesterLeaves} sem leaves left`
                        : `${Math.abs(st.remainingSemesterLeaves)} over budget`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 10. SCHEDULE VIEW (TIMETABLE, MONTHLY CALENDAR & HISTORY)
// ============================================================================
function ScheduleView({
  semester,
  stats,
  onToggleStatus,
  onSetWholeDay,
  onUpdateSemester,
  pushToast,
}) {
  const [subTab, setSubTab] = useState("timetable"); // timetable | calendar | history
  const [selectedDay, setSelectedDay] = useState(() => {
    const d = getDayOfWeek(stats.today);
    return d === 0 ? 1 : d;
  });

  // Add slot state
  const [newSlot, setNewSlot] = useState({
    subjectId: semester.subjects[0]?.id || "",
    start: "09:00",
    end: "09:50",
    type: "Lecture",
    room: "LH-101",
  });

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selectedCalDate, setSelectedCalDate] = useState(stats.today);

  // History filter state
  const [histSubject, setHistSubject] = useState("All");
  const [histStatus, setHistStatus] = useState("All");

  const subjectLookup = useMemo(() => {
    const m = {};
    semester.subjects.forEach((s) => (m[s.id] = s));
    return m;
  }, [semester.subjects]);

  const handleAddSlot = (e) => {
    e.preventDefault();
    if (!newSlot.subjectId) return;
    onUpdateSemester((sem) => ({
      ...sem,
      timetable: [
        ...sem.timetable,
        { id: uid("tt"), day: selectedDay, ...newSlot },
      ],
    }));
    pushToast("Class slot added to timetable.");
  };

  const handleDeleteSlot = (slotId) => {
    onUpdateSemester((sem) => ({
      ...sem,
      timetable: sem.timetable.filter((s) => s.id !== slotId),
    }));
    pushToast("Class slot removed.");
  };

  // Calendar Grid calculation
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calMonth.year, calMonth.month, 1);
    const startPad = firstDay.getDay();
    const totalDays = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      cells.push(formatDateKey(new Date(calMonth.year, calMonth.month, d)));
    }
    return cells;
  }, [calMonth]);

  const selectedCalSlots = useMemo(() => {
    const dow = getDayOfWeek(selectedCalDate);
    return semester.timetable
      .filter((s) => s.day === dow)
      .sort((a, b) => a.start.localeCompare(b.start));
  }, [semester.timetable, selectedCalDate]);

  // Chronological Attendance History
  const historyGroups = useMemo(() => {
    const dates = Object.keys(stats.dailySummary).sort((a, b) => b.localeCompare(a));
    return dates
      .map((date) => {
        const items = stats.dailySummary[date].items.filter((item) => {
          if (histSubject !== "All" && item.slot.subjectId !== histSubject) return false;
          if (histStatus !== "All") {
            const mapped =
              histStatus === "Present"
                ? "present"
                : histStatus === "Absent"
                ? "absent"
                : "off";
            if (item.status !== mapped) return false;
          }
          return true;
        });
        return { date, items };
      })
      .filter((g) => g.items.length > 0);
  }, [stats.dailySummary, histSubject, histStatus]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            Schedule & Attendance
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Mon–Sat timetable, monthly attendance calendar, and chronological logs.
          </p>
        </div>
        <div className="inline-flex bg-white border border-neutral-200 rounded-lg p-1 self-start">
          {[
            { id: "timetable", label: "Timetable" },
            { id: "calendar", label: "Calendar" },
            { id: "history", label: "History" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                subTab === t.id
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: MON-SAT TIMETABLE */}
      {subTab === "timetable" && (
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {WEEKDAYS.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelectedDay(d.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors shrink-0 ${
                  selectedDay === d.id
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                }`}
              >
                {d.full}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  {WEEKDAYS.find((d) => d.id === selectedDay)?.full} Slots
                </h3>
                <span className="text-xs font-mono text-neutral-500">
                  {semester.timetable.filter((s) => s.day === selectedDay).length} classes
                </span>
              </div>
              <div className="divide-y divide-neutral-200">
                {semester.timetable
                  .filter((s) => s.day === selectedDay)
                  .sort((a, b) => a.start.localeCompare(b.start))
                  .map((slot) => {
                    const sub = subjectLookup[slot.subjectId];
                    return (
                      <div
                        key={slot.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="text-xs font-mono tabular-nums text-neutral-500 w-24 shrink-0">
                            {slot.start}–{slot.end}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-neutral-900 truncate">
                              {sub ? `${sub.code} · ${sub.name}` : "Unknown Subject"}
                            </p>
                            <p className="text-xs text-neutral-500">
                              {slot.type} • {slot.room}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteSlot(slot.id)}
                          className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Delete slot"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                {semester.timetable.filter((s) => s.day === selectedDay).length === 0 && (
                  <div className="p-8 text-center text-xs text-neutral-500">
                    No classes scheduled for this day.
                  </div>
                )}
              </div>
            </div>

            {/* Add Slot Form */}
            <form
              onSubmit={handleAddSlot}
              className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3.5 self-start"
            >
              <h3 className="text-sm font-semibold text-neutral-900">Add Class Slot</h3>
              <div>
                <label className="block text-xs text-neutral-600 mb-1">Subject</label>
                <select
                  value={newSlot.subjectId}
                  onChange={(e) => setNewSlot({ ...newSlot, subjectId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs bg-white"
                >
                  {semester.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">Start</label>
                  <input
                    type="time"
                    value={newSlot.start}
                    onChange={(e) => setNewSlot({ ...newSlot, start: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">End</label>
                  <input
                    type="time"
                    value={newSlot.end}
                    onChange={(e) => setNewSlot({ ...newSlot, end: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">Type</label>
                  <select
                    value={newSlot.type}
                    onChange={(e) => setNewSlot({ ...newSlot, type: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs bg-white"
                  >
                    <option>Lecture</option>
                    <option>Lab</option>
                    <option>Tutorial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-neutral-600 mb-1">Room</label>
                  <input
                    type="text"
                    value={newSlot.room}
                    onChange={(e) => setNewSlot({ ...newSlot, room: e.target.value })}
                    placeholder="LH-204"
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add to {WEEKDAYS.find((d) => d.id === selectedDay)?.label}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SUBTAB 2: INTERACTIVE MONTHLY CALENDAR */}
      {subTab === "calendar" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-neutral-900">
                {new Date(calMonth.year, calMonth.month, 1).toLocaleDateString("en-IN", {
                  month: "long",
                  year: "numeric",
                })}
              </h3>
              <div className="flex items-center gap-1">
                <button
                  onClick={() =>
                    setCalMonth((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { ...prev, month: prev.month - 1 }
                    )
                  }
                  className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    setCalMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { ...prev, month: prev.month + 1 }
                    )
                  }
                  className="p-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-mono text-neutral-400 mb-2">
              {DAY_NAMES.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((dateStr, idx) => {
                if (!dateStr) return <div key={`empty-${idx}`} />;
                const sum = stats.dailySummary[dateStr];
                const isSelected = selectedCalDate === dateStr;
                const isToday = dateStr === stats.today;
                let dotColor = null;
                if (sum) {
                  if (sum.absent > 0) dotColor = "bg-red-600";
                  else if (sum.off === sum.total) dotColor = "bg-neutral-400";
                  else dotColor = "bg-emerald-600";
                }
                return (
                  <button
                    key={dateStr}
                    onClick={() => setSelectedCalDate(dateStr)}
                    className={`h-11 rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors ${
                      isSelected
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : isToday
                        ? "bg-neutral-50 border-neutral-400 text-neutral-900"
                        : "bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    <span className="text-xs font-mono tabular-nums">
                      {Number(dateStr.split("-")[2])}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        dotColor || "bg-transparent"
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-neutral-200 flex flex-wrap gap-4 text-[11px] text-neutral-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> All Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-600" /> Has Cut
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-neutral-400" /> Holiday / Off
              </span>
            </div>
          </div>

          {/* Side Panel for Selected Date */}
          <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">
                  {formatReadableDate(selectedCalDate)}
                </h3>
                <p className="text-xs font-mono text-neutral-500">{selectedCalDate}</p>
              </div>

              {selectedCalSlots.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => onSetWholeDay(selectedCalDate, "present")}
                    className="px-2 py-1 rounded border border-neutral-200 text-[11px] font-medium hover:bg-neutral-50"
                  >
                    All Present
                  </button>
                  <button
                    onClick={() => onSetWholeDay(selectedCalDate, "absent")}
                    className="px-2 py-1 rounded border border-red-200 text-[11px] font-medium text-red-700 hover:bg-red-50"
                  >
                    Full Cut Day
                  </button>
                  <button
                    onClick={() => onSetWholeDay(selectedCalDate, "off")}
                    className="px-2 py-1 rounded border border-neutral-200 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100"
                  >
                    Holiday / Off
                  </button>
                </div>
              )}

              <div className="divide-y divide-neutral-200 border-t border-neutral-200">
                {selectedCalSlots.length === 0 ? (
                  <p className="py-6 text-xs text-neutral-500 text-center">
                    No classes scheduled on this day.
                  </p>
                ) : (
                  selectedCalSlots.map((slot) => {
                    const sub = subjectLookup[slot.subjectId];
                    const status = getEffectiveStatus(selectedCalDate, slot.id, semester.overrides);
                    return (
                      <div key={slot.id} className="py-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-neutral-900 truncate">
                            {sub ? `${sub.code} · ${sub.name}` : "Unknown"}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                            {slot.start}
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          {["present", "absent", "off"].map((st) => (
                            <StatusPill
                              key={st}
                              status={st}
                              compact
                              active={status === st}
                              onClick={() => onToggleStatus(selectedCalDate, slot.id, st)}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: CHRONOLOGICAL ATTENDANCE HISTORY */}
      {subTab === "history" && (
        <div className="space-y-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <select
              value={histSubject}
              onChange={(e) => setHistSubject(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs bg-white"
            >
              <option value="All">All Subjects</option>
              {semester.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            <div className="flex gap-1">
              {["All", "Present", "Absent", "Cancelled"].map((st) => (
                <button
                  key={st}
                  onClick={() => setHistStatus(st)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                    histStatus === st
                      ? "bg-neutral-900 text-white border-neutral-900"
                      : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {historyGroups.length === 0 ? (
              <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center text-xs text-neutral-500">
                No attendance entries match the selected filters.
              </div>
            ) : (
              historyGroups.slice(0, 45).map((grp) => (
                <div
                  key={grp.date}
                  className="bg-white border border-neutral-200 rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-900">
                      {formatReadableDate(grp.date)}
                    </span>
                    <span className="text-[11px] font-mono text-neutral-500">{grp.date}</span>
                  </div>
                  <div className="divide-y divide-neutral-200">
                    {grp.items.map(({ slot, status }) => {
                      const sub = subjectLookup[slot.subjectId];
                      return (
                        <div
                          key={`${grp.date}-${slot.id}`}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-xs font-mono text-neutral-500 w-14 shrink-0">
                              {slot.start}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-neutral-900 truncate">
                                {sub ? `${sub.code} · ${sub.name}` : "Unknown"}
                              </p>
                              <p className="text-[11px] text-neutral-500">
                                {slot.type} • {slot.room}
                              </p>
                            </div>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            {["present", "absent", "off"].map((st) => (
                              <StatusPill
                                key={st}
                                status={st}
                                compact
                                active={status === st}
                                onClick={() => onToggleStatus(grp.date, slot.id, st)}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 11. BUNK & LEAVE SIMULATOR VIEW
// ============================================================================
function SimulatorView({ semester, stats, threshold, onUpdateTentative }) {
  const [rangeStart, setRangeStart] = useState(() => addDays(stats.today, 1));
  const [rangeEnd, setRangeEnd] = useState(() => addDays(stats.today, 5));
  const [extraCuts, setExtraCuts] = useState({});

  const multiDayImpact = useMemo(() => {
    const counts = {};
    semester.subjects.forEach((s) => (counts[s.id] = 0));
    if (rangeStart && rangeEnd && rangeStart <= rangeEnd) {
      let cur = rangeStart;
      let guard = 0;
      while (cur <= rangeEnd && guard < 120) {
        guard++;
        const dow = getDayOfWeek(cur);
        semester.timetable
          .filter((sl) => sl.day === dow)
          .forEach((sl) => {
            if (counts[sl.subjectId] !== undefined) counts[sl.subjectId]++;
          });
        cur = addDays(cur, 1);
      }
    }
    return counts;
  }, [rangeStart, rangeEnd, semester.subjects, semester.timetable]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
          Bunk & Leave Simulator
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Plan multi-day trips or simulate consecutive cuts per subject.
        </p>
      </div>

      {/* Multi-Day Leave Simulator */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Multi-Day Leave Simulator</h3>
            <p className="text-xs text-neutral-500">
              Calculates exact scheduled classes missed between selected dates.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div>
              <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-0.5">
                From
              </label>
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-0.5">
                To
              </label>
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-mono uppercase text-neutral-500">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 px-3 text-right">Current %</th>
                <th className="py-2 px-3 text-right">Missed</th>
                <th className="py-2 px-3 text-right">Projected %</th>
                <th className="py-2 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-xs">
              {semester.subjects.map((sub) => {
                const st = stats.bySubject[sub.id];
                const missed = multiDayImpact[sub.id] || 0;
                const projHeld = st.held + missed;
                const projPct = projHeld > 0 ? (st.present / projHeld) * 100 : 100;
                const safe = projPct >= threshold;
                return (
                  <tr key={sub.id}>
                    <td className="py-2.5 pr-4 font-medium text-neutral-900">
                      <span className="font-mono text-neutral-500 mr-1.5">{sub.code}</span>
                      {sub.name}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-600">
                      {st.pct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                      +{missed}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        safe ? "text-neutral-900" : "text-red-600"
                      }`}
                    >
                      {projPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-mono ${
                          safe
                            ? "bg-neutral-100 text-neutral-700"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {safe ? "Safe" : "Below Target"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per-Subject "What-If" Bunk Sliders */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-neutral-900">Per-Subject "What-If" Simulator</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {semester.subjects.map((sub) => {
            const st = stats.bySubject[sub.id];
            const cuts = extraCuts[sub.id] || 0;
            const projHeld = st.held + cuts;
            const projPct = projHeld > 0 ? (st.present / projHeld) * 100 : 100;
            const recovery =
              projPct < threshold && threshold < 100
                ? Math.ceil((threshold * projHeld - 100 * st.present) / (100 - threshold))
                : 0;
            const projSemLeavesLeft = st.maxAllowedLeaves - (st.absent + cuts);

            return (
              <div
                key={sub.id}
                className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono text-neutral-500">{sub.code}</span>
                    <h4 className="text-sm font-semibold text-neutral-900">{sub.name}</h4>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-base font-mono font-semibold tabular-nums ${
                        projPct < threshold ? "text-red-600" : "text-neutral-900"
                      }`}
                    >
                      {projPct.toFixed(1)}%
                    </span>
                    <p className="text-[10px] font-mono text-neutral-500">
                      {st.present}/{projHeld} classes
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-neutral-600">Simulate extra cuts</span>
                    <span className="font-mono font-semibold text-neutral-900">+{cuts}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="15"
                    value={cuts}
                    onChange={(e) =>
                      setExtraCuts({ ...extraCuts, [sub.id]: Number(e.target.value) })
                    }
                    className="w-full accent-neutral-900"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200 text-[11px] font-mono">
                  <div className="flex items-center gap-1.5 text-neutral-600">
                    <span>Est Total:</span>
                    <input
                      type="number"
                      min="1"
                      max="200"
                      value={sub.tentativeTotalClasses}
                      onChange={(e) =>
                        onUpdateTentative(sub.id, Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-14 px-1.5 py-0.5 rounded border border-neutral-200 text-center font-mono text-neutral-900"
                    />
                  </div>
                  <span className={recovery > 0 ? "text-red-600 font-semibold" : "text-neutral-600"}>
                    {recovery > 0
                      ? `Recover: attend next ${recovery}`
                      : `Sem leaves left: ${projSemLeavesLeft}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 12. SUBJECT DETAIL VIEW (SVG CHART, BUDGET, SYLLABUS, MARKS)
// ============================================================================
function SubjectDetailView({
  semester,
  subjectId,
  stats,
  threshold,
  onBack,
  onUpdateSubject,
  onOpenPyqs,
  pushToast,
}) {
  const subject = semester.subjects.find((s) => s.id === subjectId);
  const st = stats.bySubject[subjectId];

  const [newTopic, setNewTopic] = useState("");
  const [newMark, setNewMark] = useState({ title: "", scored: "", max: "25" });

  if (!subject || !st) {
    return (
      <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center">
        <p className="text-sm text-neutral-600">Subject not found.</p>
        <button onClick={onBack} className="mt-3 text-xs font-medium underline">
          Back to Dashboard
        </button>
      </div>
    );
  }

  const toggleSyllabus = (topicId) => {
    const next = (subject.syllabus || []).map((t) =>
      t.id === topicId ? { ...t, done: !t.done } : t
    );
    onUpdateSubject(subject.id, { syllabus: next });
  };

  const addSyllabusTopic = (e) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    onUpdateSubject(subject.id, {
      syllabus: [...(subject.syllabus || []), { id: uid("syl"), topic: newTopic.trim(), done: false }],
    });
    setNewTopic("");
  };

  const addMarkEntry = (e) => {
    e.preventDefault();
    if (!newMark.title.trim() || newMark.scored === "") return;
    onUpdateSubject(subject.id, {
      marks: [
        ...(subject.marks || []),
        {
          id: uid("mk"),
          title: newMark.title.trim(),
          scored: Number(newMark.scored),
          max: Math.max(1, Number(newMark.max) || 100),
        },
      ],
    });
    setNewMark({ title: "", scored: "", max: "25" });
    pushToast("Score added.");
  };

  const deleteMarkEntry = (markId) => {
    onUpdateSubject(subject.id, {
      marks: (subject.marks || []).filter((m) => m.id !== markId),
    });
  };

  const syllabusDone = (subject.syllabus || []).filter((t) => t.done).length;
  const syllabusTotal = (subject.syllabus || []).length;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-xs font-mono text-neutral-500">
              {subject.code} • {subject.credits} Credits
            </span>
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
              {subject.name}
            </h2>
          </div>
        </div>
        <button
          onClick={() => onOpenPyqs(subject.code)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50 self-start sm:self-auto"
        >
          <FileText className="w-3.5 h-3.5" /> View {subject.code} PYQs & Notes
        </button>
      </div>

      {/* Tentative Total Classes & Semester Leave Budget Strip */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div>
          <p className="text-[11px] text-neutral-500">Tentative Total</p>
          <input
            type="number"
            min="1"
            max="200"
            value={subject.tentativeTotalClasses}
            onChange={(e) =>
              onUpdateSubject(subject.id, {
                tentativeTotalClasses: Math.max(1, Number(e.target.value) || 1),
              })
            }
            className="mt-1 w-20 px-2 py-1 rounded-md border border-neutral-200 font-mono font-semibold text-sm tabular-nums"
          />
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Max Allowed Leaves</p>
          <p className="text-lg font-mono font-semibold tabular-nums mt-1">
            {st.maxAllowedLeaves}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Rem. Sem Leaves</p>
          <p
            className={`text-lg font-mono font-semibold tabular-nums mt-1 ${
              st.remainingSemesterLeaves < 0 ? "text-red-600" : "text-neutral-900"
            }`}
          >
            {st.remainingSemesterLeaves}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Classes Left to Hold</p>
          <p className="text-lg font-mono font-semibold tabular-nums mt-1">
            {st.remainingClassesToBeHeld}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Min Present Needed</p>
          <p className="text-lg font-mono font-semibold tabular-nums mt-1">
            {st.minPresentNeeded}
          </p>
        </div>
      </div>

      {/* SVG Cumulative Attendance Trend Line */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">
              Cumulative Attendance Trend
            </h3>
            <p className="text-xs text-neutral-500">
              Red markers indicate recorded cuts. Dashed line marks {threshold}% target.
            </p>
          </div>
          <span
            className={`text-lg font-mono font-semibold tabular-nums ${
              st.isBelowThreshold ? "text-red-600" : "text-neutral-900"
            }`}
          >
            {st.pct.toFixed(1)}%
          </span>
        </div>
        <AttendanceTrendChart events={st.events} threshold={threshold} />

        {/* Lecture vs Lab & Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-neutral-200 text-xs font-mono tabular-nums">
          <div className="bg-neutral-50 rounded-lg p-3 border border-neutral-200">
            <span className="text-neutral-500 block text-[11px]">Present / Cut / Off</span>
            <span className="font-semibold text-neutral-900 mt-0.5 block">
              {st.present} / {st.absent} / {st.off}
            </span>
          </div>
          <div className="bg-neutral-50 rounded-lg p-3 border border-neutral-200">
            <span className="text-neutral-500 block text-[11px]">Lectures & Tutorials</span>
            <span className="font-semibold text-neutral-900 mt-0.5 block">
              {st.lectureHeld > 0
                ? `${((st.lecturePresent / st.lectureHeld) * 100).toFixed(0)}% (${st.lecturePresent}/${st.lectureHeld})`
                : "—"}
            </span>
          </div>
          <div className="bg-neutral-50 rounded-lg p-3 border border-neutral-200">
            <span className="text-neutral-500 block text-[11px]">Labs</span>
            <span className="font-semibold text-neutral-900 mt-0.5 block">
              {st.labHeld > 0
                ? `${((st.labPresent / st.labHeld) * 100).toFixed(0)}% (${st.labPresent}/${st.labHeld})`
                : "—"}
            </span>
          </div>
          <div className="bg-neutral-50 rounded-lg p-3 border border-neutral-200">
            <span className="text-neutral-500 block text-[11px]">Safe Bunks Now</span>
            <span className="font-semibold text-neutral-900 mt-0.5 block">
              {st.isBelowThreshold ? `Need +${st.classesNeededNow}` : st.safeBunksNow}
            </span>
          </div>
        </div>
      </section>

      {/* Syllabus Checklist + Internal Marks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Syllabus */}
        <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900">Syllabus Progress</h3>
            <span className="text-xs font-mono text-neutral-500">
              {syllabusDone}/{syllabusTotal} done
            </span>
          </div>
          <div className="space-y-2">
            {(subject.syllabus || []).map((t) => (
              <label
                key={t.id}
                className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-neutral-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => toggleSyllabus(t.id)}
                  className="mt-0.5 accent-neutral-900"
                />
                <span
                  className={`text-xs ${
                    t.done ? "line-through text-neutral-400" : "text-neutral-800"
                  }`}
                >
                  {t.topic}
                </span>
              </label>
            ))}
          </div>
          <form onSubmit={addSyllabusTopic} className="flex gap-2 pt-2 border-t border-neutral-200">
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Add custom syllabus topic..."
              className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              Add
            </button>
          </form>
        </section>

        {/* Internal & Exam Marks Tracker */}
        <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3.5">
          <h3 className="text-sm font-semibold text-neutral-900">Internal & Exam Marks</h3>
          <div className="divide-y divide-neutral-200">
            {(subject.marks || []).map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-neutral-800">{m.title}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono font-semibold tabular-nums text-neutral-900">
                    {m.scored} / {m.max} ({((m.scored / m.max) * 100).toFixed(0)}%)
                  </span>
                  <button
                    onClick={() => deleteMarkEntry(m.id)}
                    className="text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {(subject.marks || []).length === 0 && (
              <p className="py-4 text-xs text-neutral-500 text-center">No marks logged yet.</p>
            )}
          </div>
          <form
            onSubmit={addMarkEntry}
            className="grid grid-cols-12 gap-2 pt-2 border-t border-neutral-200"
          >
            <input
              type="text"
              value={newMark.title}
              onChange={(e) => setNewMark({ ...newMark, title: e.target.value })}
              placeholder="Assessment title"
              className="col-span-6 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs"
              required
            />
            <input
              type="number"
              step="0.5"
              value={newMark.scored}
              onChange={(e) => setNewMark({ ...newMark, scored: e.target.value })}
              placeholder="Score"
              className="col-span-2 px-2 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
              required
            />
            <input
              type="number"
              step="0.5"
              value={newMark.max}
              onChange={(e) => setNewMark({ ...newMark, max: e.target.value })}
              placeholder="Max"
              className="col-span-2 px-2 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
              required
            />
            <button
              type="submit"
              className="col-span-2 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              Add
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// 13. ACADEMICS VIEW (EXAMS, ASSIGNMENTS, SGPA/CGPA)
// ============================================================================
function AcademicsView({ semester, profile, onUpdateSemester, onUpdateProfile, pushToast }) {
  const today = formatDateKey(new Date());
  const [newExam, setNewExam] = useState({
    title: "",
    subjectCode: semester.subjects[0]?.code || "CS301",
    date: addDays(today, 7),
    type: "Mid-Sem",
  });

  const [newTask, setNewTask] = useState({
    title: "",
    subjectCode: semester.subjects[0]?.code || "CS301",
    dueDate: addDays(today, 3),
    priority: "High",
  });

  // SGPA & CGPA Calculation (10-point credit-weighted engineering scale)
  const gpaStats = useMemo(() => {
    let semCredits = 0;
    let semWeighted = 0;
    semester.subjects.forEach((s) => {
      const cr = Number(s.credits) || 0;
      const gp = GRADE_POINTS[s.targetGrade] ?? 8;
      semCredits += cr;
      semWeighted += cr * gp;
    });
    const sgpa = semCredits > 0 ? semWeighted / semCredits : 0;
    const priorCr = Math.max(0, Number(profile.priorCredits) || 0);
    const priorCgpa = Math.max(0, Math.min(10, Number(profile.priorCgpa) || 0));
    const totalCr = priorCr + semCredits;
    const cgpa = totalCr > 0 ? (priorCr * priorCgpa + semWeighted) / totalCr : sgpa;
    return { semCredits, sgpa, cgpa, totalCr };
  }, [semester.subjects, profile.priorCredits, profile.priorCgpa]);

  const addExam = (e) => {
    e.preventDefault();
    if (!newExam.title.trim()) return;
    onUpdateSemester((sem) => ({
      ...sem,
      exams: [...sem.exams, { id: uid("ex"), ...newExam }],
    }));
    setNewExam({ ...newExam, title: "" });
    pushToast("Exam countdown added.");
  };

  const addTask = (e) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    onUpdateSemester((sem) => ({
      ...sem,
      tasks: [...sem.tasks, { id: uid("tsk"), ...newTask, done: false }],
    }));
    setNewTask({ ...newTask, title: "" });
    pushToast("Assignment added.");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
          Exams, Assignments & GPA
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Track exam countdowns, priority tasks, and projected SGPA / CGPA.
        </p>
      </div>

      {/* Exam Countdown Cards */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-neutral-900">Exam Countdowns</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[...semester.exams]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((ex) => {
              const diff = daysBetween(today, ex.date);
              return (
                <div
                  key={ex.id}
                  className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-700">
                      {ex.subjectCode}
                    </span>
                    <button
                      onClick={() =>
                        onUpdateSemester((sem) => ({
                          ...sem,
                          exams: sem.exams.filter((x) => x.id !== ex.id),
                        }))
                      }
                      className="text-neutral-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div>
                    <p className="text-xl font-mono font-semibold tabular-nums text-neutral-900">
                      {diff >= 0 ? `T-${diff}d` : `Done`}
                    </p>
                    <p className="text-xs font-medium text-neutral-800 mt-1 line-clamp-2">
                      {ex.title}
                    </p>
                    <p className="text-[11px] font-mono text-neutral-500 mt-0.5">{ex.date}</p>
                  </div>
                </div>
              );
            })}
        </div>

        <form
          onSubmit={addExam}
          className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <input
            type="text"
            value={newExam.title}
            onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
            placeholder="Exam title (e.g., OS End-Sem)"
            className="sm:col-span-5 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            required
          />
          <select
            value={newExam.subjectCode}
            onChange={(e) => setNewExam({ ...newExam, subjectCode: e.target.value })}
            className="sm:col-span-3 px-3 py-2 rounded-lg border border-neutral-200 text-xs bg-white font-mono"
          >
            {semester.subjects.map((s) => (
              <option key={s.id} value={s.code}>
                {s.code}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={newExam.date}
            onChange={(e) => setNewExam({ ...newExam, date: e.target.value })}
            className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
            required
          />
          <button
            type="submit"
            className="sm:col-span-2 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Add Exam
          </button>
        </form>
      </section>

      {/* Priority-Tagged Assignment Tracker */}
      <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-neutral-900">Assignments & Tasks</h3>
          <span className="text-xs font-mono text-neutral-500">
            {semester.tasks.filter((t) => !t.done).length} pending
          </span>
        </div>

        <div className="divide-y divide-neutral-200">
          {semester.tasks.map((t) => (
            <div key={t.id} className="px-5 py-3 flex items-center justify-between gap-3">
              <label className="flex items-center gap-3 min-w-0 cursor-pointer flex-1">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() =>
                    onUpdateSemester((sem) => ({
                      ...sem,
                      tasks: sem.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
                    }))
                  }
                  className="accent-neutral-900"
                />
                <div className="min-w-0">
                  <p
                    className={`text-xs font-medium truncate ${
                      t.done ? "line-through text-neutral-400" : "text-neutral-900"
                    }`}
                  >
                    {t.title}
                  </p>
                  <p className="text-[11px] font-mono text-neutral-500">
                    {t.subjectCode} • Due {t.dueDate}
                  </p>
                </div>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                    t.priority === "High"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : t.priority === "Medium"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-neutral-50 text-neutral-600 border-neutral-200"
                  }`}
                >
                  {t.priority}
                </span>
                <button
                  onClick={() =>
                    onUpdateSemester((sem) => ({
                      ...sem,
                      tasks: sem.tasks.filter((x) => x.id !== t.id),
                    }))
                  }
                  className="text-neutral-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={addTask}
          className="p-4 bg-neutral-50 border-t border-neutral-200 grid grid-cols-1 sm:grid-cols-12 gap-2"
        >
          <input
            type="text"
            value={newTask.title}
            onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
            placeholder="New assignment or lab submission..."
            className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
            required
          />
          <select
            value={newTask.subjectCode}
            onChange={(e) => setNewTask({ ...newTask, subjectCode: e.target.value })}
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
          >
            {semester.subjects.map((s) => (
              <option key={s.id} value={s.code}>
                {s.code}
              </option>
            ))}
          </select>
          <select
            value={newTask.priority}
            onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
          >
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
          <input
            type="date"
            value={newTask.dueDate}
            onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
            className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
          />
          <button
            type="submit"
            className="sm:col-span-1 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Add
          </button>
        </form>
      </section>

      {/* SGPA & CGPA Calculator */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">SGPA & CGPA Calculator</h3>
            <p className="text-xs text-neutral-500">
              10-point credit-weighted engineering grading scale (O = 10 to F = 0).
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="px-3.5 py-2 rounded-lg bg-neutral-50 border border-neutral-200 text-right">
              <span className="text-[10px] font-mono uppercase text-neutral-500 block">
                Est. SGPA
              </span>
              <span className="text-lg font-mono font-semibold tabular-nums text-neutral-900">
                {gpaStats.sgpa.toFixed(2)}
              </span>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-neutral-900 text-white text-right">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                Projected CGPA
              </span>
              <span className="text-lg font-mono font-semibold tabular-nums">
                {gpaStats.cgpa.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">Prior Completed Credits</label>
            <input
              type="number"
              min="0"
              value={profile.priorCredits}
              onChange={(e) => onUpdateProfile({ priorCredits: Number(e.target.value) || 0 })}
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">Prior CGPA</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="10"
              value={profile.priorCgpa}
              onChange={(e) => onUpdateProfile({ priorCgpa: Number(e.target.value) || 0 })}
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-mono uppercase text-neutral-500">
                <th className="py-2 pr-3">Subject</th>
                <th className="py-2 px-3 text-right">Credits</th>
                <th className="py-2 pl-3 text-right">Expected Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {semester.subjects.map((sub) => (
                <tr key={sub.id}>
                  <td className="py-2.5 pr-3 font-medium text-neutral-900">
                    <span className="font-mono text-neutral-500 mr-1.5">{sub.code}</span>
                    {sub.name}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{sub.credits}</td>
                  <td className="py-2.5 pl-3 text-right">
                    <select
                      value={sub.targetGrade || "A"}
                      onChange={(e) =>
                        onUpdateSemester((sem) => ({
                          ...sem,
                          subjects: sem.subjects.map((s) =>
                            s.id === sub.id ? { ...s, targetGrade: e.target.value } : s
                          ),
                        }))
                      }
                      className="px-2 py-1 rounded border border-neutral-200 font-mono text-xs bg-white"
                    >
                      {Object.entries(GRADE_POINTS).map(([g, pts]) => (
                        <option key={g} value={g}>
                          {g} ({pts})
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 14. PYQS & NOTES REPOSITORY VIEW
// ============================================================================
function PyqsView({ resources, subjects, sponsor, initialSubject, onPreview, onOpenAdmin }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [subjectFilter, setSubjectFilter] = useState(initialSubject || "All");
  const [semesterFilter, setSemesterFilter] = useState("All");

  useEffect(() => {
    if (initialSubject) setSubjectFilter(initialSubject);
  }, [initialSubject]);

  const semestersList = useMemo(() => {
    const s = new Set(resources.map((r) => r.semester).filter(Boolean));
    return ["All", ...Array.from(s)];
  }, [resources]);

  const subjectCodes = useMemo(() => {
    const s = new Set([
      ...subjects.map((x) => x.code),
      ...resources.map((r) => r.subject).filter(Boolean),
    ]);
    return ["All", ...Array.from(s)];
  }, [subjects, resources]);

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      if (category !== "All" && r.category !== category) return false;
      if (subjectFilter !== "All" && r.subject !== subjectFilter) return false;
      if (semesterFilter !== "All" && r.semester !== semesterFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const hay = `${r.title} ${r.subject} ${r.category} ${r.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resources, category, subjectFilter, semesterFilter, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">PYQs & Notes</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Searchable engineering archive — past papers, lecture notes, manuals, and formulas.
          </p>
        </div>
        <button
          onClick={onOpenAdmin}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50 self-start sm:self-auto"
        >
          <Shield className="w-3.5 h-3.5" /> Manage in Admin
        </button>
      </div>

      {sponsor && <SponsorCard sponsor={sponsor} />}

      {/* Search & Filters */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, subject code, or topic..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-200 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {["All", ...RESOURCE_CATEGORIES].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                  category === cat
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-2.5 py-1 rounded-md border border-neutral-200 text-xs font-mono bg-white"
          >
            {subjectCodes.map((c) => (
              <option key={c} value={c}>
                {c === "All" ? "All Subjects" : c}
              </option>
            ))}
          </select>
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="px-2.5 py-1 rounded-md border border-neutral-200 text-xs bg-white"
          >
            {semestersList.map((s) => (
              <option key={s} value={s}>
                {s === "All" ? "All Semesters" : s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Resource Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filtered.map((res) => (
          <div
            key={res.id}
            className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 border border-neutral-200">
                  {res.category}
                </span>
                <span className="text-[11px] font-mono text-neutral-500">
                  {res.subject} • {res.semester}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-neutral-900 mt-2">{res.title}</h3>
              {res.notes && (
                <p className="text-xs text-neutral-600 mt-1 line-clamp-2 whitespace-pre-line">
                  {res.notes}
                </p>
              )}
            </div>
            <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-neutral-500 truncate">
                {res.file_name || "Text Note"} • {formatBytes(res.file_size)}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => onPreview(res)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                {res.file_url && (
                  <a
                    href={res.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="md:col-span-2 bg-white border border-neutral-200 rounded-xl p-10 text-center text-xs text-neutral-500">
            No PYQs or notes found matching your filters.
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 15. PROFILE, SEMESTER SWITCHER & DATA MANAGEMENT VIEW
// ============================================================================
function ProfileView({
  workspace,
  activeSemester,
  stats,
  authSession,
  sb,
  onUpdateWorkspace,
  onUpdateSemester,
  onOpenAuth,
  onOpenAdmin,
  onRequestConfirm,
  pushToast,
}) {
  const [newSemName, setNewSemName] = useState("");
  const [newSub, setNewSub] = useState({
    code: "",
    name: "",
    credits: "3",
    tentativeTotalClasses: "36",
  });
  const fileInputRef = useRef(null);

  const createSemester = (e) => {
    e.preventDefault();
    if (!newSemName.trim()) return;
    const today = formatDateKey(new Date());
    const id = uid("sem");
    const created = {
      id,
      name: newSemName.trim(),
      startDate: today,
      endDate: addDays(today, 110),
      subjects: [],
      timetable: [],
      overrides: {},
      exams: [],
      tasks: [],
    };
    onUpdateWorkspace((prev) => ({
      ...prev,
      activeSemesterId: id,
      semesters: [...prev.semesters, created],
    }));
    setNewSemName("");
    pushToast(`Created and switched to ${created.name}.`);
  };

  const addSubject = (e) => {
    e.preventDefault();
    if (!newSub.code.trim() || !newSub.name.trim()) return;
    onUpdateSemester((sem) => ({
      ...sem,
      subjects: [
        ...sem.subjects,
        {
          id: uid("sub"),
          code: newSub.code.trim().toUpperCase(),
          name: newSub.name.trim(),
          credits: Math.max(1, Number(newSub.credits) || 3),
          tentativeTotalClasses: Math.max(1, Number(newSub.tentativeTotalClasses) || 36),
          targetGrade: "A",
          syllabus: [],
          marks: [],
        },
      ],
    }));
    setNewSub({ code: "", name: "", credits: "3", tentativeTotalClasses: "36" });
    pushToast("Subject added.");
  };

  const removeSubject = (sub) => {
    onRequestConfirm({
      title: `Remove ${sub.code}?`,
      message: "This removes the subject and its timetable slots from this semester.",
      confirmLabel: "Remove",
      onConfirm: () => {
        onUpdateSemester((sem) => ({
          ...sem,
          subjects: sem.subjects.filter((s) => s.id !== sub.id),
          timetable: sem.timetable.filter((t) => t.subjectId !== sub.id),
        }));
        pushToast(`Removed ${sub.code}.`);
      },
    });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bitmate-backup-${formatDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("JSON backup downloaded.");
  };

  const importJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.semesters) || parsed.semesters.length === 0) {
          throw new Error("Invalid workspace JSON.");
        }
        onUpdateWorkspace(parsed);
        pushToast("Workspace backup imported.");
      } catch (err) {
        pushToast(err.message || "Failed to import JSON.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const downloadCsvReport = () => {
    const rows = [
      ["Code", "Subject", "Present", "Absent", "Off", "Held", "Percentage", "Tentative Total", "Rem Sem Leaves"],
    ];
    activeSemester.subjects.forEach((sub) => {
      const st = stats.bySubject[sub.id];
      rows.push([
        sub.code,
        `"${sub.name.replace(/"/g, '""')}"`,
        st.present,
        st.absent,
        st.off,
        st.held,
        `${st.pct.toFixed(1)}%`,
        st.tentativeTotal,
        st.remainingSemesterLeaves,
      ]);
    });
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bitmate-attendance-${formatDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("CSV attendance report downloaded.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            Profile, Semesters & Data
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Manage semesters, tentative class budgets, cloud sync, and backups.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            {authSession ? <Cloud className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
            {authSession ? `@${authSession.username}` : "Sign In / Sync"}
          </button>
          <button
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
          >
            <Shield className="w-3.5 h-3.5" /> Admin Backend
          </button>
        </div>
      </div>

      {/* Semester Switcher */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">Semester Workspaces</h3>
        <div className="flex flex-wrap gap-2">
          {workspace.semesters.map((sem) => (
            <button
              key={sem.id}
              onClick={() =>
                onUpdateWorkspace((prev) => ({ ...prev, activeSemesterId: sem.id }))
              }
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                sem.id === workspace.activeSemesterId
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              {sem.name}
            </button>
          ))}
        </div>
        <form onSubmit={createSemester} className="flex gap-2 max-w-md">
          <input
            type="text"
            value={newSemName}
            onChange={(e) => setNewSemName(e.target.value)}
            placeholder="New semester name (e.g., Semester 6)"
            className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Create
          </button>
        </form>
      </section>

      {/* Student Preferences & Semester Dates */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">Preferences & Semester Dates</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">Display Handle</label>
            <input
              type="text"
              value={workspace.profile.handle}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, handle: e.target.value },
                }))
              }
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">
              Threshold ({workspace.profile.threshold}%)
            </label>
            <input
              type="range"
              min="60"
              max="90"
              value={workspace.profile.threshold}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, threshold: Number(e.target.value) },
                }))
              }
              className="w-full mt-1.5 accent-neutral-900"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">Local Admin PIN</label>
            <input
              type="text"
              maxLength={6}
              value={workspace.profile.localAdminPin || "1234"}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, localAdminPin: e.target.value },
                }))
              }
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">Semester Start</label>
            <input
              type="date"
              value={activeSemester.startDate}
              onChange={(e) =>
                onUpdateSemester((sem) => ({ ...sem, startDate: e.target.value }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">Semester End</label>
            <input
              type="date"
              value={activeSemester.endDate}
              onChange={(e) =>
                onUpdateSemester((sem) => ({ ...sem, endDate: e.target.value }))
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
        </div>
      </section>

      {/* Subjects & Tentative Total Classes Management Table */}
      <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200">
          <h3 className="text-sm font-semibold text-neutral-900">
            Subjects & Tentative Total Classes
          </h3>
          <p className="text-xs text-neutral-500">
            Edit estimated semester classes inline to calibrate your leave budget.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[11px] font-mono uppercase text-neutral-500 bg-neutral-50">
                <th className="py-2.5 px-4">Code</th>
                <th className="py-2.5 px-4">Subject Name</th>
                <th className="py-2.5 px-3 text-right">Credits</th>
                <th className="py-2.5 px-3 text-right">Tentative Total</th>
                <th className="py-2.5 px-3 text-right">Max Leaves</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {activeSemester.subjects.map((sub) => {
                const st = stats.bySubject[sub.id];
                return (
                  <tr key={sub.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-neutral-700">
                      {sub.code}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-neutral-900">{sub.name}</td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={sub.credits}
                        onChange={(e) =>
                          onUpdateSemester((sem) => ({
                            ...sem,
                            subjects: sem.subjects.map((s) =>
                              s.id === sub.id
                                ? { ...s, credits: Math.max(1, Number(e.target.value) || 1) }
                                : s
                            ),
                          }))
                        }
                        className="w-14 px-2 py-1 rounded border border-neutral-200 text-right font-mono"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={sub.tentativeTotalClasses}
                        onChange={(e) =>
                          onUpdateSemester((sem) => ({
                            ...sem,
                            subjects: sem.subjects.map((s) =>
                              s.id === sub.id
                                ? {
                                    ...s,
                                    tentativeTotalClasses: Math.max(
                                      1,
                                      Number(e.target.value) || 1
                                    ),
                                  }
                                : s
                            ),
                          }))
                        }
                        className="w-16 px-2 py-1 rounded border border-neutral-200 text-right font-mono font-semibold"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-600">
                      {st?.maxAllowedLeaves ?? 0}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => removeSubject(sub)}
                        className="text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <form
          onSubmit={addSubject}
          className="p-4 bg-neutral-50 border-t border-neutral-200 grid grid-cols-1 sm:grid-cols-12 gap-2"
        >
          <input
            type="text"
            value={newSub.code}
            onChange={(e) => setNewSub({ ...newSub, code: e.target.value })}
            placeholder="Code (e.g., CS307)"
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
            required
          />
          <input
            type="text"
            value={newSub.name}
            onChange={(e) => setNewSub({ ...newSub, name: e.target.value })}
            placeholder="Subject Name"
            className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
            required
          />
          <input
            type="number"
            min="1"
            max="10"
            value={newSub.credits}
            onChange={(e) => setNewSub({ ...newSub, credits: e.target.value })}
            placeholder="Credits"
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
          />
          <input
            type="number"
            min="1"
            max="200"
            value={newSub.tentativeTotalClasses}
            onChange={(e) => setNewSub({ ...newSub, tentativeTotalClasses: e.target.value })}
            placeholder="Est Total"
            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
          />
          <button
            type="submit"
            className="sm:col-span-1 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Add
          </button>
        </form>
      </section>

      {/* Export / Import & Reset */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium hover:bg-neutral-50"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON Backup
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium hover:bg-neutral-50"
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={importJson}
            className="hidden"
          />
          <button
            onClick={downloadCsvReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium hover:bg-neutral-50"
          >
            <FileText className="w-3.5 h-3.5" /> CSV Attendance Report
          </button>
        </div>
        <button
          onClick={() =>
            onRequestConfirm({
              title: "Reset to Sample Data?",
              message:
                "This replaces your current workspace with the default sample engineering semester.",
              confirmLabel: "Reset Workspace",
              onConfirm: () => {
                onUpdateWorkspace(createSeedWorkspace());
                pushToast("Workspace reset to sample data.");
              },
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Reset Sample Data
        </button>
      </section>
    </div>
  );
}

// ============================================================================
// 16. PRIVACY-FIRST CROSS-DEVICE STUDENT LOGIN MODAL (USER ID + PIN)
// ============================================================================
function StudentAuthModal({ sb, authSession, workspace, onClose, onSuccess, onSignOut, pushToast }) {
  const [mode, setMode] = useState("signin"); // signin | signup
  const [userIdInput, setUserIdInput] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const cleanId = userIdInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const cleanPin = pinInput.trim();

    if (cleanId.length < 3) {
      setError("User ID must be at least 3 letters/numbers (e.g., ece_wolf).");
      return;
    }
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setError("PIN must be 4 to 6 digits.");
      return;
    }

    if (!sb.isConfigured) {
      // Offline local handle mode
      onSuccess({ userId: null, username: cleanId, accessToken: null }, null);
      return;
    }

    setLoading(true);
    const syntheticEmail = `${cleanId}@bitmate.local`;
    // Pad PIN internally to satisfy Supabase 6+ char password requirement while student enters 4-6 digits
    const syntheticPassword = `bm_${cleanPin}_pin`;

    try {
      let authData;
      if (mode === "signup") {
        authData = await sb.signUp(syntheticEmail, syntheticPassword);
        if (!authData?.access_token) {
          authData = await sb.signInWithPassword(syntheticEmail, syntheticPassword);
        }
      } else {
        authData = await sb.signInWithPassword(syntheticEmail, syntheticPassword);
      }

      const accessToken = authData.access_token;
      const uidVal = authData.user?.id;
      if (!accessToken || !uidVal) {
        throw new Error("Authentication succeeded without session token. Disable email confirmation in Supabase Auth settings.");
      }

      let pulled = null;
      if (mode === "signin") {
        const remote = await sb.fetchWorkspace(uidVal, accessToken);
        if (remote?.workspace_data && Array.isArray(remote.workspace_data.semesters)) {
          pulled = remote.workspace_data;
        } else {
          await sb.upsertWorkspace(uidVal, cleanId, workspace, accessToken);
        }
      } else {
        await sb.upsertWorkspace(uidVal, cleanId, workspace, accessToken);
      }

      onSuccess({ userId: uidVal, username: cleanId, accessToken }, pulled);
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-base font-semibold text-neutral-900">
              Privacy-First Cross-Device Sync
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              No real names, emails, or phone numbers collected.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {authSession ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-neutral-50 border border-neutral-200">
              <p className="text-xs text-neutral-500">Signed in as</p>
              <p className="text-sm font-mono font-semibold text-neutral-900 mt-0.5">
                @{authSession.username}
              </p>
              <p className="text-[11px] text-neutral-500 mt-1">
                {sb.isConfigured && authSession.accessToken
                  ? "Workspace automatically syncs across devices."
                  : "Offline handle active on this device."}
              </p>
            </div>
            <button
              onClick={onSignOut}
              className="w-full py-2 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 bg-neutral-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`py-1.5 rounded-md text-xs font-medium ${
                  mode === "signin" ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-600"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`py-1.5 rounded-md text-xs font-medium ${
                  mode === "signup" ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-600"
                }`}
              >
                Create User ID
              </button>
            </div>

            {!sb.isConfigured && (
              <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-[11px] text-neutral-600">
                Supabase keys are not configured yet — running in offline localStorage mode.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Unique User ID
                </label>
                <input
                  type="text"
                  value={userIdInput}
                  onChange={(e) => setUserIdInput(e.target.value)}
                  placeholder="e.g. ece_wolf"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  4–6 Digit PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono tracking-widest"
                  required
                />
              </div>

              <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                Save your <strong>User ID</strong> and <strong>PIN</strong> safely. Because BITMate
                never collects emails or phone numbers, forgotten PINs cannot be reset.
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
              >
                {loading
                  ? "Syncing..."
                  : mode === "signup"
                  ? "Create ID & Sync Workspace"
                  : "Sign In & Pull Workspace"}
              </button>
            </form>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
            >
              Continue offline on this device
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 17. CUT ANY DATE MODAL
// ============================================================================
function CutAnyDateModal({
  date,
  onChangeDate,
  semester,
  onToggleStatus,
  onSetWholeDay,
  onClose,
}) {
  const today = formatDateKey(new Date());
  const yesterday = addDays(today, -1);
  const dow = getDayOfWeek(date);
  const slots = useMemo(
    () =>
      semester.timetable
        .filter((s) => s.day === dow)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [semester.timetable, dow]
  );

  const subjectLookup = useMemo(() => {
    const m = {};
    semester.subjects.forEach((s) => (m[s.id] = s));
    return m;
  }, [semester.subjects]);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-lg w-full overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Cut Any Date</h3>
            <p className="text-xs text-neutral-500">
              Override individual classes or mark an entire day.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              max={today}
              value={date}
              onChange={(e) => onChangeDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
            <button
              onClick={() => onChangeDate(yesterday)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                date === yesterday
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              Yesterday
            </button>
            <button
              onClick={() => onChangeDate(today)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                date === today
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              Today
            </button>
          </div>

          {slots.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => onSetWholeDay(date, "absent")}
                className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100"
              >
                Full Cut Day
              </button>
              <button
                onClick={() => onSetWholeDay(date, "off")}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-neutral-100 text-neutral-700 text-xs font-medium hover:bg-neutral-200"
              >
                Holiday / Off
              </button>
              <button
                onClick={() => onSetWholeDay(date, "present")}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-neutral-800 text-xs font-medium hover:bg-neutral-50"
              >
                All Present
              </button>
            </div>
          )}

          <div className="divide-y divide-neutral-200 border border-neutral-200 rounded-xl overflow-hidden">
            {slots.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500">
                No classes scheduled on {formatReadableDate(date)}.
              </div>
            ) : (
              slots.map((slot) => {
                const sub = subjectLookup[slot.subjectId];
                const status = getEffectiveStatus(date, slot.id, semester.overrides);
                return (
                  <div
                    key={slot.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-neutral-900 truncate">
                        {sub ? `${sub.code} · ${sub.name}` : "Unknown"}
                      </p>
                      <p className="text-[11px] font-mono text-neutral-500">
                        {slot.start}–{slot.end} • {slot.type}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {["present", "absent", "off"].map((st) => (
                        <StatusPill
                          key={st}
                          status={st}
                          compact
                          active={status === st}
                          onClick={() => onToggleStatus(date, slot.id, st)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 18. RESOURCE PREVIEW MODAL
// ============================================================================
function ResourcePreviewModal({ resource, onClose }) {
  const isPdf =
    resource.file_url &&
    (resource.file_url.toLowerCase().includes(".pdf") ||
      (resource.file_name || "").toLowerCase().endsWith(".pdf"));

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase text-neutral-500">
              {resource.category} • {resource.subject} • {resource.semester}
            </span>
            <h3 className="text-sm font-semibold text-neutral-900 truncate">{resource.title}</h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {resource.file_url && (
              <a
                href={resource.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium hover:bg-neutral-50"
              >
                <Download className="w-3.5 h-3.5" /> Open / Download
              </a>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-neutral-50">
          {isPdf ? (
            <iframe
              src={resource.file_url}
              title={resource.title}
              className="w-full h-[60vh] rounded-lg border border-neutral-200 bg-white"
            />
          ) : null}

          {resource.notes ? (
            <div className="bg-white border border-neutral-200 rounded-lg p-5">
              <pre className="text-xs font-mono text-neutral-800 whitespace-pre-wrap leading-relaxed">
                {resource.notes}
              </pre>
            </div>
          ) : !isPdf ? (
            <div className="bg-white border border-neutral-200 rounded-lg p-8 text-center text-xs text-neutral-500">
              {resource.file_url
                ? "Click 'Open / Download' above to view this file."
                : "No preview content available."}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 19. GLOBAL ADMIN BACKEND MODAL (RESOURCES, SPONSORS & SUPABASE SETUP)
// ============================================================================
function AdminBackendModal({
  sb,
  supabaseCfg,
  onSaveSupabaseCfg,
  localPin,
  resources,
  setResources,
  sponsors,
  setSponsors,
  subjects,
  onRefreshCloud,
  onClose,
  pushToast,
}) {
  const [adminToken, setAdminToken] = useState(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [adminTab, setAdminTab] = useState("resources"); // resources | sponsors | setup

  // Auth form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pinAttempt, setPinAttempt] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Resource form
  const [editingResId, setEditingResId] = useState(null);
  const [resForm, setResForm] = useState({
    title: "",
    subject: subjects[0]?.code || "CS301",
    semester: "Semester 5",
    category: "PYQ Papers",
    notes: "",
  });
  const [resFile, setResFile] = useState(null);
  const [resSaving, setResSaving] = useState(false);

  // Sponsor form
  const [editingSpId, setEditingSpId] = useState(null);
  const [spForm, setSpForm] = useState({
    name: "",
    tagline: "",
    link_url: "",
    image_url: "",
    is_active: true,
  });

  // Supabase config form
  const [cfgUrl, setCfgUrl] = useState(supabaseCfg.url);
  const [cfgKey, setCfgKey] = useState(supabaseCfg.anonKey);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (sb.isConfigured) {
      setAuthLoading(true);
      try {
        const res = await sb.signInWithPassword(email.trim(), password);
        if (!res?.access_token) throw new Error("Invalid admin credentials.");
        setAdminToken(res.access_token);
        setIsUnlocked(true);
        pushToast("Admin authenticated via Supabase.");
      } catch (err) {
        setAuthError(err.message || "Supabase admin login failed.");
      } finally {
        setAuthLoading(false);
      }
    } else {
      if (pinAttempt.trim() === String(localPin)) {
        setIsUnlocked(true);
        pushToast("Offline Admin unlocked.");
      } else {
        setAuthError("Incorrect local Admin PIN (default: 1234).");
      }
    }
  };

  const handleSaveResource = async (e) => {
    e.preventDefault();
    if (!resForm.title.trim()) return;
    setResSaving(true);
    try {
      const existing = editingResId ? resources.find((r) => r.id === editingResId) : null;
      let fileMeta = {
        file_path: existing?.file_path || "",
        file_url: existing?.file_url || "",
        file_name: existing?.file_name || "",
        file_size: existing?.file_size || 0,
      };

      if (resFile) {
        if (sb.isConfigured && adminToken) {
          if (existing?.file_path) {
            await sb.deleteFile(existing.file_path, adminToken).catch(() => {});
          }
          const path = `${resForm.subject}/${Date.now()}_${resFile.name.replace(/\s+/g, "_")}`;
          fileMeta = await sb.uploadFile(resFile, path, adminToken);
        } else {
          // Local offline preview URL
          fileMeta = {
            file_path: "",
            file_url: URL.createObjectURL(resFile),
            file_name: resFile.name,
            file_size: resFile.size,
          };
        }
      }

      const payload = { ...resForm, ...fileMeta };

      if (sb.isConfigured && adminToken) {
        if (editingResId) {
          const updated = await sb.updateResource(editingResId, payload, adminToken);
          setResources((prev) => prev.map((r) => (r.id === editingResId ? updated : r)));
          pushToast("Cloud resource updated.");
        } else {
          const inserted = await sb.insertResource(payload, adminToken);
          setResources((prev) => [inserted, ...prev]);
          pushToast("Resource uploaded to Supabase.");
        }
      } else {
        if (editingResId) {
          setResources((prev) =>
            prev.map((r) => (r.id === editingResId ? { ...r, ...payload } : r))
          );
          pushToast("Local resource updated.");
        } else {
          setResources((prev) => [
            { id: uid("res"), ...payload, created_at: new Date().toISOString() },
            ...prev,
          ]);
          pushToast("Resource saved locally.");
        }
      }

      setEditingResId(null);
      setResForm({
        title: "",
        subject: subjects[0]?.code || "CS301",
        semester: "Semester 5",
        category: "PYQ Papers",
        notes: "",
      });
      setResFile(null);
    } catch (err) {
      pushToast(err.message || "Failed to save resource.", "error");
    } finally {
      setResSaving(false);
    }
  };

  const handleDeleteResource = async (res) => {
    try {
      if (sb.isConfigured && adminToken) {
        if (res.file_path) await sb.deleteFile(res.file_path, adminToken).catch(() => {});
        await sb.deleteResource(res.id, adminToken);
      }
      setResources((prev) => prev.filter((r) => r.id !== res.id));
      pushToast("Resource deleted.");
    } catch (err) {
      pushToast(err.message || "Delete failed.", "error");
    }
  };

  const handleSaveSponsor = async (e) => {
    e.preventDefault();
    if (!spForm.name.trim() || !spForm.tagline.trim()) return;
    try {
      if (sb.isConfigured && adminToken) {
        if (editingSpId) {
          const updated = await sb.updateSponsor(editingSpId, spForm, adminToken);
          setSponsors((prev) => prev.map((s) => (s.id === editingSpId ? updated : s)));
        } else {
          const inserted = await sb.insertSponsor(spForm, adminToken);
          setSponsors((prev) => [inserted, ...prev]);
        }
      } else {
        if (editingSpId) {
          setSponsors((prev) =>
            prev.map((s) => (s.id === editingSpId ? { ...s, ...spForm } : s))
          );
        } else {
          setSponsors((prev) => [
            { id: uid("sp"), ...spForm, created_at: new Date().toISOString() },
            ...prev,
          ]);
        }
      }
      setEditingSpId(null);
      setSpForm({ name: "", tagline: "", link_url: "", image_url: "", is_active: true });
      pushToast("Sponsor saved.");
    } catch (err) {
      pushToast(err.message || "Failed to save sponsor.", "error");
    }
  };

  const toggleSponsorActive = async (sp) => {
    const nextVal = !sp.is_active;
    try {
      if (sb.isConfigured && adminToken) {
        await sb.updateSponsor(sp.id, { is_active: nextVal }, adminToken);
      }
      setSponsors((prev) =>
        prev.map((s) => (s.id === sp.id ? { ...s, is_active: nextVal } : s))
      );
      pushToast(nextVal ? "Sponsor activated." : "Sponsor paused.");
    } catch (err) {
      pushToast(err.message || "Update failed.", "error");
    }
  };

  const deleteSponsor = async (sp) => {
    try {
      if (sb.isConfigured && adminToken) {
        await sb.deleteSponsor(sp.id, adminToken);
      }
      setSponsors((prev) => prev.filter((s) => s.id !== sp.id));
      pushToast("Sponsor deleted.");
    } catch (err) {
      pushToast(err.message || "Delete failed.", "error");
    }
  };

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SETUP);
      pushToast("SQL setup script copied to clipboard.");
    } catch {
      pushToast("Copy failed — select and copy manually.", "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-neutral-900" />
            <div>
              <h3 className="text-sm font-semibold text-neutral-900">BITMate Admin Backend</h3>
              <p className="text-[11px] text-neutral-500">
                {sb.isConfigured
                  ? `Connected to ${sb.baseUrl}`
                  : "Offline Mode (Local Storage Fallback)"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Gate or Tabs */}
        {!isUnlocked ? (
          <div className="p-6 max-w-sm mx-auto w-full space-y-4">
            <div className="text-center space-y-1">
              <div className="w-10 h-10 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center mx-auto">
                <Lock className="w-4 h-4 text-neutral-800" />
              </div>
              <h4 className="text-sm font-semibold text-neutral-900">
                {sb.isConfigured ? "Supabase Admin Sign-In" : "Local Admin PIN"}
              </h4>
              <p className="text-xs text-neutral-500">
                {sb.isConfigured
                  ? "Sign in with your Supabase Admin Email & Password so Postgres RLS verifies your Admin UID."
                  : "Enter local fallback Admin PIN (default: 1234)."}
              </p>
            </div>

            <form onSubmit={handleAdminLogin} className="space-y-3">
              {sb.isConfigured ? (
                <>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                    required
                  />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                    required
                  />
                </>
              ) : (
                <input
                  type="password"
                  value={pinAttempt}
                  onChange={(e) => setPinAttempt(e.target.value)}
                  placeholder="Enter PIN (1234)"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono text-center tracking-widest"
                  required
                />
              )}
              {authError && <p className="text-xs text-red-600">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
              >
                {authLoading ? "Verifying..." : "Unlock Admin"}
              </button>
            </form>

            <button
              onClick={() => {
                setIsUnlocked(true);
                setAdminTab("setup");
              }}
              className="w-full text-center text-[11px] text-neutral-500 hover:underline"
            >
              Open Supabase Setup Guide →
            </button>
          </div>
        ) : (
          <>
            {/* Admin Tabs */}
            <div className="px-5 pt-3 border-b border-neutral-200 flex gap-2 bg-neutral-50">
              {[
                { id: "resources", label: "PYQs & Notes", icon: FileText },
                { id: "sponsors", label: "Sponsors & Banners", icon: Megaphone },
                { id: "setup", label: "Supabase Setup", icon: Database },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => setAdminTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                      adminTab === t.id
                        ? "border-neutral-900 text-neutral-900"
                        : "border-transparent text-neutral-500 hover:text-neutral-800"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>

            {/* Admin Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* TAB 1: RESOURCES */}
              {adminTab === "resources" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleSaveResource}
                    className="lg:col-span-5 bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3 self-start"
                  >
                    <h4 className="text-xs font-semibold text-neutral-900">
                      {editingResId ? "Edit Resource" : "Upload New PYQ / Note"}
                    </h4>
                    <input
                      type="text"
                      value={resForm.title}
                      onChange={(e) => setResForm({ ...resForm, title: e.target.value })}
                      placeholder="Title (e.g., CS301 Mid-Sem 2025)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={resForm.subject}
                        onChange={(e) => setResForm({ ...resForm, subject: e.target.value })}
                        placeholder="Subject Code"
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        required
                      />
                      <input
                        type="text"
                        value={resForm.semester}
                        onChange={(e) => setResForm({ ...resForm, semester: e.target.value })}
                        placeholder="Semester 5"
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                        required
                      />
                    </div>
                    <select
                      value={resForm.category}
                      onChange={(e) => setResForm({ ...resForm, category: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                    >
                      {RESOURCE_CATEGORIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <textarea
                      rows={4}
                      value={resForm.notes}
                      onChange={(e) => setResForm({ ...resForm, notes: e.target.value })}
                      placeholder="Inline notes, formulas, or description..."
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                    <div>
                      <label className="block text-[11px] text-neutral-600 mb-1">
                        PDF / File Attachment (uploads to `{STORAGE_BUCKET}`)
                      </label>
                      <input
                        type="file"
                        onChange={(e) => setResFile(e.target.files?.[0] || null)}
                        className="w-full text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={resSaving}
                        className="flex-1 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
                      >
                        {resSaving ? "Saving..." : editingResId ? "Update Resource" : "Publish Resource"}
                      </button>
                      {editingResId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingResId(null);
                            setResForm({
                              title: "",
                              subject: subjects[0]?.code || "CS301",
                              semester: "Semester 5",
                              category: "PYQ Papers",
                              notes: "",
                            });
                            setResFile(null);
                          }}
                          className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-7 space-y-2.5">
                    {resources.map((r) => (
                      <div
                        key={r.id}
                        className="border border-neutral-200 rounded-xl p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono text-neutral-500">
                            {r.subject} • {r.category} • {r.semester}
                          </span>
                          <p className="text-xs font-semibold text-neutral-900 truncate">
                            {r.title}
                          </p>
                          <p className="text-[11px] font-mono text-neutral-500">
                            {r.file_name || "No file"} • {formatBytes(r.file_size)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setEditingResId(r.id);
                              setResForm({
                                title: r.title,
                                subject: r.subject,
                                semester: r.semester,
                                category: r.category,
                                notes: r.notes || "",
                              });
                            }}
                            className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteResource(r)}
                            className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 2: SPONSORS & BANNERS */}
              {adminTab === "sponsors" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleSaveSponsor}
                    className="lg:col-span-5 bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3 self-start"
                  >
                    <h4 className="text-xs font-semibold text-neutral-900">
                      {editingSpId ? "Edit Sponsor Banner" : "Add Sponsor Banner"}
                    </h4>
                    <input
                      type="text"
                      value={spForm.name}
                      onChange={(e) => setSpForm({ ...spForm, name: e.target.value })}
                      placeholder="Sponsor Name"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      required
                    />
                    <textarea
                      rows={2}
                      value={spForm.tagline}
                      onChange={(e) => setSpForm({ ...spForm, tagline: e.target.value })}
                      placeholder="Short monochrome-friendly tagline..."
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      required
                    />
                    <input
                      type="url"
                      value={spForm.link_url}
                      onChange={(e) => setSpForm({ ...spForm, link_url: e.target.value })}
                      placeholder="External Link URL (https://...)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                    <input
                      type="url"
                      value={spForm.image_url}
                      onChange={(e) => setSpForm({ ...spForm, image_url: e.target.value })}
                      placeholder="Optional Logo / Image URL"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                    <label className="flex items-center gap-2 text-xs text-neutral-700">
                      <input
                        type="checkbox"
                        checked={spForm.is_active}
                        onChange={(e) => setSpForm({ ...spForm, is_active: e.target.checked })}
                        className="accent-neutral-900"
                      />
                      Active on Dashboard & PYQs page
                    </label>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                    >
                      {editingSpId ? "Update Sponsor" : "Save Sponsor"}
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-2.5">
                    {sponsors.map((sp) => (
                      <div
                        key={sp.id}
                        className="border border-neutral-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                sp.is_active
                                  ? "bg-neutral-900 text-white"
                                  : "bg-neutral-100 text-neutral-500"
                              }`}
                            >
                              {sp.is_active ? "ACTIVE" : "PAUSED"}
                            </span>
                            <p className="text-xs font-semibold text-neutral-900 truncate">
                              {sp.name}
                            </p>
                          </div>
                          <p className="text-xs text-neutral-600 mt-1 line-clamp-1">{sp.tagline}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => toggleSponsorActive(sp)}
                            className="px-2.5 py-1 rounded-md border border-neutral-200 text-[11px] font-medium hover:bg-neutral-50"
                          >
                            {sp.is_active ? "Pause" : "Activate"}
                          </button>
                          <button
                            onClick={() => {
                              setEditingSpId(sp.id);
                              setSpForm({
                                name: sp.name,
                                tagline: sp.tagline,
                                link_url: sp.link_url || "",
                                image_url: sp.image_url || "",
                                is_active: Boolean(sp.is_active),
                              });
                            }}
                            className="p-1.5 rounded-md text-neutral-500 hover:bg-neutral-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteSponsor(sp)}
                            className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {sponsors.length === 0 && (
                      <p className="text-xs text-neutral-500 text-center py-8">
                        No sponsors configured.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: SUPABASE SETUP & SQL GUIDE */}
              {adminTab === "setup" && (
                <div className="space-y-4">
                  <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3">
                    <h4 className="text-xs font-semibold text-neutral-900">
                      Runtime Supabase Connection
                    </h4>
                    <p className="text-[11px] text-neutral-600">
                      URLs are automatically normalized to base origin (stripping{" "}
                      <code className="font-mono">/rest/v1</code>) to prevent PGRST125 errors.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={cfgUrl}
                        onChange={(e) => setCfgUrl(e.target.value)}
                        placeholder="https://xxxx.supabase.co"
                        className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                      />
                      <input
                        type="password"
                        value={cfgKey}
                        onChange={(e) => setCfgKey(e.target.value)}
                        placeholder="Supabase Anon Public Key"
                        className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          onSaveSupabaseCfg({
                            url: normalizeSupabaseUrl(cfgUrl),
                            anonKey: cfgKey.trim(),
                          });
                          setTimeout(onRefreshCloud, 200);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                      >
                        Save & Connect
                      </button>
                      <button
                        onClick={() => {
                          setCfgUrl("");
                          setCfgKey("");
                          onSaveSupabaseCfg({ url: "", anonKey: "" });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-700 hover:bg-neutral-50"
                      >
                        Clear (Offline Mode)
                      </button>
                    </div>
                  </div>

                  <div className="border border-neutral-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-900">
                        1-Click Copyable SQL Setup Guide
                      </span>
                      <button
                        onClick={copySql}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy SQL
                      </button>
                    </div>
                    <pre className="p-4 text-[11px] font-mono text-neutral-800 bg-white overflow-x-auto max-h-72 leading-relaxed">
                      {SUPABASE_SQL_SETUP}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
