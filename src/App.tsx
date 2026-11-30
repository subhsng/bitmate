const DEFAULT_SUPABASE_URL = "https://kevwqyibeycbirbushfn.supabase.co/rest/v1/";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_s3H5tRT7Mzx7KLo7dO89Jg_7Ngwcl3Z";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  LayoutDashboard,
  Calendar,
  Sliders,
  GraduationCap,
  BookOpen,
  User,
  Shield,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  AlertTriangle,
  Download,
  Upload,
  FileText,
  ExternalLink,
  Copy,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  LogIn,
  LogOut,
  Cloud,
  CloudOff,
  RefreshCw,
  Megaphone,
  Database,
  ArrowLeft,
  Lock,
  Mail,
  Smartphone,
  CheckCircle2,
  Filter,
  Folder,
  FolderOpen,
} from "lucide-react";

// ============================================================================
// 1. SUPABASE CONFIGURATION (Pre-fill before deploying, or leave blank for offline)
// ============================================================================
const DEFAULT_SUPABASE_URL = "";
const DEFAULT_SUPABASE_ANON_KEY = "";

const STORAGE_BUCKET = "pyq-notes";
const STORAGE_KEY = "bitmate_workspace_v3";
const RESOURCES_KEY = "bitmate_local_resources_v3";
const SPONSORS_KEY = "bitmate_local_sponsors_v3";
const SITE_SETTINGS_KEY = "bitmate_site_settings_v3";
const AUTH_KEY = "bitmate_auth_session_v3";
const SUPABASE_CFG_KEY = "bitmate_supabase_cfg_v3";
const PWA_DISMISSED_KEY = "bitmate_pwa_banner_dismissed_v3";

const WEEKDAYS = [
  { id: 1, short: "Mon", label: "Monday" },
  { id: 2, short: "Tue", label: "Tuesday" },
  { id: 3, short: "Wed", label: "Wednesday" },
  { id: 4, short: "Thu", label: "Thursday" },
  { id: 5, short: "Fri", label: "Friday" },
  { id: 6, short: "Sat", label: "Saturday" },
];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const RESOURCE_CATEGORIES = ["PYQ", "Notes", "Lab Manual", "Books"];

function normalizeResourceCategory(raw) {
  const val = (raw || "").trim().toLowerCase();
  if (val === "pyq" || val === "pyq papers" || val === "pyqs") return "PYQ";
  if (val === "notes" || val === "lecture notes") return "Notes";
  if (val === "lab manual" || val === "lab manuals") return "Lab Manual";
  if (val === "books" || val === "book" || val === "formula sheets") return "Books";
  return "Notes";
}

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

// ============================================================================
// 2. DATE, MATH & FORMAT UTILITIES
// ============================================================================
function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function formatDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateKey(dateStr) {
  if (!dateStr) return new Date();
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(dateStr, days) {
  const dt = parseDateKey(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatDateKey(dt);
}

function daysBetween(startStr, endStr) {
  const a = parseDateKey(startStr);
  const b = parseDateKey(endStr);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function formatShortDate(dateStr) {
  const dt = parseDateKey(dateStr);
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function formatFullDate(dateStr) {
  const dt = parseDateKey(dateStr);
  return dt.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

function calcSafeBunksNow(present, total, threshold) {
  if (total <= 0) return 0;
  const pct = (present / total) * 100;
  if (pct < threshold) return 0;
  return Math.max(0, Math.floor((present * 100) / threshold - total));
}

function calcRecoveryClasses(present, total, threshold) {
  if (total <= 0) return 0;
  const pct = (present / total) * 100;
  if (pct >= threshold) return 0;
  const denom = 100 - threshold;
  if (denom <= 0) return 0;
  return Math.max(0, Math.ceil((threshold * total - 100 * present) / denom));
}

// ============================================================================
// 3. ZERO-DEPENDENCY SUPABASE REST / AUTH / STORAGE ADAPTER
// ============================================================================
function createSupabaseAdapter(rawUrl, rawAnonKey) {
  const baseUrl = normalizeSupabaseUrl(rawUrl);
  const anonKey = (rawAnonKey || "").trim();
  const isConfigured = Boolean(baseUrl && anonKey);

  function headers(accessToken = null, extra = {}) {
    return {
      apikey: anonKey,
      Authorization: `Bearer ${accessToken || anonKey}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  async function req(path, options = {}) {
    if (!isConfigured) throw new Error("Supabase is not configured.");
    const res = await fetch(`${baseUrl}${path}`, options);
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const msg =
        (data && (data.msg || data.message || data.error_description || data.error)) ||
        `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  return {
    baseUrl,
    anonKey,
    isConfigured,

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

    async upsertWorkspace({ userId, username, workspaceData }, accessToken) {
      const res = await req("/rest/v1/student_workspaces?on_conflict=user_id", {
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
      return Array.isArray(res) ? res[0] : res;
    },

    async fetchResources() {
      return req("/rest/v1/resources?select=*&order=created_at.desc", {
        method: "GET",
        headers: headers(),
      });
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

    async uploadFile(file, accessToken) {
      if (!isConfigured) throw new Error("Supabase is not configured.");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `${Date.now()}_${safeName}`;
      const uploadUrl = `${baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodeURIComponent(filePath)}`;
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${accessToken || anonKey}`,
          "Content-Type": file.type || "application/octet-stream",
          "x-upsert": "true",
        },
        body: file,
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `Upload failed (${res.status})`);
      }
      const publicUrl = `${baseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${encodeURIComponent(filePath)}`;
      return { filePath, publicUrl, fileName: file.name, fileSize: file.size };
    },

    async deleteFile(filePath, accessToken) {
      if (!filePath || !isConfigured) return;
      await fetch(`${baseUrl}/storage/v1/object/${STORAGE_BUCKET}`, {
        method: "DELETE",
        headers: headers(accessToken),
        body: JSON.stringify({ prefixes: [filePath] }),
      }).catch(() => {});
    },

    async fetchSponsors() {
      return req("/rest/v1/sponsors?select=*&order=created_at.desc", {
        method: "GET",
        headers: headers(),
      });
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

    async fetchSiteSettings() {
      const rows = await req("/rest/v1/site_settings?id=eq.main&select=*", {
        method: "GET",
        headers: headers(),
      });
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    },

    async upsertSiteSettings(row, accessToken) {
      const res = await req("/rest/v1/site_settings?on_conflict=id", {
        method: "POST",
        headers: headers(accessToken, {
          Prefer: "resolution=merge-duplicates,return=representation",
        }),
        body: JSON.stringify({
          id: "main",
          creator_name: row.creator_name || "",
          creator_tagline: row.creator_tagline || "",
          contact_email: row.contact_email || "",
          updated_at: new Date().toISOString(),
        }),
      });
      return Array.isArray(res) ? res[0] : res;
    },
  };
}

// ============================================================================
// 4. BLANK INITIAL WORKSPACE GENERATOR (No Sample Data)
// ============================================================================
function createBlankWorkspace() {
  const today = formatDateKey(new Date());
  const semEnd = addDays(today, 110);

  return {
    profile: {
      handle: "student",
      threshold: 75,
      localAdminPin: "1234",
      priorCredits: 0,
      priorCgpa: 0,
    },
    activeSemesterId: "sem_1",
    semesters: [
      {
        id: "sem_1",
        name: "Current Semester",
        startDate: today,
        endDate: semEnd,
        subjects: [],
        timetable: [],
        overrides: {},
        exams: [],
        tasks: [],
      },
    ],
  };
}

function createBlankResources() {
  return [];
}

function createBlankSponsors() {
  return [];
}

function createBlankSiteSettings() {
  return {
    id: "main",
    creator_name: "",
    creator_tagline: "",
    contact_email: "",
  };
}

// ============================================================================
// 5. DEFAULT-PRESENT ATTENDANCE ENGINE
// ============================================================================
function computeSemesterStats(semester, threshold) {
  const today = formatDateKey(new Date());
  const start = semester.startDate || today;
  const effectiveEnd = semester.endDate && semester.endDate < today ? semester.endDate : today;

  const subjectMap = {};
  for (const sub of semester.subjects) {
    subjectMap[sub.id] = {
      subject: sub,
      present: 0,
      absent: 0,
      cancelled: 0,
      held: 0,
      pct: 100,
      safeBunksNow: 0,
      recoveryNeeded: 0,
      tentativeTotal: Math.max(1, Number(sub.tentativeTotalClasses) || 36),
      maxAllowedLeaves: 0,
      remainingLeaves: 0,
      remainingToHold: 0,
      minPresentNeeded: 0,
      lecturePresent: 0,
      lectureHeld: 0,
      labPresent: 0,
      labHeld: 0,
      trendPoints: [],
    };
  }

  const historyByDate = {};
  const daySummary = {};
  const allEntries = [];

  if (start <= effectiveEnd && semester.timetable.length > 0) {
    let cursor = start;
    let safetyCounter = 0;
    while (cursor <= effectiveEnd && safetyCounter < 400) {
      safetyCounter++;
      const dow = parseDateKey(cursor).getDay();
      const daySlots = semester.timetable
        .filter((sl) => sl.day === dow)
        .sort((a, b) => (a.start || "").localeCompare(b.start || ""));

      if (daySlots.length > 0) {
        const dayOverrides = semester.overrides?.[cursor] || {};
        const dateItems = [];
        let dayAbsent = 0;
        let dayCancelled = 0;
        let dayPresent = 0;

        for (const slot of daySlots) {
          const stat = subjectMap[slot.subjectId];
          if (!stat) continue;
          const status = dayOverrides[slot.id] || "present";

          if (status === "present") {
            stat.present += 1;
            stat.held += 1;
            dayPresent += 1;
            if (slot.type === "Lab") {
              stat.labPresent += 1;
              stat.labHeld += 1;
            } else {
              stat.lecturePresent += 1;
              stat.lectureHeld += 1;
            }
          } else if (status === "absent") {
            stat.absent += 1;
            stat.held += 1;
            dayAbsent += 1;
            if (slot.type === "Lab") {
              stat.labHeld += 1;
            } else {
              stat.lectureHeld += 1;
            }
          } else {
            stat.cancelled += 1;
            dayCancelled += 1;
          }

          if (status !== "cancelled") {
            const runningPct = stat.held > 0 ? (stat.present / stat.held) * 100 : 100;
            stat.trendPoints.push({
              date: cursor,
              pct: runningPct,
              status,
              slotId: slot.id,
            });
          }

          const entry = {
            date: cursor,
            slot,
            subject: stat.subject,
            status,
          };
          dateItems.push(entry);
          allEntries.push(entry);
        }

        if (dateItems.length > 0) {
          historyByDate[cursor] = dateItems;
          if (dayCancelled === dateItems.length) {
            daySummary[cursor] = "cancelled";
          } else if (dayAbsent > 0) {
            daySummary[cursor] = "absent";
          } else if (dayPresent > 0) {
            daySummary[cursor] = "present";
          }
        }
      }

      cursor = addDays(cursor, 1);
    }
  }

  let totalPresent = 0;
  let totalHeld = 0;
  let totalAbsent = 0;
  let totalRemainingLeaves = 0;
  let totalSafeBunksNow = 0;
  const lowSubjects = [];

  for (const sub of semester.subjects) {
    const st = subjectMap[sub.id];
    st.pct = st.held > 0 ? (st.present / st.held) * 100 : 100;
    st.safeBunksNow = calcSafeBunksNow(st.present, st.held, threshold);
    st.recoveryNeeded = calcRecoveryClasses(st.present, st.held, threshold);

    const minPresent = Math.ceil((threshold / 100) * st.tentativeTotal);
    st.minPresentNeeded = minPresent;
    st.maxAllowedLeaves = Math.max(0, st.tentativeTotal - minPresent);
    st.remainingLeaves = st.maxAllowedLeaves - st.absent;
    st.remainingToHold = Math.max(0, st.tentativeTotal - st.held);

    totalPresent += st.present;
    totalHeld += st.held;
    totalAbsent += st.absent;
    totalRemainingLeaves += Math.max(0, st.remainingLeaves);
    totalSafeBunksNow += st.safeBunksNow;

    if ((st.held > 0 && st.pct < threshold) || (st.held > 0 && st.safeBunksNow === 0)) {
      lowSubjects.push(st);
    }
  }

  const overallPct = totalHeld > 0 ? (totalPresent / totalHeld) * 100 : 100;

  return {
    today,
    subjectMap,
    historyByDate,
    daySummary,
    allEntries,
    totalPresent,
    totalHeld,
    totalAbsent,
    overallPct,
    totalRemainingLeaves,
    totalSafeBunksNow,
    lowSubjects,
  };
}

// ============================================================================
// 6. SQL SETUP GUIDE FOR SUPABASE ADMIN PANEL
// ============================================================================
const SUPABASE_SQL_SETUP = `-- BITMate Supabase Schema, Permissions & Row-Level Security Setup
-- Run this in your Supabase SQL Editor

-- 0. Set your Admin email (ONLY edit this one line!)
create or replace function public.is_bitmate_admin()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = lower('your-admin-email@gmail.com');
$$;

grant usage on schema public to anon, authenticated;
grant execute on function public.is_bitmate_admin() to anon, authenticated;

-- 1. Student Workspaces (Cross-device sync for User ID + PIN accounts)
create table if not exists public.student_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  workspace_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on table public.student_workspaces to authenticated;
alter table public.student_workspaces enable row level security;

drop policy if exists "Students manage own workspace" on public.student_workspaces;
create policy "Students manage own workspace"
  on public.student_workspaces
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. PYQs, Notes, Lab Manuals & Books Table ("resources")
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

grant select on table public.resources to anon, authenticated;
grant insert, update, delete on table public.resources to authenticated;
alter table public.resources enable row level security;

drop policy if exists "Anyone can read resources" on public.resources;
create policy "Anyone can read resources"
  on public.resources for select using (true);

drop policy if exists "Admin manages resources" on public.resources;
create policy "Admin manages resources"
  on public.resources for all
  to authenticated
  using (public.is_bitmate_admin())
  with check (public.is_bitmate_admin());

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

grant select on table public.sponsors to anon, authenticated;
grant insert, update, delete on table public.sponsors to authenticated;
alter table public.sponsors enable row level security;

drop policy if exists "Anyone can read sponsors" on public.sponsors;
create policy "Anyone can read sponsors"
  on public.sponsors for select using (true);

drop policy if exists "Admin manages sponsors" on public.sponsors;
create policy "Admin manages sponsors"
  on public.sponsors for all
  to authenticated
  using (public.is_bitmate_admin())
  with check (public.is_bitmate_admin());

-- 4. Site Settings (Creator Credit & Contact Email)
create table if not exists public.site_settings (
  id text primary key default 'main',
  creator_name text not null default '',
  creator_tagline text not null default '',
  contact_email text not null default '',
  updated_at timestamptz not null default now()
);

grant select on table public.site_settings to anon, authenticated;
grant insert, update, delete on table public.site_settings to authenticated;
alter table public.site_settings enable row level security;

drop policy if exists "Anyone can read site_settings" on public.site_settings;
create policy "Anyone can read site_settings"
  on public.site_settings for select using (true);

drop policy if exists "Admin manages site_settings" on public.site_settings;
create policy "Admin manages site_settings"
  on public.site_settings for all
  to authenticated
  using (public.is_bitmate_admin())
  with check (public.is_bitmate_admin());

-- 5. Public Storage Bucket for PDFs
insert into storage.buckets (id, name, public)
values ('pyq-notes', 'pyq-notes', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read pyq-notes" on storage.objects;
create policy "Public read pyq-notes"
  on storage.objects for select
  using (bucket_id = 'pyq-notes');

drop policy if exists "Admin upload/delete pyq-notes" on storage.objects;
create policy "Admin upload/delete pyq-notes"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'pyq-notes' and public.is_bitmate_admin())
  with check (bucket_id = 'pyq-notes' and public.is_bitmate_admin());

-- 6. Reload PostgREST schema cache
notify pgrst, 'reload schema';
`;

// ============================================================================
// 7. REUSABLE UI COMPONENTS
// ============================================================================
function CreatorCreditBanner({ siteSettings, compact = false }) {
  const hasName = Boolean(siteSettings?.creator_name?.trim());
  const hasEmail = Boolean(siteSettings?.contact_email?.trim());
  if (!hasName && !hasEmail) return null;

  if (compact) {
    return (
      <div className="px-3 py-2 text-[11px] text-neutral-500 border-t border-neutral-200 space-y-0.5">
        {hasName && (
          <p className="truncate">
            Built by <span className="font-medium text-neutral-800">{siteSettings.creator_name}</span>
          </p>
        )}
        {hasEmail && (
          <a
            href={`mailto:${siteSettings.contact_email}`}
            className="inline-flex items-center gap-1 font-mono text-[10px] text-neutral-600 hover:text-neutral-900 hover:underline truncate max-w-full"
          >
            <Mail className="w-3 h-3 shrink-0" />
            <span className="truncate">{siteSettings.contact_email}</span>
          </a>
        )}
      </div>
    );
  }

  return (
    <footer className="bg-white border border-neutral-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-600">
      <div className="min-w-0">
        {hasName && (
          <span className="font-medium text-neutral-900">
            Built by {siteSettings.creator_name}
          </span>
        )}
        {siteSettings?.creator_tagline?.trim() && (
          <span className="text-neutral-500">
            {hasName ? " · " : ""}
            {siteSettings.creator_tagline}
          </span>
        )}
      </div>
      {hasEmail && (
        <a
          href={`mailto:${siteSettings.contact_email}`}
          className="inline-flex items-center gap-1.5 font-mono text-xs text-neutral-800 hover:underline shrink-0"
        >
          <Mail className="w-3.5 h-3.5 text-neutral-500" />
          {siteSettings.contact_email}
        </a>
      )}
    </footer>
  );
}

function StatusPill({ status, onClick, active = false, compact = false }) {
  const styles = {
    present: active
      ? "bg-neutral-900 text-white border-neutral-900"
      : "bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400",
    absent: active
      ? "bg-red-600 text-white border-red-600"
      : "bg-white text-neutral-600 border-neutral-200 hover:border-red-300 hover:text-red-700",
    cancelled: active
      ? "bg-neutral-200 text-neutral-900 border-neutral-300"
      : "bg-white text-neutral-500 border-neutral-200 hover:border-neutral-300",
  };
  const labels = {
    present: "Present",
    absent: "Cut",
    cancelled: "Off",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`border rounded-md font-medium transition-colors ${
        compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"
      } ${styles[status]}`}
    >
      {labels[status]}
    </button>
  );
}

function SponsorCard({ sponsor }) {
  if (!sponsor) return null;
  const content = (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center justify-between gap-4 hover:border-neutral-300 transition-colors">
      <div className="flex items-center gap-3.5 min-w-0">
        {sponsor.image_url ? (
          <img
            src={sponsor.image_url}
            alt={sponsor.name}
            className="w-10 h-10 rounded-lg object-cover border border-neutral-200 grayscale"
          />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4 text-neutral-600" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200">
              Sponsored
            </span>
            <p className="text-sm font-semibold text-neutral-900 truncate">{sponsor.name}</p>
          </div>
          <p className="text-xs text-neutral-500 truncate mt-0.5">{sponsor.tagline}</p>
        </div>
      </div>
      {sponsor.link_url && (
        <ExternalLink className="w-4 h-4 text-neutral-400 shrink-0" />
      )}
    </div>
  );

  if (sponsor.link_url) {
    return (
      <a href={sponsor.link_url} target="_blank" rel="noopener noreferrer" className="block">
        {content}
      </a>
    );
  }
  return content;
}

function AttendanceTrendSvg({ points, threshold }) {
  const width = 560;
  const height = 180;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  if (!points || points.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center border border-dashed border-neutral-200 rounded-lg text-xs text-neutral-400">
        No held classes recorded yet to plot a trend line.
      </div>
    );
  }

  const minY = Math.max(0, Math.min(threshold - 15, ...points.map((p) => p.pct)) - 5);
  const maxY = 100;
  const rangeY = Math.max(10, maxY - minY);

  const xFor = (idx) =>
    points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
  const yFor = (val) => padT + ((maxY - val) / rangeY) * plotH;

  const polyline = points.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.pct).toFixed(1)}`).join(" ");
  const threshY = yFor(threshold);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto min-w-[320px]"
        role="img"
        aria-label="Cumulative attendance trend"
      >
        {[100, threshold, Math.round(minY)].map((tick, idx) => {
          const y = yFor(tick);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke={tick === threshold ? "#737373" : "#e5e7eb"}
                strokeDasharray={tick === threshold ? "4 4" : "0"}
                strokeWidth={tick === threshold ? "1.2" : "1"}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9"
                fill="#737373"
                className="font-mono"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#171717"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />

        {points.map((p, i) => (
          <circle
            key={`${p.date}_${p.slotId}_${i}`}
            cx={xFor(i)}
            cy={yFor(p.pct)}
            r={p.status === "absent" ? 3.5 : 2.2}
            fill={p.status === "absent" ? "#dc2626" : "#171717"}
            stroke="#ffffff"
            strokeWidth="1"
          >
            <title>{`${p.date}: ${p.pct.toFixed(1)}% (${p.status})`}</title>
          </circle>
        ))}

        <text x={padL} y={height - 6} fontSize="9" fill="#737373" className="font-mono">
          {formatShortDate(points[0].date)}
        </text>
        <text
          x={width - padR}
          y={height - 6}
          textAnchor="end"
          fontSize="9"
          fill="#737373"
          className="font-mono"
        >
          {formatShortDate(points[points.length - 1].date)}
        </text>
        <text
          x={width - padR}
          y={Math.max(12, threshY - 5)}
          textAnchor="end"
          fontSize="9"
          fill="#525252"
          className="font-mono"
        >
          Target {threshold}%
        </text>
      </svg>
    </div>
  );
}

// ============================================================================
// 8. MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // ---- Supabase Config (Defaults + Local Runtime Override) ----
  const [supabaseCfg, setSupabaseCfg] = useState(() => {
    try {
      const saved = localStorage.getItem(SUPABASE_CFG_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          url: parsed.url || DEFAULT_SUPABASE_URL,
          anonKey: parsed.anonKey || DEFAULT_SUPABASE_ANON_KEY,
        };
      }
    } catch {}
    return {
      url: DEFAULT_SUPABASE_URL,
      anonKey: DEFAULT_SUPABASE_ANON_KEY,
    };
  });

  const sb = useMemo(
    () => createSupabaseAdapter(supabaseCfg.url, supabaseCfg.anonKey),
    [supabaseCfg.url, supabaseCfg.anonKey]
  );

  // ---- Workspace State ----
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
      // Fallback to blank workspace
    }
    return createBlankWorkspace();
  });

  // ---- Resources, Sponsors & Site Settings State (Cloud + Offline Fallback) ----
  const [resources, setResources] = useState(() => {
    try {
      const saved = localStorage.getItem(RESOURCES_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return createBlankResources();
  });

  const [sponsors, setSponsors] = useState(() => {
    try {
      const saved = localStorage.getItem(SPONSORS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return createBlankSponsors();
  });

  const [siteSettings, setSiteSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(SITE_SETTINGS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return createBlankSiteSettings();
  });

  // ---- Student Auth Session ----
  const [authSession, setAuthSession] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTH_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });
  const [syncState, setSyncState] = useState("idle"); // idle | syncing | synced | error

  // ---- Navigation & Modals ----
  const [activeTab, setActiveTab] = useState("dashboard"); // dashboard | schedule | simulator | academics | pyqs | profile | subject_detail
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [pyqSubjectFilter, setPyqSubjectFilter] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showCutDateModal, setShowCutDateModal] = useState(false);
  const [cutModalDate, setCutModalDate] = useState(() => formatDateKey(new Date()));
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [previewResource, setPreviewResource] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [toast, setToast] = useState(null);

  // ---- PWA Install Banner ----
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [pwaDismissed, setPwaDismissed] = useState(() => {
    try {
      return localStorage.getItem(PWA_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  const pushToast = useCallback((message, type = "info") => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Listen for PWA beforeinstallprompt
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  // Persist local states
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
      localStorage.setItem(SITE_SETTINGS_KEY, JSON.stringify(siteSettings));
    } catch {}
  }, [siteSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify(supabaseCfg));
    } catch {}
  }, [supabaseCfg]);

  useEffect(() => {
    try {
      if (authSession) localStorage.setItem(AUTH_KEY, JSON.stringify(authSession));
      else localStorage.removeItem(AUTH_KEY);
    } catch {}
  }, [authSession]);

  // ---- Fetch Cloud Resources, Sponsors & Site Settings when Supabase is configured ----
  const refreshCloudPublicData = useCallback(async () => {
    if (!sb.isConfigured) return;
    try {
      const [cloudRes, cloudSp, cloudSettings] = await Promise.all([
        sb.fetchResources().catch(() => null),
        sb.fetchSponsors().catch(() => null),
        sb.fetchSiteSettings().catch(() => null),
      ]);
      if (Array.isArray(cloudRes)) setResources(cloudRes);
      if (Array.isArray(cloudSp)) setSponsors(cloudSp);
      if (cloudSettings) setSiteSettings(cloudSettings);
    } catch {
      // Keep local fallback
    }
  }, [sb]);

  useEffect(() => {
    refreshCloudPublicData();
  }, [refreshCloudPublicData]);

  // ---- Debounced Cloud Sync for Logged-in Student ----
  const syncTimerRef = useRef(null);
  useEffect(() => {
    if (!sb.isConfigured || !authSession?.accessToken || !authSession?.userId) return;
    setSyncState("syncing");
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      try {
        await sb.upsertWorkspace(
          {
            userId: authSession.userId,
            username: authSession.username,
            workspaceData: workspace,
          },
          authSession.accessToken
        );
        setSyncState("synced");
      } catch {
        setSyncState("error");
      }
    }, 900);
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [workspace, authSession, sb]);

  // ---- Active Semester & Derived Attendance Engine ----
  const activeSemester = useMemo(() => {
    return (
      workspace.semesters.find((s) => s.id === workspace.activeSemesterId) ||
      workspace.semesters[0]
    );
  }, [workspace]);

  const stats = useMemo(
    () => computeSemesterStats(activeSemester, workspace.profile.threshold),
    [activeSemester, workspace.profile.threshold]
  );

  const activeSponsor = useMemo(
    () => sponsors.find((sp) => sp.is_active) || null,
    [sponsors]
  );

  // ---- Workspace Mutation Helpers ----
  const updateActiveSemester = useCallback((updater) => {
    setWorkspace((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) =>
        s.id === prev.activeSemesterId ? updater(s) : s
      ),
    }));
  }, []);

  const setAttendanceOverride = useCallback(
    (dateKey, slotId, status) => {
      updateActiveSemester((sem) => {
        const nextOverrides = { ...(sem.overrides || {}) };
        const dayMap = { ...(nextOverrides[dateKey] || {}) };
        if (status === "present") {
          delete dayMap[slotId];
        } else {
          dayMap[slotId] = status;
        }
        if (Object.keys(dayMap).length === 0) {
          delete nextOverrides[dateKey];
        } else {
          nextOverrides[dateKey] = dayMap;
        }
        return { ...sem, overrides: nextOverrides };
      });
    },
    [updateActiveSemester]
  );

  const setWholeDayStatus = useCallback(
    (dateKey, status) => {
      const dow = parseDateKey(dateKey).getDay();
      updateActiveSemester((sem) => {
        const daySlots = sem.timetable.filter((sl) => sl.day === dow);
        const nextOverrides = { ...(sem.overrides || {}) };
        if (status === "present") {
          delete nextOverrides[dateKey];
        } else {
          const dayMap = {};
          for (const sl of daySlots) {
            dayMap[sl.id] = status;
          }
          nextOverrides[dateKey] = dayMap;
        }
        return { ...sem, overrides: nextOverrides };
      });
      const label =
        status === "absent"
          ? "Marked full cut day"
          : status === "cancelled"
          ? "Marked holiday / off"
          : "Reset day to all present";
      pushToast(`${label} (${formatShortDate(dateKey)}).`);
    },
    [updateActiveSemester, pushToast]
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

  const addNewSubject = useCallback(
    (subData) => {
      updateActiveSemester((sem) => ({
        ...sem,
        subjects: [
          ...sem.subjects,
          {
            id: uid("sub"),
            code: subData.code.trim().toUpperCase(),
            name: subData.name.trim(),
            credits: Math.max(1, Number(subData.credits) || 3),
            tentativeTotalClasses: Math.max(1, Number(subData.tentativeTotalClasses) || 36),
            targetGrade: "A",
            syllabus: [],
            marks: [],
          },
        ],
      }));
      pushToast(`Added ${subData.code.trim().toUpperCase()}.`);
    },
    [updateActiveSemester, pushToast]
  );

  const openSubjectDetail = (subjectId) => {
    setSelectedSubjectId(subjectId);
    setActiveTab("subject_detail");
  };

  const openPyqsForSubject = (subjectCode = null) => {
    setPyqSubjectFilter(subjectCode === "All" ? null : subjectCode);
    setActiveTab("pyqs");
  };

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
    } else {
      pushToast("Use your browser menu → Add to Home Screen to install BITMate.");
    }
  };

  const dismissPwaBanner = () => {
    setPwaDismissed(true);
    try {
      localStorage.setItem(PWA_DISMISSED_KEY, "1");
    } catch {}
  };

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "schedule", label: "Schedule", icon: Calendar },
    { id: "simulator", label: "Simulator", icon: Sliders },
    { id: "academics", label: "Academics", icon: GraduationCap },
    { id: "pyqs", label: "Resources", icon: BookOpen },
    { id: "profile", label: "Profile & Data", icon: User },
  ];

  return (
    <div
      className="min-h-screen bg-[#f8f9fa] text-neutral-900 antialiased selection:bg-neutral-900 selection:text-white"
      style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
    >
      <style>{`
        .font-mono-num {
          font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
          font-variant-numeric: tabular-nums;
        }
      `}</style>

      <div className="flex min-h-screen">
        {/* ================= DESKTOP SIDEBAR ================= */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-neutral-200 sticky top-0 h-screen shrink-0">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center font-mono text-xs font-bold">
                BM
              </div>
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-neutral-900">BITMate</h1>
                <p className="text-[11px] text-neutral-500 truncate max-w-[130px]">
                  {activeSemester.name}
                </p>
              </div>
            </div>
            <span
              title={
                authSession
                  ? `Cloud Sync: ${syncState}`
                  : sb.isConfigured
                  ? "Supabase Ready (Guest Mode)"
                  : "Offline Local Mode"
              }
              className="p-1.5 rounded-md bg-neutral-100 text-neutral-600"
            >
              {authSession ? <Cloud className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            </span>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id ||
                (activeTab === "subject_detail" && item.id === "dashboard");
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.id === "pyqs") setPyqSubjectFilter(null);
                    setActiveTab(item.id);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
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
          </nav>

          <div className="p-3 border-t border-neutral-200 space-y-2">
            <button
              onClick={() => setShowAuthModal(true)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs transition-colors"
            >
              <span className="flex items-center gap-2 truncate font-medium text-neutral-800">
                <LogIn className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                {authSession ? `@${authSession.username}` : "Student Sync Login"}
              </span>
              <span className="text-[10px] font-mono text-neutral-500">
                {authSession ? "Synced" : "Offline"}
              </span>
            </button>

            <button
              onClick={() => setShowAdminModal(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-xs font-medium text-neutral-700 transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-neutral-500" />
              <span>Admin Backend</span>
            </button>
          </div>

          <CreatorCreditBanner siteSettings={siteSettings} compact />
        </aside>

        {/* ================= MAIN CONTENT WRAPPER ================= */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Top Header */}
          <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-neutral-200 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-md bg-neutral-900 text-white flex items-center justify-center font-mono text-[11px] font-bold shrink-0">
                BM
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight text-neutral-900">BITMate</p>
                <p className="text-[10px] text-neutral-500 truncate">{activeSemester.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowAuthModal(true)}
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-[11px] font-medium text-neutral-700 flex items-center gap-1"
              >
                {authSession ? <Cloud className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                <span>{authSession ? authSession.username : "Sync"}</span>
              </button>
              <button
                onClick={() => setShowAdminModal(true)}
                aria-label="Admin Backend"
                className="p-2 rounded-lg border border-neutral-200 text-neutral-700"
              >
                <Shield className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Dismissible PWA Install Banner */}
          {!pwaDismissed && (
            <div className="bg-white border-b border-neutral-200 px-4 py-2.5 flex items-center justify-between gap-3">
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
                  className="px-2.5 py-1 rounded-md bg-neutral-900 text-white text-[11px] font-medium hover:bg-neutral-800"
                >
                  Add to Home Screen
                </button>
                <button
                  onClick={dismissPwaBanner}
                  aria-label="Dismiss install banner"
                  className="p-1 rounded-md text-neutral-400 hover:text-neutral-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Main Active View */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
            {activeTab === "dashboard" && (
              <DashboardView
                semester={activeSemester}
                stats={stats}
                threshold={workspace.profile.threshold}
                sponsor={activeSponsor}
                siteSettings={siteSettings}
                onToggleStatus={setAttendanceOverride}
                onOpenSubject={openSubjectDetail}
                onOpenAddSubject={() => setShowAddSubjectModal(true)}
                onOpenSchedule={() => setActiveTab("schedule")}
                onOpenCutModal={() => {
                  setCutModalDate(formatDateKey(new Date()));
                  setShowCutDateModal(true);
                }}
                onOpenPyqs={() => openPyqsForSubject(null)}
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
                onOpenAddSubject={() => setShowAddSubjectModal(true)}
                pushToast={pushToast}
              />
            )}

            {activeTab === "simulator" && (
              <SimulatorView
                semester={activeSemester}
                stats={stats}
                threshold={workspace.profile.threshold}
                onOpenAddSubject={() => setShowAddSubjectModal(true)}
                onUpdateTentative={(subId, val) =>
                  updateSubjectField(subId, { tentativeTotalClasses: val })
                }
              />
            )}

            {activeTab === "academics" && (
              <AcademicsView
                workspace={workspace}
                semester={activeSemester}
                onUpdateWorkspace={setWorkspace}
                onUpdateSemester={updateActiveSemester}
                pushToast={pushToast}
              />
            )}

            {activeTab === "pyqs" && (
              <PyqsView
                resources={resources}
                subjects={activeSemester.subjects}
                sponsor={activeSponsor}
                initialSubject={pyqSubjectFilter}
                onOpenPreview={setPreviewResource}
                onOpenAdmin={() => setShowAdminModal(true)}
              />
            )}

            {activeTab === "profile" && (
              <ProfileView
                workspace={workspace}
                activeSemester={activeSemester}
                stats={stats}
                authSession={authSession}
                siteSettings={siteSettings}
                sb={sb}
                onUpdateWorkspace={setWorkspace}
                onUpdateSemester={updateActiveSemester}
                onOpenAuth={() => setShowAuthModal(true)}
                onOpenAdmin={() => setShowAdminModal(true)}
                onRequestConfirm={setConfirmState}
                pushToast={pushToast}
              />
            )}

            {activeTab === "subject_detail" && (
              <SubjectDetailView
                subject={activeSemester.subjects.find((s) => s.id === selectedSubjectId)}
                stat={stats.subjectMap[selectedSubjectId]}
                threshold={workspace.profile.threshold}
                onBack={() => setActiveTab("dashboard")}
                onUpdateSubject={(patch) => updateSubjectField(selectedSubjectId, patch)}
                onOpenPyqs={(code) => openPyqsForSubject(code)}
                pushToast={pushToast}
              />
            )}
          </main>
        </div>
      </div>

      {/* ================= MOBILE BOTTOM NAVIGATION ================= */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-neutral-200 px-1 py-1.5 grid grid-cols-6">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.id ||
            (activeTab === "subject_detail" && item.id === "dashboard");
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === "pyqs") setPyqSubjectFilter(null);
                setActiveTab(item.id);
              }}
              className={`flex flex-col items-center justify-center py-1 rounded-md transition-colors ${
                isActive ? "text-neutral-900 font-semibold" : "text-neutral-400"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] mt-0.5 truncate max-w-full">
                {item.label.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ================= MODALS ================= */}
      {showAuthModal && (
        <StudentAuthModal
          sb={sb}
          authSession={authSession}
          workspace={workspace}
          onSuccess={(session, pulledWorkspace) => {
            setAuthSession(session);
            if (pulledWorkspace && Array.isArray(pulledWorkspace.semesters)) {
              setWorkspace(pulledWorkspace);
              pushToast(`Signed in as @${session.username} and restored workspace.`);
            } else {
              pushToast(`Signed in as @${session.username}. Cloud sync enabled.`);
            }
            setShowAuthModal(false);
          }}
          onSignOut={() => {
            setAuthSession(null);
            setSyncState("idle");
            pushToast("Switched to offline mode on this device.");
            setShowAuthModal(false);
          }}
          onClose={() => setShowAuthModal(false)}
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

      {showAddSubjectModal && (
        <AddSubjectModal
          onAdd={(sub) => {
            addNewSubject(sub);
            setShowAddSubjectModal(false);
          }}
          onClose={() => setShowAddSubjectModal(false)}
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
          siteSettings={siteSettings}
          setSiteSettings={setSiteSettings}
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
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          onConfirm={() => {
            confirmState.onConfirm();
            setConfirmState(null);
          }}
          onCancel={() => setConfirmState(null)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 bg-neutral-900 text-white px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium flex items-center gap-2 border border-neutral-700 max-w-sm">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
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
  siteSettings,
  onToggleStatus,
  onOpenSubject,
  onOpenAddSubject,
  onOpenSchedule,
  onOpenCutModal,
  onOpenPyqs,
  onOpenAcademics,
}) {
  const todayDow = parseDateKey(stats.today).getDay();
  const todaySlots = semester.timetable
    .filter((sl) => sl.day === todayDow)
    .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const todayOverrides = semester.overrides?.[stats.today] || {};

  const upcomingExams = [...(semester.exams || [])]
    .filter((e) => daysBetween(stats.today, e.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextExam = upcomingExams[0] || null;
  const nextExamDays = nextExam ? daysBetween(stats.today, nextExam.date) : null;

  const highPendingTasks = (semester.tasks || []).filter(
    (t) => !t.completed && t.priority === "High"
  );

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Dashboard</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {formatFullDate(stats.today)} · Default-Present tracking ({threshold}% target)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenCutModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            <Calendar className="w-3.5 h-3.5" /> Cut Any Date
          </button>
          <button
            onClick={onOpenPyqs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50"
          >
            <BookOpen className="w-3.5 h-3.5" /> Resources
          </button>
        </div>
      </div>

      {/* Low Attendance Warning Banners */}
      {stats.lowSubjects.length > 0 && (
        <div className="bg-white border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-neutral-900">
              Attendance Alert ({stats.lowSubjects.length} subject
              {stats.lowSubjects.length > 1 ? "s" : ""} need attention)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {stats.lowSubjects.map((st) => (
                <button
                  key={st.subject.id}
                  onClick={() => onOpenSubject(st.subject.id)}
                  className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-mono text-[11px] hover:bg-red-100"
                >
                  {st.subject.code}: {st.pct.toFixed(1)}% (
                  {st.pct < threshold ? `Need +${st.recoveryNeeded}` : "0 safe bunks"})
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-neutral-500">Overall Attendance</p>
          <p
            className={`text-2xl font-semibold font-mono-num mt-1 ${
              stats.totalHeld > 0 && stats.overallPct < threshold
                ? "text-red-600"
                : "text-neutral-900"
            }`}
          >
            {stats.totalHeld > 0 ? `${stats.overallPct.toFixed(1)}%` : "—"}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num mt-1">
            {stats.totalPresent}/{stats.totalHeld} held classes
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-neutral-500">Leaves Left</p>
          <p className="text-2xl font-semibold font-mono-num mt-1 text-neutral-900">
            {stats.totalRemainingLeaves}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num mt-1">
            Plan · {stats.totalSafeBunksNow} safe now
          </p>
        </div>

        <button
          onClick={onOpenAcademics}
          className="text-left bg-white border border-neutral-200 rounded-xl p-4 hover:border-neutral-300 transition-colors"
        >
          <p className="text-[11px] font-medium text-neutral-500">Next Exam</p>
          <p className="text-2xl font-semibold font-mono-num mt-1 text-neutral-900">
            {nextExam ? `T-${nextExamDays}d` : "—"}
          </p>
          <p className="text-[11px] text-neutral-500 truncate mt-1">
            {nextExam ? `${nextExam.subjectCode} · ${nextExam.title}` : "No exams scheduled"}
          </p>
        </button>

        <button
          onClick={onOpenAcademics}
          className="text-left bg-white border border-neutral-200 rounded-xl p-4 hover:border-neutral-300 transition-colors"
        >
          <p className="text-[11px] font-medium text-neutral-500">High-Priority Tasks</p>
          <p className="text-2xl font-semibold font-mono-num mt-1 text-neutral-900">
            {highPendingTasks.length}
          </p>
          <p className="text-[11px] text-neutral-500 truncate mt-1">
            {highPendingTasks[0] ? highPendingTasks[0].title : "All clear"}
          </p>
        </button>
      </div>

      {/* Active Sponsor Banner */}
      <SponsorCard sponsor={sponsor} />

      {/* Today's Quick Logger */}
      <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">
              Today&apos;s Schedule ({DAY_NAMES[todayDow]})
            </h3>
            <p className="text-[11px] text-neutral-500">
              Assumed Present by default. Tap Cut or Off only when needed.
            </p>
          </div>
          <button
            onClick={onOpenSchedule}
            className="text-xs font-medium text-neutral-600 hover:text-neutral-900"
          >
            Edit Timetable
          </button>
        </div>

        {todaySlots.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-xs text-neutral-500">
              {semester.subjects.length === 0
                ? "Add your subjects and timetable slots to start tracking attendance."
                : `No classes scheduled for ${DAY_NAMES[todayDow]}.`}
            </p>
            <div className="flex items-center justify-center gap-2">
              {semester.subjects.length === 0 ? (
                <button
                  onClick={onOpenAddSubject}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Your First Subject
                </button>
              ) : (
                <button
                  onClick={onOpenSchedule}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  <Calendar className="w-3.5 h-3.5" /> Manage Timetable
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {todaySlots.map((slot) => {
              const sub = semester.subjects.find((s) => s.id === slot.subjectId);
              if (!sub) return null;
              const status = todayOverrides[slot.id] || "present";
              return (
                <div
                  key={slot.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="text-[11px] font-mono-num text-neutral-500 w-24 shrink-0">
                      {slot.start}–{slot.end}
                    </div>
                    <div className="min-w-0">
                      <button
                        onClick={() => onOpenSubject(sub.id)}
                        className="text-sm font-medium text-neutral-900 hover:underline truncate block text-left"
                      >
                        <span className="font-mono text-xs mr-1.5 text-neutral-500">
                          {sub.code}
                        </span>
                        {sub.name}
                      </button>
                      <p className="text-[11px] text-neutral-500">
                        {slot.type} {slot.room ? `· ${slot.room}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {["present", "absent", "cancelled"].map((st) => (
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
          <button
            onClick={onOpenAddSubject}
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 hover:text-neutral-900"
          >
            <Plus className="w-3.5 h-3.5" /> Add Subject
          </button>
        </div>

        {semester.subjects.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-center space-y-3">
            <BookOpen className="w-6 h-6 text-neutral-400 mx-auto" />
            <div>
              <p className="text-sm font-semibold text-neutral-900">No subjects added yet</p>
              <p className="text-xs text-neutral-500 mt-1">
                Add your semester courses to track attendance percentages, safe bunks, and syllabus progress.
              </p>
            </div>
            <button
              onClick={onOpenAddSubject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              <Plus className="w-3.5 h-3.5" /> Add Your First Subject
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {semester.subjects.map((sub) => {
              const st = stats.subjectMap[sub.id];
              const isBelow = st.held > 0 && st.pct < threshold;
              return (
                <button
                  key={sub.id}
                  onClick={() => onOpenSubject(sub.id)}
                  className="text-left bg-white border border-neutral-200 rounded-xl p-4 hover:border-neutral-400 transition-colors space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] text-neutral-500">{sub.code}</span>
                      <h4 className="text-sm font-semibold text-neutral-900 truncate">
                        {sub.name}
                      </h4>
                    </div>
                    <span
                      className={`font-mono-num text-sm font-semibold shrink-0 ${
                        isBelow ? "text-red-600" : "text-neutral-900"
                      }`}
                    >
                      {st.held > 0 ? `${st.pct.toFixed(1)}%` : "—"}
                    </span>
                  </div>

                  <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isBelow ? "bg-red-600" : "bg-neutral-900"}`}
                      style={{ width: `${Math.min(100, st.held > 0 ? st.pct : 0)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-neutral-500 font-mono-num">
                    <span>
                      {st.present}/{st.held} held
                    </span>
                    <span className={st.remainingLeaves < 0 ? "text-red-600 font-medium" : ""}>
                      {st.remainingLeaves >= 0
                        ? `${st.remainingLeaves} sem leaves left`
                        : `${Math.abs(st.remainingLeaves)} over budget`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <CreatorCreditBanner siteSettings={siteSettings} />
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
  onOpenAddSubject,
  pushToast,
}) {
  const [subTab, setSubTab] = useState("timetable"); // timetable | calendar | history
  const [selectedDay, setSelectedDay] = useState(() => {
    const d = new Date().getDay();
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

  useEffect(() => {
    if (!newSlot.subjectId && semester.subjects.length > 0) {
      setNewSlot((prev) => ({ ...prev, subjectId: semester.subjects[0].id }));
    }
  }, [semester.subjects, newSlot.subjectId]);

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedCalDate, setSelectedCalDate] = useState(stats.today);

  // History filter state
  const [histSubject, setHistSubject] = useState("all");
  const [histStatus, setHistStatus] = useState("all");

  const handleAddSlot = (e) => {
    e.preventDefault();
    if (!newSlot.subjectId) return;
    onUpdateSemester((sem) => ({
      ...sem,
      timetable: [
        ...sem.timetable,
        {
          id: uid("slot"),
          day: selectedDay,
          ...newSlot,
        },
      ],
    }));
    pushToast("Class slot added to timetable.");
  };

  const handleDeleteSlot = (slotId) => {
    onUpdateSemester((sem) => ({
      ...sem,
      timetable: sem.timetable.filter((sl) => sl.id !== slotId),
    }));
    pushToast("Slot removed.");
  };

  const daySlots = semester.timetable
    .filter((sl) => sl.day === selectedDay)
    .sort((a, b) => (a.start || "").localeCompare(b.start || ""));

  // Calendar Grid calculation
  const firstDayOfMonth = new Date(calMonth.year, calMonth.month, 1);
  const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
  const startOffset = firstDayOfMonth.getDay();
  const calCells = [];
  for (let i = 0; i < startOffset; i++) calCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    calCells.push(formatDateKey(new Date(calMonth.year, calMonth.month, d)));
  }

  const calSelectedDow = parseDateKey(selectedCalDate).getDay();
  const calSelectedSlots = semester.timetable
    .filter((sl) => sl.day === calSelectedDow)
    .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const calSelectedOverrides = semester.overrides?.[selectedCalDate] || {};

  // Chronological History
  const sortedDates = Object.keys(stats.historyByDate).sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            Schedule & Attendance
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Manage Mon–Sat slots, inspect the monthly calendar, or filter chronological logs.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 self-start">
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

      {/* TAB 1: MON-SAT TIMETABLE */}
      {subTab === "timetable" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelectedDay(d.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                  selectedDay === d.id
                    ? "bg-neutral-900 text-white border-neutral-900"
                    : "bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400"
                }`}
              >
                {d.short}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-neutral-900">
                  {WEEKDAYS.find((d) => d.id === selectedDay)?.label} Classes
                </h3>
                <span className="text-xs font-mono text-neutral-500">
                  {daySlots.length} slot{daySlots.length !== 1 ? "s" : ""}
                </span>
              </div>

              {daySlots.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  No classes scheduled for this day yet.
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {daySlots.map((slot) => {
                    const sub = semester.subjects.find((s) => s.id === slot.subjectId);
                    return (
                      <div
                        key={slot.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="font-mono-num text-xs text-neutral-500 w-24 shrink-0">
                            {slot.start}–{slot.end}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-neutral-900 truncate">
                              <span className="font-mono text-xs text-neutral-500 mr-1.5">
                                {sub?.code || "SUB"}
                              </span>
                              {sub?.name || "Unknown Subject"}
                            </p>
                            <p className="text-[11px] text-neutral-500">
                              {slot.type} {slot.room ? `· ${slot.room}` : ""}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteSlot(slot.id)}
                          aria-label="Delete slot"
                          className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add Slot Form */}
            {semester.subjects.length === 0 ? (
              <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-5 text-center space-y-3 self-start">
                <p className="text-xs font-semibold text-neutral-900">Add a subject first</p>
                <p className="text-xs text-neutral-500">
                  Create your subjects before assigning them to your weekly timetable.
                </p>
                <button
                  onClick={onOpenAddSubject}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Subject
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleAddSlot}
                className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3.5 self-start"
              >
                <h3 className="text-sm font-semibold text-neutral-900">Add Class Slot</h3>

                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                    Subject
                  </label>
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
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      Start
                    </label>
                    <input
                      type="time"
                      value={newSlot.start}
                      onChange={(e) => setNewSlot({ ...newSlot, start: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      End
                    </label>
                    <input
                      type="time"
                      value={newSlot.end}
                      onChange={(e) => setNewSlot({ ...newSlot, end: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      Type
                    </label>
                    <select
                      value={newSlot.type}
                      onChange={(e) => setNewSlot({ ...newSlot, type: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs bg-white"
                    >
                      <option value="Lecture">Lecture</option>
                      <option value="Lab">Lab</option>
                      <option value="Tutorial">Tutorial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                      Room
                    </label>
                    <input
                      type="text"
                      value={newSlot.room}
                      onChange={(e) => setNewSlot({ ...newSlot, room: e.target.value })}
                      placeholder="LH-201"
                      className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add to{" "}
                  {WEEKDAYS.find((d) => d.id === selectedDay)?.label}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE MONTHLY CALENDAR */}
      {subTab === "calendar" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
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
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  className="p-1.5 rounded-md border border-neutral-200 hover:bg-neutral-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    setCalMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  className="p-1.5 rounded-md border border-neutral-200 hover:bg-neutral-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-mono text-neutral-400">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calCells.map((dateKey, idx) => {
                if (!dateKey) return <div key={`empty_${idx}`} className="h-12" />;
                const summary = stats.daySummary[dateKey];
                const isSelected = dateKey === selectedCalDate;
                const isToday = dateKey === stats.today;
                return (
                  <button
                    key={dateKey}
                    onClick={() => setSelectedCalDate(dateKey)}
                    className={`h-12 rounded-lg border flex flex-col items-center justify-center transition-colors ${
                      isSelected
                        ? "bg-neutral-900 text-white border-neutral-900"
                        : isToday
                        ? "bg-neutral-100 text-neutral-900 border-neutral-300"
                        : "bg-white text-neutral-700 border-neutral-100 hover:border-neutral-300"
                    }`}
                  >
                    <span className="text-xs font-mono-num">{Number(dateKey.slice(8))}</span>
                    <span className="h-1.5 mt-1 flex items-center">
                      {summary === "present" && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? "bg-white" : "bg-neutral-900"
                          }`}
                        />
                      )}
                      {summary === "absent" && (
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                      )}
                      {summary === "cancelled" && (
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-400" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-neutral-100 text-[11px] text-neutral-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-neutral-900" /> All Present
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500" /> Has Cut
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-neutral-400" /> Holiday / Off
              </span>
            </div>
          </div>

          {/* Calendar Day Inspector */}
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 self-start">
            <div>
              <p className="text-xs font-mono text-neutral-500">{selectedCalDate}</p>
              <h3 className="text-sm font-semibold text-neutral-900">
                {formatFullDate(selectedCalDate)}
              </h3>
            </div>

            {calSelectedSlots.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => onSetWholeDay(selectedCalDate, "absent")}
                  className="px-2.5 py-1 rounded-md border border-red-200 text-[11px] font-medium text-red-700 hover:bg-red-50"
                >
                  Full Cut Day
                </button>
                <button
                  onClick={() => onSetWholeDay(selectedCalDate, "cancelled")}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Holiday / Off
                </button>
                <button
                  onClick={() => onSetWholeDay(selectedCalDate, "present")}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  All Present
                </button>
              </div>
            )}

            {calSelectedSlots.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4">
                No classes scheduled on {DAY_NAMES[calSelectedDow]}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {calSelectedSlots.map((slot) => {
                  const sub = semester.subjects.find((s) => s.id === slot.subjectId);
                  if (!sub) return null;
                  const status = calSelectedOverrides[slot.id] || "present";
                  return (
                    <div
                      key={slot.id}
                      className="p-3 rounded-lg border border-neutral-200 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-neutral-900 truncate">
                          <span className="font-mono text-neutral-500 mr-1">{sub.code}</span>
                          {sub.name}
                        </span>
                        <span className="font-mono text-[10px] text-neutral-400">
                          {slot.start}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        {["present", "absent", "cancelled"].map((st) => (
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
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CHRONOLOGICAL ATTENDANCE HISTORY */}
      {subTab === "history" && (
        <div className="space-y-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <Filter className="w-4 h-4 text-neutral-400" />
            <select
              value={histSubject}
              onChange={(e) => setHistSubject(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs bg-white"
            >
              <option value="all">All Subjects</option>
              {semester.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={histStatus}
              onChange={(e) => setHistStatus(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent (Cut)</option>
              <option value="cancelled">Cancelled (Off)</option>
            </select>
          </div>

          {sortedDates.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center text-xs text-neutral-500">
              No attendance history recorded yet. Add subjects and timetable slots first.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedDates.map((dateKey) => {
                const items = stats.historyByDate[dateKey].filter(
                  (it) =>
                    (histSubject === "all" || it.subject.id === histSubject) &&
                    (histStatus === "all" || it.status === histStatus)
                );
                if (items.length === 0) return null;
                return (
                  <div
                    key={dateKey}
                    className="bg-white border border-neutral-200 rounded-xl overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-800">
                        {formatFullDate(dateKey)}
                      </span>
                      <span className="text-[11px] font-mono text-neutral-500">{dateKey}</span>
                    </div>
                    <div className="divide-y divide-neutral-100">
                      {items.map((it) => (
                        <div
                          key={`${dateKey}_${it.slot.id}`}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-[11px] text-neutral-500 w-20 shrink-0">
                              {it.slot.start}
                            </span>
                            <span className="text-xs font-medium text-neutral-900 truncate">
                              <span className="font-mono text-neutral-500 mr-1.5">
                                {it.subject.code}
                              </span>
                              {it.subject.name}
                            </span>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            {["present", "absent", "cancelled"].map((st) => (
                              <StatusPill
                                key={st}
                                status={st}
                                compact
                                active={it.status === st}
                                onClick={() => onToggleStatus(dateKey, it.slot.id, st)}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 11. BUNK & LEAVE SIMULATOR VIEW
// ============================================================================
function SimulatorView({ semester, stats, threshold, onOpenAddSubject, onUpdateTentative }) {
  const [rangeStart, setRangeStart] = useState(() => addDays(stats.today, 1));
  const [rangeEnd, setRangeEnd] = useState(() => addDays(stats.today, 5));
  const [extraCuts, setExtraCuts] = useState({});

  const multiDayImpact = useMemo(() => {
    const missedCount = {};
    if (rangeStart && rangeEnd && rangeStart <= rangeEnd) {
      let cur = rangeStart;
      let guard = 0;
      while (cur <= rangeEnd && guard < 90) {
        guard++;
        const dow = parseDateKey(cur).getDay();
        for (const sl of semester.timetable) {
          if (sl.day === dow) {
            missedCount[sl.subjectId] = (missedCount[sl.subjectId] || 0) + 1;
          }
        }
        cur = addDays(cur, 1);
      }
    }
    return semester.subjects.map((sub) => {
      const st = stats.subjectMap[sub.id];
      const missed = missedCount[sub.id] || 0;
      const newHeld = st.held + missed;
      const projPct = newHeld > 0 ? (st.present / newHeld) * 100 : 100;
      return {
        subject: sub,
        currentPct: st.pct,
        missed,
        projPct,
        recovery: calcRecoveryClasses(st.present, newHeld, threshold),
      };
    });
  }, [rangeStart, rangeEnd, semester, stats, threshold]);

  if (semester.subjects.length === 0) {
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
        <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-10 text-center space-y-3">
          <Sliders className="w-6 h-6 text-neutral-400 mx-auto" />
          <p className="text-sm font-semibold text-neutral-900">No subjects to simulate yet</p>
          <p className="text-xs text-neutral-500">
            Add your subjects and timetable slots first to simulate leaves and safe bunks.
          </p>
          <button
            onClick={onOpenAddSubject}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            <Plus className="w-3.5 h-3.5" /> Add Your First Subject
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
          Bunk & Leave Simulator
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Calculate exact multi-day leave impact and test per-subject &ldquo;What-If&rdquo; cuts.
        </p>
      </div>

      {/* Multi-Day Leave Simulator */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Multi-Day Leave Simulator</h3>
            <p className="text-xs text-neutral-500">
              Counts scheduled timetable slots across your chosen date range.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div>
              <label className="block text-[10px] font-mono text-neutral-500">From</label>
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-neutral-500">To</label>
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
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-neutral-500 font-mono text-[11px]">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 px-3">Current</th>
                <th className="py-2 px-3">Missed</th>
                <th className="py-2 px-3">Projected</th>
                <th className="py-2 pl-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {multiDayImpact.map((row) => (
                <tr key={row.subject.id}>
                  <td className="py-2.5 pr-4 font-medium text-neutral-900">
                    <span className="font-mono text-neutral-500 mr-1.5">{row.subject.code}</span>
                    {row.subject.name}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num">{row.currentPct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 font-mono-num">+{row.missed}</td>
                  <td
                    className={`py-2.5 px-3 font-mono-num font-semibold ${
                      row.projPct < threshold ? "text-red-600" : "text-neutral-900"
                    }`}
                  >
                    {row.projPct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pl-3 text-[11px] font-mono">
                    {row.projPct < threshold ? (
                      <span className="text-red-600">Recover +{row.recovery}</span>
                    ) : (
                      <span className="text-neutral-600">Safe</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per-Subject What-If Bunk Sliders */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-neutral-900">
          Per-Subject &ldquo;What-If&rdquo; Bunk Slider
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {semester.subjects.map((sub) => {
            const st = stats.subjectMap[sub.id];
            const extra = extraCuts[sub.id] || 0;
            const projHeld = st.held + extra;
            const projPct = projHeld > 0 ? (st.present / projHeld) * 100 : 100;
            const recovery = calcRecoveryClasses(st.present, projHeld, threshold);

            return (
              <div
                key={sub.id}
                className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] text-neutral-500">{sub.code}</span>
                    <h4 className="text-sm font-semibold text-neutral-900 truncate">{sub.name}</h4>
                  </div>
                  <div className="text-right font-mono-num">
                    <p
                      className={`text-sm font-semibold ${
                        projPct < threshold ? "text-red-600" : "text-neutral-900"
                      }`}
                    >
                      {projPct.toFixed(1)}%
                    </p>
                    <p className="text-[10px] text-neutral-500">
                      {recovery > 0 ? `Need +${recovery} to recover` : "Above target"}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono text-neutral-600">
                    <span>Extra consecutive cuts</span>
                    <span className="font-semibold text-neutral-900">+{extra}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="15"
                    value={extra}
                    onChange={(e) =>
                      setExtraCuts({ ...extraCuts, [sub.id]: Number(e.target.value) })
                    }
                    className="w-full accent-neutral-900"
                  />
                </div>

                <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px]">
                  <span className="text-neutral-500">
                    Sem Leave Budget:{" "}
                    <strong className="font-mono-num text-neutral-900">
                      {st.remainingLeaves}
                    </strong>{" "}
                    / {st.maxAllowedLeaves}
                  </span>
                  <label className="flex items-center gap-1.5 text-neutral-500">
                    <span>Tentative Total:</span>
                    <input
                      type="number"
                      min="1"
                      max="200"
                      value={sub.tentativeTotalClasses || 36}
                      onChange={(e) =>
                        onUpdateTentative(sub.id, Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-14 px-1.5 py-0.5 rounded border border-neutral-200 font-mono text-xs text-neutral-900 text-center"
                    />
                  </label>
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
// 12. SUBJECT DETAIL PAGE WITH SVG TREND CHART
// ============================================================================
function SubjectDetailView({
  subject,
  stat,
  threshold,
  onBack,
  onUpdateSubject,
  onOpenPyqs,
  pushToast,
}) {
  const [newTopic, setNewTopic] = useState("");
  const [markForm, setMarkForm] = useState({ title: "", scored: "", max: "20" });

  if (!subject || !stat) {
    return (
      <div className="space-y-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </button>
        <p className="text-sm text-neutral-500">Subject not found.</p>
      </div>
    );
  }

  const lecturePct = stat.lectureHeld > 0 ? (stat.lecturePresent / stat.lectureHeld) * 100 : null;
  const labPct = stat.labHeld > 0 ? (stat.labPresent / stat.labHeld) * 100 : null;

  const handleAddTopic = (e) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    onUpdateSubject({
      syllabus: [...(subject.syllabus || []), { id: uid("top"), title: newTopic.trim(), done: false }],
    });
    setNewTopic("");
  };

  const toggleTopic = (id) => {
    onUpdateSubject({
      syllabus: (subject.syllabus || []).map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    });
  };

  const deleteTopic = (id) => {
    onUpdateSubject({
      syllabus: (subject.syllabus || []).filter((t) => t.id !== id),
    });
  };

  const handleAddMark = (e) => {
    e.preventDefault();
    if (!markForm.title.trim() || markForm.scored === "") return;
    onUpdateSubject({
      marks: [
        ...(subject.marks || []),
        {
          id: uid("mk"),
          title: markForm.title.trim(),
          scored: Number(markForm.scored) || 0,
          max: Math.max(1, Number(markForm.max) || 20),
        },
      ],
    });
    setMarkForm({ title: "", scored: "", max: "20" });
    pushToast("Score recorded.");
  };

  const deleteMark = (id) => {
    onUpdateSubject({
      marks: (subject.marks || []).filter((m) => m.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
          </button>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            <span className="font-mono text-neutral-500 mr-2">{subject.code}</span>
            {subject.name}
          </h2>
        </div>
        <button
          onClick={() => onOpenPyqs(subject.code)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50 self-start"
        >
          <BookOpen className="w-3.5 h-3.5" /> Open {subject.code} Resources
        </button>
      </div>

      {/* Tentative Total Classes & Semester Leave Budget Strip */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-2 md:grid-cols-5 gap-4">
        <div>
          <p className="text-[11px] text-neutral-500">Current Standing</p>
          <p
            className={`text-xl font-semibold font-mono-num mt-0.5 ${
              stat.held > 0 && stat.pct < threshold ? "text-red-600" : "text-neutral-900"
            }`}
          >
            {stat.held > 0 ? `${stat.pct.toFixed(1)}%` : "—"}
          </p>
        </div>
        <div>
          <label className="block text-[11px] text-neutral-500">Tentative Total</label>
          <input
            type="number"
            min="1"
            max="200"
            value={subject.tentativeTotalClasses || 36}
            onChange={(e) =>
              onUpdateSubject({
                tentativeTotalClasses: Math.max(1, Number(e.target.value) || 1),
              })
            }
            className="mt-0.5 w-20 px-2 py-1 rounded-md border border-neutral-200 font-mono text-sm font-semibold text-neutral-900"
          />
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Max Allowed Leaves</p>
          <p className="text-xl font-semibold font-mono-num mt-0.5 text-neutral-900">
            {stat.maxAllowedLeaves}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Remaining Leaves</p>
          <p
            className={`text-xl font-semibold font-mono-num mt-0.5 ${
              stat.remainingLeaves < 0 ? "text-red-600" : "text-neutral-900"
            }`}
          >
            {stat.remainingLeaves}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-neutral-500">Min Present / Left</p>
          <p className="text-sm font-semibold font-mono-num mt-1.5 text-neutral-900">
            {stat.minPresentNeeded} req · {stat.remainingToHold} left
          </p>
        </div>
      </div>

      {/* SVG Trend Chart + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900">
              Cumulative Attendance Trend
            </h3>
            <span className="text-[11px] text-neutral-500 font-mono">
              Red dots = Cut
            </span>
          </div>
          <AttendanceTrendSvg points={stat.trendPoints} threshold={threshold} />
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-neutral-900">Breakdown</h3>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
              <p className="text-lg font-semibold font-mono-num text-neutral-900">{stat.present}</p>
              <p className="text-[10px] text-neutral-500">Present</p>
            </div>
            <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
              <p className="text-lg font-semibold font-mono-num text-red-600">{stat.absent}</p>
              <p className="text-[10px] text-neutral-500">Cut</p>
            </div>
            <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
              <p className="text-lg font-semibold font-mono-num text-neutral-500">
                {stat.cancelled}
              </p>
              <p className="text-[10px] text-neutral-500">Off</p>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-neutral-100 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Lectures / Tutorials</span>
              <span className="font-mono-num font-medium">
                {lecturePct !== null
                  ? `${lecturePct.toFixed(1)}% (${stat.lecturePresent}/${stat.lectureHeld})`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Labs</span>
              <span className="font-mono-num font-medium">
                {labPct !== null
                  ? `${labPct.toFixed(1)}% (${stat.labPresent}/${stat.labHeld})`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Safe Bunks Now</span>
              <span className="font-mono-num font-medium">{stat.safeBunksNow}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Syllabus Checklist + Internal Marks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900">Syllabus Progress</h3>
            <span className="text-xs font-mono text-neutral-500">
              {(subject.syllabus || []).filter((t) => t.done).length}/
              {(subject.syllabus || []).length}
            </span>
          </div>

          <form onSubmit={handleAddTopic} className="flex gap-2">
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Add unit or topic..."
              className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              Add
            </button>
          </form>

          <div className="space-y-1.5">
            {(subject.syllabus || []).length === 0 ? (
              <p className="text-xs text-neutral-400 py-3">No syllabus topics added yet.</p>
            ) : (
              subject.syllabus.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-neutral-100 hover:bg-neutral-50"
                >
                  <button
                    onClick={() => toggleTopic(t.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        t.done
                          ? "bg-neutral-900 border-neutral-900 text-white"
                          : "border-neutral-300 bg-white"
                      }`}
                    >
                      {t.done && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        t.done ? "line-through text-neutral-400" : "text-neutral-800"
                      }`}
                    >
                      {t.title}
                    </span>
                  </button>
                  <button
                    onClick={() => deleteTopic(t.id)}
                    className="text-neutral-400 hover:text-red-600 p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-neutral-900">Internal & Exam Marks</h3>

          <form onSubmit={handleAddMark} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              value={markForm.title}
              onChange={(e) => setMarkForm({ ...markForm, title: e.target.value })}
              placeholder="Quiz 1 / Midsem"
              className="col-span-6 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
            <input
              type="number"
              step="0.5"
              value={markForm.scored}
              onChange={(e) => setMarkForm({ ...markForm, scored: e.target.value })}
              placeholder="Score"
              className="col-span-2 px-2 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
            />
            <input
              type="number"
              value={markForm.max}
              onChange={(e) => setMarkForm({ ...markForm, max: e.target.value })}
              placeholder="Max"
              className="col-span-2 px-2 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
            />
            <button
              type="submit"
              className="col-span-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              Add
            </button>
          </form>

          <div className="space-y-2">
            {(subject.marks || []).length === 0 ? (
              <p className="text-xs text-neutral-400 py-3">No internal marks recorded yet.</p>
            ) : (
              subject.marks.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-100"
                >
                  <span className="text-xs font-medium text-neutral-800">{m.title}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono-num font-semibold text-neutral-900">
                      {m.scored} / {m.max}
                    </span>
                    <button
                      onClick={() => deleteMark(m.id)}
                      className="text-neutral-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// 13. ACADEMICS VIEW (EXAMS, ASSIGNMENTS & SGPA/CGPA)
// ============================================================================
function AcademicsView({
  workspace,
  semester,
  onUpdateWorkspace,
  onUpdateSemester,
  pushToast,
}) {
  const today = formatDateKey(new Date());
  const [examForm, setExamForm] = useState({
    title: "",
    subjectCode: semester.subjects[0]?.code || "",
    date: addDays(today, 14),
  });
  const [taskForm, setTaskForm] = useState({
    title: "",
    subjectCode: semester.subjects[0]?.code || "",
    dueDate: addDays(today, 3),
    priority: "High",
  });

  const handleAddExam = (e) => {
    e.preventDefault();
    if (!examForm.title.trim()) return;
    onUpdateSemester((sem) => ({
      ...sem,
      exams: [
        ...(sem.exams || []),
        {
          id: uid("ex"),
          title: examForm.title.trim(),
          subjectCode: examForm.subjectCode.trim().toUpperCase() || "GEN",
          date: examForm.date,
        },
      ],
    }));
    setExamForm({ ...examForm, title: "" });
    pushToast("Exam added.");
  };

  const handleAddTask = (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;
    onUpdateSemester((sem) => ({
      ...sem,
      tasks: [
        ...(sem.tasks || []),
        {
          id: uid("tsk"),
          title: taskForm.title.trim(),
          subjectCode: taskForm.subjectCode.trim().toUpperCase() || "GEN",
          dueDate: taskForm.dueDate,
          priority: taskForm.priority,
          completed: false,
        },
      ],
    }));
    setTaskForm({ ...taskForm, title: "" });
    pushToast("Task added.");
  };

  // SGPA / CGPA calculation
  const semCredits = semester.subjects.reduce((acc, s) => acc + (Number(s.credits) || 0), 0);
  const semWeighted = semester.subjects.reduce(
    (acc, s) => acc + (Number(s.credits) || 0) * (GRADE_POINTS[s.targetGrade || "A"] ?? 8),
    0
  );
  const sgpa = semCredits > 0 ? semWeighted / semCredits : 0;

  const priorCredits = Number(workspace.profile.priorCredits) || 0;
  const priorCgpa = Number(workspace.profile.priorCgpa) || 0;
  const totalCredits = priorCredits + semCredits;
  const cgpa =
    totalCredits > 0 ? (priorCredits * priorCgpa + semWeighted) / totalCredits : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Academics</h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Track exam countdowns, priority assignments, and credit-weighted SGPA/CGPA.
        </p>
      </div>

      {/* Exam Countdowns */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">Exam Countdowns</h3>
        <form onSubmit={handleAddExam} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={examForm.title}
            onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
            placeholder="Exam name (e.g., Midsem Exam)"
            className="sm:col-span-5 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
          />
          <input
            type="text"
            value={examForm.subjectCode}
            onChange={(e) => setExamForm({ ...examForm, subjectCode: e.target.value })}
            placeholder="Subject Code"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <input
            type="date"
            value={examForm.date}
            onChange={(e) => setExamForm({ ...examForm, date: e.target.value })}
            className="sm:col-span-3 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <button
            type="submit"
            className="sm:col-span-2 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Add Exam
          </button>
        </form>

        {(semester.exams || []).length === 0 ? (
          <p className="text-xs text-neutral-400">No upcoming exams added yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[...semester.exams]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((ex) => {
                const diff = daysBetween(today, ex.date);
                return (
                  <div
                    key={ex.id}
                    className="p-3.5 rounded-lg border border-neutral-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-neutral-500">
                        {ex.subjectCode} · {formatShortDate(ex.date)}
                      </span>
                      <p className="text-xs font-semibold text-neutral-900 truncate">{ex.title}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-1 rounded bg-neutral-100 font-mono-num text-xs font-semibold text-neutral-900">
                        {diff >= 0 ? `T-${diff}d` : "Done"}
                      </span>
                      <button
                        onClick={() =>
                          onUpdateSemester((sem) => ({
                            ...sem,
                            exams: sem.exams.filter((e) => e.id !== ex.id),
                          }))
                        }
                        className="text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </section>

      {/* Priority Assignment Tracker */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">Assignments & Tasks</h3>
        <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={taskForm.title}
            onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
            placeholder="Assignment title..."
            className="sm:col-span-4 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
          />
          <input
            type="text"
            value={taskForm.subjectCode}
            onChange={(e) => setTaskForm({ ...taskForm, subjectCode: e.target.value })}
            placeholder="Code"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <input
            type="date"
            value={taskForm.dueDate}
            onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
            className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <select
            value={taskForm.priority}
            onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
            className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-neutral-200 text-xs bg-white"
          >
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-2 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Add Task
          </button>
        </form>

        {(semester.tasks || []).length === 0 ? (
          <p className="text-xs text-neutral-400">No assignments or tasks added yet.</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {semester.tasks.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                <button
                  onClick={() =>
                    onUpdateSemester((sem) => ({
                      ...sem,
                      tasks: sem.tasks.map((x) =>
                        x.id === t.id ? { ...x, completed: !x.completed } : x
                      ),
                    }))
                  }
                  className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                >
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      t.completed
                        ? "bg-neutral-900 border-neutral-900 text-white"
                        : "border-neutral-300"
                    }`}
                  >
                    {t.completed && <Check className="w-3 h-3" />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-medium truncate ${
                        t.completed ? "line-through text-neutral-400" : "text-neutral-900"
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-[10px] font-mono text-neutral-500">
                      {t.subjectCode} · Due {formatShortDate(t.dueDate)}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                      t.priority === "High"
                        ? "border-red-200 bg-red-50 text-red-700"
                        : t.priority === "Medium"
                        ? "border-neutral-300 bg-neutral-100 text-neutral-800"
                        : "border-neutral-200 text-neutral-500"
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
        )}
      </section>

      {/* SGPA / CGPA Calculator */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">SGPA & CGPA Calculator</h3>
            <p className="text-xs text-neutral-500">10-point credit-weighted engineering scale (O–F).</p>
          </div>
          <div className="flex items-center gap-4 font-mono-num">
            <div>
              <p className="text-[10px] text-neutral-500 uppercase">Projected SGPA</p>
              <p className="text-xl font-semibold text-neutral-900">{sgpa.toFixed(2)}</p>
            </div>
            <div className="h-8 w-px bg-neutral-200" />
            <div>
              <p className="text-[10px] text-neutral-500 uppercase">Projected CGPA</p>
              <p className="text-xl font-semibold text-neutral-900">{cgpa.toFixed(2)}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">
              Prior Completed Credits
            </label>
            <input
              type="number"
              min="0"
              value={workspace.profile.priorCredits}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, priorCredits: Math.max(0, Number(e.target.value) || 0) },
                }))
              }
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
              value={workspace.profile.priorCgpa}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: {
                    ...prev.profile,
                    priorCgpa: Math.min(10, Math.max(0, Number(e.target.value) || 0)),
                  },
                }))
              }
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
        </div>

        {semester.subjects.length === 0 ? (
          <p className="text-xs text-neutral-400">
            Add subjects in your semester to calculate your credit-weighted SGPA.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {semester.subjects.map((sub) => (
              <div key={sub.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-neutral-900 truncate">
                    <span className="font-mono text-neutral-500 mr-1.5">{sub.code}</span>
                    {sub.name}
                  </p>
                  <p className="text-[10px] font-mono text-neutral-500">{sub.credits} credits</p>
                </div>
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
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono bg-white"
                >
                  {Object.entries(GRADE_POINTS).map(([g, pts]) => (
                    <option key={g} value={g}>
                      {g} ({pts})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 14. RESOURCES REPOSITORY VIEW (SUBJECTS > PYQ / NOTES / LAB MANUAL / BOOKS > PDF)
// ============================================================================
function PyqsView({
  resources,
  subjects,
  sponsor,
  initialSubject,
  onOpenPreview,
  onOpenAdmin,
}) {
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState(initialSubject || null);
  const [selectedCategory, setSelectedCategory] = useState(null);

  useEffect(() => {
    setSelectedSubject(initialSubject || null);
    setSelectedCategory(null);
  }, [initialSubject]);

  // Build subject directory map from both resources and active semester subjects
  const subjectFolders = useMemo(() => {
    const map = {};
    for (const s of subjects) {
      const key = s.code.trim().toUpperCase();
      if (!key) continue;
      map[key] = {
        code: key,
        name: s.name,
        total: 0,
        counts: { PYQ: 0, Notes: 0, "Lab Manual": 0, Books: 0 },
      };
    }
    for (const r of resources) {
      const key = (r.subject || "GENERAL").trim().toUpperCase();
      const cat = normalizeResourceCategory(r.category);
      if (!map[key]) {
        map[key] = {
          code: key,
          name: "",
          total: 0,
          counts: { PYQ: 0, Notes: 0, "Lab Manual": 0, Books: 0 },
        };
      }
      map[key].total += 1;
      map[key].counts[cat] = (map[key].counts[cat] || 0) + 1;
    }
    return Object.values(map).sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.code.localeCompare(b.code);
    });
  }, [resources, subjects]);

  const query = search.trim().toLowerCase();

  // Global search results (when typing in search bar)
  const searchResults = useMemo(() => {
    if (!query) return [];
    return resources.filter((r) => {
      const cat = normalizeResourceCategory(r.category);
      return (
        (r.title || "").toLowerCase().includes(query) ||
        (r.subject || "").toLowerCase().includes(query) ||
        cat.toLowerCase().includes(query) ||
        (r.semester || "").toLowerCase().includes(query) ||
        (r.notes || "").toLowerCase().includes(query)
      );
    });
  }, [resources, query]);

  // Resources for current selected subject
  const subjectResources = useMemo(() => {
    if (!selectedSubject) return [];
    return resources.filter(
      (r) => (r.subject || "GENERAL").trim().toUpperCase() === selectedSubject
    );
  }, [resources, selectedSubject]);

  // Resources for current selected subject + category
  const categoryResources = useMemo(() => {
    if (!selectedSubject || !selectedCategory) return [];
    return subjectResources.filter(
      (r) => normalizeResourceCategory(r.category) === selectedCategory
    );
  }, [subjectResources, selectedSubject, selectedCategory]);

  const activeSubjectMeta = subjectFolders.find((f) => f.code === selectedSubject);

  const renderPdfCard = (res) => {
    const cat = normalizeResourceCategory(res.category);
    return (
      <div
        key={res.id}
        className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-neutral-300 transition-colors"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[10px] font-mono text-neutral-700">
              {cat}
            </span>
            <span className="text-[11px] font-mono text-neutral-500">
              {res.subject} {res.semester ? `· ${res.semester}` : ""}
            </span>
          </div>
          <div className="flex items-start gap-2.5 pt-0.5">
            <FileText className="w-4 h-4 text-neutral-500 mt-0.5 shrink-0" />
            <h4 className="text-sm font-semibold text-neutral-900 leading-snug">{res.title}</h4>
          </div>
          {res.notes && <p className="text-xs text-neutral-500 line-clamp-2">{res.notes}</p>}
        </div>

        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-neutral-400 truncate">
            {res.file_name ? `${res.file_name} (${formatBytes(res.file_size)})` : "PDF / Note"}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onOpenPreview(res)}
              className="px-2.5 py-1.5 rounded-md border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
            >
              Preview
            </button>
            {res.file_url && (
              <a
                href={res.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-md bg-neutral-900 text-white hover:bg-neutral-800"
                title="Open / Download PDF"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Resources</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Organized by Subjects → PYQ / Notes / Lab Manual / Books → PDF.
          </p>
        </div>
        <button
          onClick={onOpenAdmin}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50 self-start"
        >
          <Shield className="w-3.5 h-3.5" /> Admin Upload
        </button>
      </div>

      <SponsorCard sponsor={sponsor} />

      {/* Search Bar & Breadcrumb Navigation */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Quick search any PDF, subject, or folder..."
            className="w-full pl-8 pr-8 py-2 rounded-lg border border-neutral-200 text-xs"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Breadcrumbs */}
        {!query && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              onClick={() => {
                setSelectedSubject(null);
                setSelectedCategory(null);
              }}
              className={`font-medium transition-colors ${
                !selectedSubject
                  ? "text-neutral-900 font-semibold"
                  : "text-neutral-500 hover:text-neutral-900"
              }`}
            >
              Subjects
            </button>

            {selectedSubject && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                <button
                  onClick={() => setSelectedCategory(null)}
                  className={`font-mono transition-colors ${
                    !selectedCategory
                      ? "text-neutral-900 font-semibold"
                      : "text-neutral-500 hover:text-neutral-900"
                  }`}
                >
                  {selectedSubject}
                </button>
              </>
            )}

            {selectedCategory && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                <span className="font-semibold text-neutral-900">{selectedCategory}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* SEARCH RESULTS MODE */}
      {query ? (
        searchResults.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-10 text-center text-xs text-neutral-500">
            No PDFs matched &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {searchResults.map(renderPdfCard)}
          </div>
        )
      ) : !selectedSubject ? (
        /* LEVEL 1: SUBJECT FOLDERS */
        subjectFolders.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-10 text-center space-y-2">
            <Folder className="w-6 h-6 text-neutral-400 mx-auto" />
            <p className="text-sm font-semibold text-neutral-900">No subject folders yet</p>
            <p className="text-xs text-neutral-500">
              Upload PYQs, Notes, Lab Manuals, or Books from the Admin Backend to create subject folders automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {subjectFolders.map((folder) => (
              <button
                key={folder.code}
                onClick={() => {
                  setSelectedSubject(folder.code);
                  setSelectedCategory(null);
                }}
                className="text-left bg-white border border-neutral-200 rounded-xl p-4 hover:border-neutral-400 transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0">
                      <Folder className="w-4 h-4 text-neutral-700" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold font-mono text-neutral-900 truncate">
                        {folder.code}
                      </p>
                      {folder.name && (
                        <p className="text-[11px] text-neutral-500 truncate">{folder.name}</p>
                      )}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-neutral-100 font-mono text-[11px] text-neutral-700 shrink-0">
                    {folder.total} PDF{folder.total !== 1 ? "s" : ""}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 pt-2 border-t border-neutral-100 text-center">
                  {RESOURCE_CATEGORIES.map((cat) => (
                    <div key={cat} className="text-[10px] text-neutral-500">
                      <span className="font-mono font-semibold text-neutral-800 block">
                        {folder.counts[cat] || 0}
                      </span>
                      <span className="truncate block">{cat.split(" ")[0]}</span>
                    </div>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )
      ) : !selectedCategory ? (
        /* LEVEL 2: CATEGORY FOLDERS INSIDE SELECTED SUBJECT (PYQ / NOTES / LAB MANUAL / BOOKS) */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setSelectedSubject(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Subjects
            </button>
            <span className="text-xs font-mono text-neutral-500">
              {activeSubjectMeta?.name ? `${selectedSubject} — ${activeSubjectMeta.name}` : selectedSubject}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {RESOURCE_CATEGORIES.map((cat) => {
              const count = subjectResources.filter(
                (r) => normalizeResourceCategory(r.category) === cat
              ).length;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className="text-left bg-white border border-neutral-200 rounded-xl p-5 hover:border-neutral-400 transition-colors space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center">
                      <FolderOpen className="w-5 h-5 text-neutral-700" />
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900">{cat}</h3>
                    <p className="text-xs font-mono text-neutral-500 mt-0.5">
                      {count} PDF{count !== 1 ? "s" : ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* LEVEL 3: PDFs INSIDE SELECTED SUBJECT > CATEGORY */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setSelectedCategory(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to {selectedSubject} Folders
            </button>
            <span className="text-xs font-mono text-neutral-500">
              {categoryResources.length} file{categoryResources.length !== 1 ? "s" : ""}
            </span>
          </div>

          {categoryResources.length === 0 ? (
            <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-10 text-center space-y-2">
              <FileText className="w-6 h-6 text-neutral-400 mx-auto" />
              <p className="text-sm font-semibold text-neutral-900">
                No PDFs in {selectedSubject} / {selectedCategory}
              </p>
              <p className="text-xs text-neutral-500">
                Upload PDFs to this folder from the Admin Backend.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {categoryResources.map(renderPdfCard)}
            </div>
          )}
        </div>
      )}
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
  siteSettings,
  sb,
  onUpdateWorkspace,
  onUpdateSemester,
  onOpenAuth,
  onOpenAdmin,
  onRequestConfirm,
  pushToast,
}) {
  const [newSemName, setNewSemName] = useState("");
  const [subForm, setSubForm] = useState({
    code: "",
    name: "",
    credits: "3",
    tentativeTotalClasses: "36",
  });
  const importInputRef = useRef(null);

  const handleAddSemester = (e) => {
    e.preventDefault();
    if (!newSemName.trim()) return;
    const today = formatDateKey(new Date());
    const newSem = {
      id: uid("sem"),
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
      activeSemesterId: newSem.id,
      semesters: [...prev.semesters, newSem],
    }));
    setNewSemName("");
    pushToast(`Switched to ${newSem.name}.`);
  };

  const handleAddSubject = (e) => {
    e.preventDefault();
    if (!subForm.code.trim() || !subForm.name.trim()) return;
    onUpdateSemester((sem) => ({
      ...sem,
      subjects: [
        ...sem.subjects,
        {
          id: uid("sub"),
          code: subForm.code.trim().toUpperCase(),
          name: subForm.name.trim(),
          credits: Math.max(1, Number(subForm.credits) || 3),
          tentativeTotalClasses: Math.max(1, Number(subForm.tentativeTotalClasses) || 36),
          targetGrade: "A",
          syllabus: [],
          marks: [],
        },
      ],
    }));
    setSubForm({ code: "", name: "", credits: "3", tentativeTotalClasses: "36" });
    pushToast("Subject added.");
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bitmate_backup_${formatDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("JSON backup downloaded.");
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.semesters)) {
          throw new Error("Invalid backup file.");
        }
        onUpdateWorkspace(parsed);
        pushToast("Workspace imported successfully.");
      } catch {
        pushToast("Could not import JSON file.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleExportCsv = () => {
    const rows = [
      ["Code", "Subject", "Present", "Absent", "Cancelled", "Held", "Attendance %", "Tentative Total", "Remaining Leaves"],
      ...activeSemester.subjects.map((sub) => {
        const st = stats.subjectMap[sub.id];
        return [
          sub.code,
          `"${sub.name.replace(/"/g, '""')}"`,
          st.present,
          st.absent,
          st.cancelled,
          st.held,
          st.pct.toFixed(2),
          st.tentativeTotal,
          st.remainingLeaves,
        ];
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bitmate_attendance_${formatDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("CSV report downloaded.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">
            Profile & Data
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Manage semesters, subjects, attendance target, cloud sync, and backups.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenAuth}
            className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-50"
          >
            {authSession ? `Synced: @${authSession.username}` : "Student Sync Login"}
          </button>
          <button
            onClick={onOpenAdmin}
            className="px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
          >
            Admin Backend
          </button>
        </div>
      </div>

      {/* Semester Switcher & Dates */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">Semester Workspace</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-neutral-600">
              Active Semester
            </label>
            <select
              value={workspace.activeSemesterId}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({ ...prev, activeSemesterId: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs bg-white"
            >
              {workspace.semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <form onSubmit={handleAddSemester} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newSemName}
                onChange={(e) => setNewSemName(e.target.value)}
                placeholder="Create new semester (e.g., Sem 6)"
                className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium"
              >
                Create
              </button>
            </form>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                Semester Start Date
              </label>
              <input
                type="date"
                value={activeSemester.startDate}
                onChange={(e) =>
                  onUpdateSemester((sem) => ({ ...sem, startDate: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                Semester End Date
              </label>
              <input
                type="date"
                value={activeSemester.endDate}
                onChange={(e) =>
                  onUpdateSemester((sem) => ({ ...sem, endDate: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">Student Preferences</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-medium text-neutral-600 mb-1">
              Display Handle
            </label>
            <input
              type="text"
              value={workspace.profile.handle}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, handle: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-600 mb-1">
              Attendance Target ({workspace.profile.threshold}%)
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
              className="w-full accent-neutral-900 mt-2"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-600 mb-1">
              Offline Fallback Admin PIN
            </label>
            <input
              type="password"
              value={workspace.profile.localAdminPin || "1234"}
              onChange={(e) =>
                onUpdateWorkspace((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, localAdminPin: e.target.value },
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
            />
          </div>
        </div>
      </section>

      {/* Subjects & Tentative Total Classes Table */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-neutral-900">
          Subjects & Tentative Total Classes
        </h3>

        <form onSubmit={handleAddSubject} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={subForm.code}
            onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
            placeholder="Code (CS301)"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <input
            type="text"
            value={subForm.name}
            onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
            placeholder="Subject Name"
            className="sm:col-span-5 px-3 py-2 rounded-lg border border-neutral-200 text-xs"
          />
          <input
            type="number"
            min="1"
            max="10"
            value={subForm.credits}
            onChange={(e) => setSubForm({ ...subForm, credits: e.target.value })}
            placeholder="Credits"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <input
            type="number"
            min="1"
            max="200"
            value={subForm.tentativeTotalClasses}
            onChange={(e) => setSubForm({ ...subForm, tentativeTotalClasses: e.target.value })}
            placeholder="Total Classes"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <button
            type="submit"
            className="sm:col-span-1 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium"
          >
            Add
          </button>
        </form>

        {activeSemester.subjects.length === 0 ? (
          <p className="text-xs text-neutral-400">No subjects added in this semester yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-neutral-500 font-mono text-[11px]">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Credits</th>
                  <th className="py-2 px-3">Tentative Total</th>
                  <th className="py-2 pl-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {activeSemester.subjects.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2.5 pr-3 font-mono font-medium">{sub.code}</td>
                    <td className="py-2.5 px-3">{sub.name}</td>
                    <td className="py-2.5 px-3 font-mono">{sub.credits}</td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={sub.tentativeTotalClasses || 36}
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
                        className="w-16 px-2 py-1 rounded border border-neutral-200 font-mono text-xs"
                      />
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        onClick={() =>
                          onUpdateSemester((sem) => ({
                            ...sem,
                            subjects: sem.subjects.filter((s) => s.id !== sub.id),
                            timetable: sem.timetable.filter((sl) => sl.subjectId !== sub.id),
                          }))
                        }
                        className="text-neutral-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Data Export / Import / Reset */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center gap-2.5">
        <button
          onClick={handleExportJson}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <Download className="w-3.5 h-3.5" /> Export JSON Backup
        </button>

        <button
          onClick={() => importInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <Upload className="w-3.5 h-3.5" /> Import JSON
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportJson}
          className="hidden"
        />

        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <FileText className="w-3.5 h-3.5" /> Download CSV Report
        </button>

        <button
          onClick={() =>
            onRequestConfirm({
              title: "Reset to Blank Workspace?",
              message:
                "This clears your current semesters, subjects, timetable, exams, and tasks back to a clean blank start.",
              confirmLabel: "Reset Workspace",
              onConfirm: () => {
                onUpdateWorkspace(createBlankWorkspace());
                pushToast("Workspace reset to blank.");
              },
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Reset to Blank
        </button>
      </section>

      <CreatorCreditBanner siteSettings={siteSettings} />
    </div>
  );
}

// ============================================================================
// 15B. QUICK ADD SUBJECT MODAL
// ============================================================================
function AddSubjectModal({ onAdd, onClose }) {
  const [form, setForm] = useState({
    code: "",
    name: "",
    credits: "3",
    tentativeTotalClasses: "36",
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) return;
    onAdd(form);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Add Subject</h3>
            <p className="text-xs text-neutral-500">Add a course to your active semester.</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-neutral-400 hover:text-neutral-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs text-neutral-600 mb-1">Course Code</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="CS301"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                required
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-neutral-600 mb-1">Subject Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Operating Systems"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-neutral-600 mb-1">Credits</label>
              <input
                type="number"
                min="1"
                max="10"
                value={form.credits}
                onChange={(e) => setForm({ ...form, credits: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-600 mb-1">Tentative Total Classes</label>
              <input
                type="number"
                min="1"
                max="200"
                value={form.tentativeTotalClasses}
                onChange={(e) => setForm({ ...form, tentativeTotalClasses: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                required
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800"
            >
              Add Subject
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 16. PRIVACY-FIRST STUDENT LOGIN MODAL (USER ID + PIN)
// ============================================================================
function StudentAuthModal({ sb, authSession, workspace, onSuccess, onSignOut, onClose }) {
  const [mode, setMode] = useState("login"); // login | signup
  const [userIdInput, setUserIdInput] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const cleanId = userIdInput.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (cleanId.length < 3) {
      setError("User ID must be at least 3 characters (letters, numbers, underscore).");
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      setError("PIN must be 4 to 6 digits.");
      return;
    }
    if (!sb.isConfigured) {
      setError("Supabase keys are not configured. You can continue offline on this device.");
      return;
    }

    setLoading(true);
    try {
      const internalEmail = `${cleanId}@bitmate.local`;
      const internalPass = `bm_pin_${pin}_secure`;
      let authRes;
      if (mode === "signup") {
        authRes = await sb.signUp(internalEmail, internalPass);
        if (!authRes?.access_token) {
          authRes = await sb.signInWithPassword(internalEmail, internalPass);
        }
      } else {
        authRes = await sb.signInWithPassword(internalEmail, internalPass);
      }

      const accessToken = authRes?.access_token;
      const uidVal = authRes?.user?.id;
      if (!accessToken || !uidVal) {
        throw new Error("Could not establish session. Ensure Confirm Email is turned OFF in Supabase.");
      }

      const existing = await sb.fetchWorkspace(uidVal, accessToken);
      let pulledWorkspace = null;
      if (existing?.workspace_data && Array.isArray(existing.workspace_data.semesters)) {
        pulledWorkspace = existing.workspace_data;
      } else {
        await sb.upsertWorkspace(
          { userId: uidVal, username: cleanId, workspaceData: workspace },
          accessToken
        );
      }

      onSuccess({ userId: uidVal, username: cleanId, accessToken }, pulledWorkspace);
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-md w-full p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">
              Privacy-First Cross-Device Sync
            </h3>
            <p className="text-xs text-neutral-500">No real name, email, or phone required.</p>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {authSession ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs space-y-1">
              <p className="text-neutral-500">Signed in as</p>
              <p className="font-mono font-semibold text-neutral-900">@{authSession.username}</p>
              <p className="text-[11px] text-neutral-500">
                Your semesters, timetable, attendance, and grades sync automatically.
              </p>
            </div>
            <button
              onClick={onSignOut}
              className="w-full py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-800 hover:bg-neutral-50 inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out (Switch to Offline)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 rounded-lg border border-neutral-200 p-1 bg-neutral-50">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`py-1.5 rounded-md text-xs font-medium ${
                  mode === "login" ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className={`py-1.5 rounded-md text-xs font-medium ${
                  mode === "signup" ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"
                }`}
              >
                Create User ID
              </button>
            </div>

            <div>
              <label className="block text-xs text-neutral-600 mb-1">Unique User ID</label>
              <input
                type="text"
                value={userIdInput}
                onChange={(e) => setUserIdInput(e.target.value)}
                placeholder="e.g., ece_wolf"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-neutral-600 mb-1">4–6 Digit PIN</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                required
              />
            </div>

            <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-[11px] text-neutral-600">
              Save your User ID and PIN carefully—because BITMate collects no email address,
              forgotten PINs cannot be reset.
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
            >
              {loading
                ? "Syncing..."
                : mode === "signup"
                ? "Create Sync Account"
                : "Sign In & Pull Data"}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
            >
              Continue offline on this device
            </button>
          </form>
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
  const dow = parseDateKey(date).getDay();
  const slots = semester.timetable
    .filter((sl) => sl.day === dow)
    .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const overrides = semester.overrides?.[date] || {};

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-lg w-full p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Cut Any Date</h3>
            <p className="text-xs text-neutral-500">
              Override attendance for any past or current day.
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => onChangeDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono"
          />
          <button
            onClick={() => onChangeDate(yesterday)}
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs hover:bg-neutral-50"
          >
            Yesterday
          </button>
          <button
            onClick={() => onChangeDate(today)}
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs hover:bg-neutral-50"
          >
            Today
          </button>
        </div>

        {slots.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => onSetWholeDay(date, "absent")}
              className="px-2.5 py-1.5 rounded-md border border-red-200 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              Full Cut Day
            </button>
            <button
              onClick={() => onSetWholeDay(date, "cancelled")}
              className="px-2.5 py-1.5 rounded-md border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Holiday / Off
            </button>
            <button
              onClick={() => onSetWholeDay(date, "present")}
              className="px-2.5 py-1.5 rounded-md border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              All Present
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          {slots.length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">
              No classes scheduled on {DAY_NAMES[dow]}.
            </p>
          ) : (
            slots.map((slot) => {
              const sub = semester.subjects.find((s) => s.id === slot.subjectId);
              if (!sub) return null;
              const status = overrides[slot.id] || "present";
              return (
                <div
                  key={slot.id}
                  className="p-3 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-semibold text-neutral-900">
                      <span className="font-mono text-neutral-500 mr-1.5">{sub.code}</span>
                      {sub.name}
                    </p>
                    <p className="text-[11px] font-mono text-neutral-500">
                      {slot.start}–{slot.end} · {slot.type}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {["present", "absent", "cancelled"].map((st) => (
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
  );
}

// ============================================================================
// 18. RESOURCE PREVIEW & CONFIRM DIALOG MODALS
// ============================================================================
function ResourcePreviewModal({ resource, onClose }) {
  const isPdf =
    (resource.file_url || "").toLowerCase().includes(".pdf") ||
    (resource.file_name || "").toLowerCase().endsWith(".pdf");

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-4xl w-full h-[85vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-neutral-900 truncate">{resource.title}</h3>
            <p className="text-[11px] font-mono text-neutral-500">
              {resource.subject} · {normalizeResourceCategory(resource.category)}{" "}
              {resource.semester ? `· ${resource.semester}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {resource.file_url && (
              <a
                href={resource.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open File
              </a>
            )}
            <button onClick={onClose} className="p-1.5 text-neutral-400 hover:text-neutral-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-neutral-50 overflow-auto p-4">
          {resource.file_url && isPdf ? (
            <iframe
              src={resource.file_url}
              title={resource.title}
              className="w-full h-full rounded-lg border border-neutral-200 bg-white"
            />
          ) : (
            <div className="bg-white border border-neutral-200 rounded-lg p-5 space-y-3 text-xs text-neutral-700 whitespace-pre-wrap">
              {resource.notes || "No inline preview available. Use Open File to view or download."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({ title, message, confirmLabel = "Confirm", onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-sm w-full p-5 shadow-xl space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
          <p className="text-xs text-neutral-500 mt-1">{message}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 19. GLOBAL ADMIN BACKEND MODAL (RESOURCES, SPONSORS, CREATOR & SUPABASE SETUP)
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
  siteSettings,
  setSiteSettings,
  subjects,
  onRefreshCloud,
  onClose,
  pushToast,
}) {
  const [adminToken, setAdminToken] = useState(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [adminTab, setAdminTab] = useState("resources"); // resources | sponsors | creator | setup

  // Login form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  // Resource form
  const [editingResId, setEditingResId] = useState(null);
  const [resForm, setResForm] = useState({
    title: "",
    subject: subjects[0]?.code || "",
    semester: "Sem 5",
    category: "PYQ",
    notes: "",
    file_url: "",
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

  // Creator & Contact form
  const [creatorForm, setCreatorForm] = useState({
    creator_name: siteSettings?.creator_name || "",
    creator_tagline: siteSettings?.creator_tagline || "",
    contact_email: siteSettings?.contact_email || "",
  });
  const [creatorSaving, setCreatorSaving] = useState(false);

  // Supabase config form
  const [cfgUrl, setCfgUrl] = useState(supabaseCfg.url);
  const [cfgKey, setCfgKey] = useState(supabaseCfg.anonKey);
  const [copiedSql, setCopiedSql] = useState(false);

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
        setAuthError(err.message || "Admin login failed.");
      } finally {
        setAuthLoading(false);
      }
    } else {
      if (pinInput === (localPin || "1234")) {
        setIsUnlocked(true);
        pushToast("Admin unlocked in offline mode.");
      } else {
        setAuthError("Incorrect local PIN (default: 1234).");
      }
    }
  };

  const handleSaveResource = async (e) => {
    e.preventDefault();
    if (!resForm.title.trim() || !resForm.subject.trim()) return;
    setResSaving(true);
    try {
      let fileMeta = {};
      if (resFile && sb.isConfigured && adminToken) {
        const up = await sb.uploadFile(resFile, adminToken);
        fileMeta = {
          file_path: up.filePath,
          file_url: up.publicUrl,
          file_name: up.fileName,
          file_size: up.fileSize,
        };
      }

      const payload = {
        title: resForm.title.trim(),
        subject: resForm.subject.trim().toUpperCase(),
        semester: resForm.semester.trim() || "General",
        category: resForm.category,
        notes: resForm.notes.trim(),
        file_url: fileMeta.file_url || resForm.file_url.trim(),
        ...(fileMeta.file_path ? fileMeta : {}),
      };

      if (sb.isConfigured && adminToken) {
        if (editingResId) {
          const updated = await sb.updateResource(editingResId, payload, adminToken);
          setResources((prev) => prev.map((r) => (r.id === editingResId ? updated : r)));
        } else {
          const inserted = await sb.insertResource(payload, adminToken);
          setResources((prev) => [inserted, ...prev]);
        }
        await onRefreshCloud();
      } else {
        if (editingResId) {
          setResources((prev) =>
            prev.map((r) => (r.id === editingResId ? { ...r, ...payload } : r))
          );
        } else {
          setResources((prev) => [
            { id: uid("res"), created_at: new Date().toISOString(), ...payload },
            ...prev,
          ]);
        }
      }

      setEditingResId(null);
      setResFile(null);
      setResForm({
        title: "",
        subject: resForm.subject,
        semester: resForm.semester,
        category: resForm.category,
        notes: "",
        file_url: "",
      });
      pushToast(`Saved to ${payload.subject} › ${payload.category}.`);
    } catch (err) {
      pushToast(err.message || "Failed to save resource.", "error");
    } finally {
      setResSaving(false);
    }
  };

  const handleDeleteResource = async (res) => {
    try {
      if (sb.isConfigured && adminToken) {
        if (res.file_path) await sb.deleteFile(res.file_path, adminToken);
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
    if (!spForm.name.trim()) return;
    try {
      const payload = {
        name: spForm.name.trim(),
        tagline: spForm.tagline.trim(),
        link_url: spForm.link_url.trim(),
        image_url: spForm.image_url.trim(),
        is_active: Boolean(spForm.is_active),
      };

      if (sb.isConfigured && adminToken) {
        if (editingSpId) {
          const updated = await sb.updateSponsor(editingSpId, payload, adminToken);
          setSponsors((prev) => prev.map((s) => (s.id === editingSpId ? updated : s)));
        } else {
          const inserted = await sb.insertSponsor(payload, adminToken);
          setSponsors((prev) => [inserted, ...prev]);
        }
      } else {
        if (editingSpId) {
          setSponsors((prev) =>
            prev.map((s) => (s.id === editingSpId ? { ...s, ...payload } : s))
          );
        } else {
          setSponsors((prev) => [
            { id: uid("sp"), created_at: new Date().toISOString(), ...payload },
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
    try {
      const nextVal = !sp.is_active;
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

  const handleSaveCreator = async (e) => {
    e.preventDefault();
    setCreatorSaving(true);
    try {
      const payload = {
        id: "main",
        creator_name: creatorForm.creator_name.trim(),
        creator_tagline: creatorForm.creator_tagline.trim(),
        contact_email: creatorForm.contact_email.trim(),
      };
      if (sb.isConfigured && adminToken) {
        const saved = await sb.upsertSiteSettings(payload, adminToken);
        setSiteSettings(saved || payload);
        pushToast("Creator credit & contact email synced to Supabase.");
      } else {
        setSiteSettings(payload);
        pushToast("Creator credit & contact email saved locally.");
      }
    } catch (err) {
      pushToast(err.message || "Failed to save creator details.", "error");
    } finally {
      setCreatorSaving(false);
    }
  };

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SETUP);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
      pushToast("SQL setup script copied.");
    } catch {
      pushToast("Copy failed—select and copy manually.", "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-neutral-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-neutral-700" />
            <h3 className="text-sm font-semibold text-neutral-900">BITMate Admin Backend</h3>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isUnlocked ? (
          <form onSubmit={handleAdminLogin} className="p-6 max-w-sm mx-auto w-full space-y-4">
            <div className="text-center space-y-1">
              <Lock className="w-6 h-6 text-neutral-400 mx-auto" />
              <h4 className="text-sm font-semibold text-neutral-900">
                {sb.isConfigured ? "Supabase Admin Login" : "Offline Admin PIN"}
              </h4>
              <p className="text-xs text-neutral-500">
                {sb.isConfigured
                  ? "Sign in with your Supabase Auth Admin Email & Password."
                  : "Supabase keys are blank. Enter local fallback PIN (default: 1234)."}
              </p>
            </div>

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
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN (1234)"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono text-center"
                required
              />
            )}

            {authError && <p className="text-xs text-red-600 text-center">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
            >
              {authLoading ? "Verifying..." : "Unlock Admin Panel"}
            </button>
          </form>
        ) : (
          <>
            {/* Admin Tabs */}
            <div className="px-5 pt-3 border-b border-neutral-200 flex flex-wrap gap-2 bg-neutral-50">
              {[
                { id: "resources", label: "Resources (PDFs)", icon: FileText },
                { id: "sponsors", label: "Sponsors & Banners", icon: Megaphone },
                { id: "creator", label: "Creator & Contact", icon: Mail },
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
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {/* TAB 1: RESOURCES */}
              {adminTab === "resources" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleSaveResource}
                    className="lg:col-span-5 bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3 self-start"
                  >
                    <div>
                      <h4 className="text-xs font-semibold text-neutral-900">
                        {editingResId ? "Edit PDF Resource" : "Upload PDF to Subject Folder"}
                      </h4>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Path: Subjects › {resForm.subject.trim().toUpperCase() || "SUBJECT"} ›{" "}
                        {resForm.category}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-600 mb-1">
                          Subject Folder
                        </label>
                        <input
                          type="text"
                          value={resForm.subject}
                          onChange={(e) => setResForm({ ...resForm, subject: e.target.value })}
                          placeholder="e.g., CS301 or OS"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-neutral-600 mb-1">
                          Sub-Folder
                        </label>
                        <select
                          value={resForm.category}
                          onChange={(e) => setResForm({ ...resForm, category: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                        >
                          {RESOURCE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={resForm.title}
                        onChange={(e) => setResForm({ ...resForm, title: e.target.value })}
                        placeholder="PDF Title (e.g., Midsem 2025)"
                        className="col-span-2 px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                        required
                      />
                      <input
                        type="text"
                        value={resForm.semester}
                        onChange={(e) => setResForm({ ...resForm, semester: e.target.value })}
                        placeholder="Sem 5"
                        className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      />
                    </div>

                    <textarea
                      rows={2}
                      value={resForm.notes}
                      onChange={(e) => setResForm({ ...resForm, notes: e.target.value })}
                      placeholder="Optional description or notes..."
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                    />
                    <input
                      type="url"
                      value={resForm.file_url}
                      onChange={(e) => setResForm({ ...resForm, file_url: e.target.value })}
                      placeholder="External PDF URL (optional)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                    />
                    {sb.isConfigured && (
                      <div>
                        <label className="block text-[11px] text-neutral-600 mb-1">
                          Upload PDF to pyq-notes bucket
                        </label>
                        <input
                          type="file"
                          accept=".pdf,application/pdf,*/*"
                          onChange={(e) => setResFile(e.target.files?.[0] || null)}
                          className="w-full text-xs"
                        />
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={resSaving}
                      className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {resSaving ? "Uploading..." : editingResId ? "Update Resource" : "Publish PDF"}
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-2.5">
                    {resources.length === 0 ? (
                      <p className="text-xs text-neutral-400">No resources published yet.</p>
                    ) : (
                      resources.map((r) => (
                        <div
                          key={r.id}
                          className="p-3 rounded-lg border border-neutral-200 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-neutral-900 truncate">
                              {r.title}
                            </p>
                            <p className="text-[11px] font-mono text-neutral-500">
                              {r.subject} › {normalizeResourceCategory(r.category)}{" "}
                              {r.semester ? `· ${r.semester}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => {
                                setEditingResId(r.id);
                                setResForm({
                                  title: r.title,
                                  subject: r.subject,
                                  semester: r.semester || "",
                                  category: normalizeResourceCategory(r.category),
                                  notes: r.notes || "",
                                  file_url: r.file_url || "",
                                });
                              }}
                              className="p-1.5 text-neutral-500 hover:text-neutral-900"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteResource(r)}
                              className="p-1.5 text-neutral-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: SPONSORS */}
              {adminTab === "sponsors" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleSaveSponsor}
                    className="lg:col-span-5 bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3 self-start"
                  >
                    <h4 className="text-xs font-semibold text-neutral-900">
                      {editingSpId ? "Edit Sponsor" : "Add Sponsor Banner"}
                    </h4>
                    <input
                      type="text"
                      value={spForm.name}
                      onChange={(e) => setSpForm({ ...spForm, name: e.target.value })}
                      placeholder="Sponsor Name"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      required
                    />
                    <input
                      type="text"
                      value={spForm.tagline}
                      onChange={(e) => setSpForm({ ...spForm, tagline: e.target.value })}
                      placeholder="Short tagline..."
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      required
                    />
                    <input
                      type="url"
                      value={spForm.link_url}
                      onChange={(e) => setSpForm({ ...spForm, link_url: e.target.value })}
                      placeholder="Destination URL (https://...)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                    />
                    <input
                      type="url"
                      value={spForm.image_url}
                      onChange={(e) => setSpForm({ ...spForm, image_url: e.target.value })}
                      placeholder="Logo Image URL (optional)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs text-neutral-700">
                      <input
                        type="checkbox"
                        checked={spForm.is_active}
                        onChange={(e) => setSpForm({ ...spForm, is_active: e.target.checked })}
                      />
                      Active (display on Dashboard & Resources)
                    </label>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium"
                    >
                      {editingSpId ? "Update Sponsor" : "Save Sponsor"}
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-2.5">
                    {sponsors.length === 0 ? (
                      <p className="text-xs text-neutral-400">No sponsors configured.</p>
                    ) : (
                      sponsors.map((sp) => (
                        <div
                          key={sp.id}
                          className="p-3 rounded-lg border border-neutral-200 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-neutral-900 truncate">
                              {sp.name}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">{sp.tagline}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => toggleSponsorActive(sp)}
                              className={`px-2 py-1 rounded text-[10px] font-mono border ${
                                sp.is_active
                                  ? "bg-neutral-900 text-white border-neutral-900"
                                  : "bg-white text-neutral-500 border-neutral-200"
                              }`}
                            >
                              {sp.is_active ? "Active" : "Paused"}
                            </button>
                            <button
                              onClick={() => deleteSponsor(sp)}
                              className="p-1 text-neutral-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CREATOR & CONTACT */}
              {adminTab === "creator" && (
                <div className="max-w-xl space-y-4">
                  <form
                    onSubmit={handleSaveCreator}
                    className="bg-neutral-50 border border-neutral-200 rounded-xl p-5 space-y-3.5"
                  >
                    <div>
                      <h4 className="text-xs font-semibold text-neutral-900">
                        Creator Credit & Contact Email
                      </h4>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Displayed cleanly in the sidebar, Dashboard footer, and Profile page so
                        students know who built BITMate and how to reach you.
                      </p>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                        Your Name / Handle
                      </label>
                      <input
                        type="text"
                        value={creatorForm.creator_name}
                        onChange={(e) =>
                          setCreatorForm({ ...creatorForm, creator_name: e.target.value })
                        }
                        placeholder="e.g., Shubham Singh"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                        Short Tagline (Optional)
                      </label>
                      <input
                        type="text"
                        value={creatorForm.creator_tagline}
                        onChange={(e) =>
                          setCreatorForm({ ...creatorForm, creator_tagline: e.target.value })
                        }
                        placeholder="e.g., Built for BIT engineering students"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-700 mb-1">
                        Contact Email
                      </label>
                      <input
                        type="email"
                        value={creatorForm.contact_email}
                        onChange={(e) =>
                          setCreatorForm({ ...creatorForm, contact_email: e.target.value })
                        }
                        placeholder="yourname@gmail.com"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={creatorSaving}
                      className="px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {creatorSaving ? "Saving..." : "Save Creator Info"}
                    </button>
                  </form>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-mono uppercase text-neutral-500">Live Preview</p>
                    <CreatorCreditBanner siteSettings={creatorForm} />
                  </div>
                </div>
              )}

              {/* TAB 4: SUPABASE SETUP & SQL GUIDE */}
              {adminTab === "setup" && (
                <div className="space-y-4">
                  <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3">
                    <h4 className="text-xs font-semibold text-neutral-900">
                      Runtime Supabase Override (Optional)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="url"
                        value={cfgUrl}
                        onChange={(e) => setCfgUrl(e.target.value)}
                        placeholder="https://xxxx.supabase.co"
                        className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                      />
                      <input
                        type="password"
                        value={cfgKey}
                        onChange={(e) => setCfgKey(e.target.value)}
                        placeholder="Supabase Anon Key"
                        className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                      />
                    </div>
                    <button
                      onClick={() => onSaveSupabaseCfg({ url: cfgUrl, anonKey: cfgKey })}
                      className="px-3.5 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium"
                    >
                      Save Keys
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-neutral-900">
                        1-Click Supabase SQL Setup Guide
                      </h4>
                      <button
                        onClick={copySql}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedSql ? "Copied!" : "Copy SQL"}
                      </button>
                    </div>
                    <pre className="p-4 rounded-xl bg-neutral-900 text-neutral-100 text-[11px] font-mono overflow-x-auto max-h-80">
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
