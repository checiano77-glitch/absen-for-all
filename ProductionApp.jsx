import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase, isSupabaseConfigured } from './lib/supabase.js';
import { ADMIN_WHATSAPP_NUMBER } from './config.js';
import { AttendancePage, Dashboard, Icon, LeavePage, PageHeader, QrPage, RecapPage } from './App.jsx';

const SCHOOL_LEVELS = ['TK', 'SD', 'SMP', 'SMK'];
const NAV_ITEMS = [
  { id: 'dashboard', label: 'Ringkasan', icon: 'grid' },
  { id: 'attendance', label: 'Absensi', icon: 'check' },
  { id: 'teachers', label: 'Data guru', icon: 'people' },
  { id: 'leave', label: 'Pengajuan izin', icon: 'calendar' },
  { id: 'recap', label: 'Rekap bulanan', icon: 'chart' },
  { id: 'qr', label: 'QR sekolah', icon: 'qr' },
];
const todayISO = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const monthISO = () => todayISO().slice(0, 7);
const formatDate = (date, options = { day: 'numeric', month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat('id-ID', options).format(new Date(`${date}T12:00:00`));
const monthName = (value) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(`${value}-15T12:00:00`));
const timeOf = (value) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date(value));
const statusText = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak' };
const statusValue = { Menunggu: 'pending', Disetujui: 'approved', Ditolak: 'rejected' };

function errorText(error) {
  const message = error?.message || 'Permintaan gagal. Silakan coba lagi.';
  if (/already been recorded today/i.test(message)) return 'Absensi kamu sudah tercatat hari ini.';
  if (/Approved leave already covers today/i.test(message)) return 'Absensi tidak dapat dicatat karena izinmu sudah disetujui untuk hari ini.';
  if (/QR expired|QR token is invalid|does not match your school/i.test(message)) return 'QR sudah kedaluwarsa atau bukan untuk sekolahmu. Pindai QR aktif yang terbaru.';
  if (/overlap another/i.test(message)) return 'Tanggal bertabrakan dengan pengajuan izin lain yang belum ditolak.';
  if (/attendance recorded/i.test(message)) return 'Guru sudah tercatat hadir pada tanggal pengajuan izin tersebut.';
  return message;
}

async function readProfile(userId) {
  const { data, error } = await supabase.from('profiles')
    .select('id, full_name, email, role, school_id, is_active, must_change_password')
    .eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!data || !data.is_active || !['admin', 'teacher'].includes(data.role)) throw new Error('Akun tidak aktif atau belum diberi peran. Hubungi admin sekolah.');
  return data;
}

async function readMany(makeQuery, maxRows = 10000) {
  const pageSize = 1000;
  const rows = [];
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const { data, error } = await makeQuery().range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
  const { data, error } = await makeQuery().range(maxRows, maxRows);
  if (error) throw error;
  if (data?.length) throw new Error(`Data melewati batas pemuatan ${maxRows} baris. Hubungi admin untuk membagi periode rekap.`);
  return rows;
}

function monthBounds(month) {
  const matchedMonth = /^(\d{4})-(\d{2})$/.exec(month || '');
  const validMonth = matchedMonth && Number(matchedMonth[2]) >= 1 && Number(matchedMonth[2]) <= 12;
  const firstDay = validMonth ? `${month}-01` : `${monthISO()}-01`;
  const next = new Date(`${firstDay}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const nextMonth = next.toISOString().slice(0, 10);
  const last = new Date(next.getTime() - 86400000).toISOString().slice(0, 10);
  return { firstDay, nextMonth, last };
}

async function readWorkspace(month) {
  const { firstDay, nextMonth, last } = monthBounds(month);
  const today = todayISO();
  const [schoolsResult, profilesResult, attendanceRows, leaveRows, holidayRows] = await Promise.all([
    supabase.from('schools').select('id, name, level').order('level').order('name'),
    readMany(() => supabase.from('profiles').select('id, full_name, email, role, school_id, is_active, must_change_password').eq('is_active', true).order('full_name').order('id')),
    readMany(() => supabase.from('attendance').select('id, teacher_id, school_id, attendance_date, checked_in_at, qr_session_id')
      .or(`and(attendance_date.gte.${firstDay},attendance_date.lt.${nextMonth}),attendance_date.eq.${today}`)
      .order('checked_in_at', { ascending: false }).order('id')),
    readMany(() => supabase.from('leave_requests').select('id, teacher_id, school_id, leave_type, reason, start_date, end_date, school_days, status, created_at, admin_note')
      .or(`and(start_date.lte.${last},end_date.gte.${firstDay}),status.eq.pending`)
      .order('created_at', { ascending: false }).order('id'), 5000),
    readMany(() => supabase.from('school_holidays').select('id, school_id, holiday_date, label').order('holiday_date').order('id')),
  ]);
  if (schoolsResult.error) throw schoolsResult.error;

  const schools = schoolsResult.data || [];
  const schoolById = new Map(schools.map((school) => [school.id, school]));
  const teachers = (profilesResult || []).filter((person) => person.role === 'teacher').map((person) => ({
    id: person.id,
    name: person.full_name,
    email: person.email,
    mustChangePassword: person.must_change_password,
    level: schoolById.get(person.school_id)?.level || '',
    school: schoolById.get(person.school_id)?.name || '',
    schoolId: person.school_id,
  }));
  const teacherById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
  const attendance = (attendanceRows || []).map((row) => ({
    id: row.id, teacherId: row.teacher_id, schoolId: row.school_id,
    date: row.attendance_date, time: timeOf(row.checked_in_at),
    level: schoolById.get(row.school_id)?.level || '',
    school: schoolById.get(row.school_id)?.name || '',
    status: 'Hadir', source: 'QR dinamis',
  }));
  const leaves = (leaveRows || []).map((row) => ({
    id: row.id, teacherId: row.teacher_id, schoolId: row.school_id,
    teacherName: teacherById.get(row.teacher_id)?.name || 'Guru',
    level: schoolById.get(row.school_id)?.level || '',
    school: schoolById.get(row.school_id)?.name || '',
    kind: row.leave_type, reason: row.reason,
    startDate: row.start_date, endDate: row.end_date, days: row.school_days,
    status: statusText[row.status] || row.status,
    createdAt: row.created_at, note: row.admin_note || '',
  }));
  return { schools, teachers, attendance, leaves, holidays: holidayRows || [] };
}

function useScrollMotion(page) {
  useEffect(() => {
    let cancelled = false;
    let lenis;
    let gsap;
    let tick;
    Promise.all([import('lenis'), import('gsap'), import('gsap/ScrollTrigger')]).then(([lenisModule, gsapModule, triggerModule]) => {
      if (cancelled) return;
      const { ScrollTrigger } = triggerModule;
      gsap = gsapModule.gsap;
      gsap.registerPlugin(ScrollTrigger);
      lenis = new lenisModule.default({ autoRaf: false, smoothWheel: true });
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    });
    return () => {
      cancelled = true;
      if (gsap && tick) gsap.ticker.remove(tick);
      lenis?.destroy();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let context;
    let frame;
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([gsapModule, triggerModule]) => {
      if (cancelled) return;
      const gsap = gsapModule.gsap;
      const { ScrollTrigger } = triggerModule;
      gsap.registerPlugin(ScrollTrigger);
      context = gsap.context(() => {
        gsap.fromTo('.prod-page-enter', { y: 13, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: 'power3.out', clearProps: 'all' });
        gsap.utils.toArray('.prod-reveal').forEach((element) => gsap.fromTo(element, { y: 18, opacity: 0 }, {
          y: 0, opacity: 1, duration: 0.55, ease: 'power3.out',
          scrollTrigger: { trigger: element, start: 'top 92%', once: true },
        }));
      });
      frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); context?.revert(); };
  }, [page]);
}

export default function ProductionApp() {
  if (!isSupabaseConfigured) return <BackendSetup />;
  return <AuthenticatedApp />;
}

function AuthenticatedApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) setProfileError(error.message);
      setUser(data.session?.user || null);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      if (!session) { setProfile(null); setProfileError(''); }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!user) { setProfile(null); setProfileLoading(false); return undefined; }
    setProfileLoading(true);
    readProfile(user.id).then((nextProfile) => {
      if (!cancelled) { setProfile(nextProfile); setProfileError(''); }
    }).catch(async (error) => {
      if (cancelled) return;
      setProfileError(errorText(error));
      if (/not active|not been assigned/i.test(error.message)) await supabase.auth.signOut();
    }).finally(() => { if (!cancelled) setProfileLoading(false); });
    return () => { cancelled = true; };
  }, [user]);

  const signOut = async () => { await supabase.auth.signOut(); setProfile(null); };
  if (!authReady || (user && profileLoading)) return <LoadingScreen />;
  if (!user) return <LoginScreen error={profileError} />;
  if (profileError && !profile) return <AccountIssue message={profileError} onSignOut={signOut} />;
  if (!profile) return <LoadingScreen />;
  if (profile.must_change_password) return <PasswordSetup profile={profile} onComplete={setProfile} onSignOut={signOut} />;
  return <Workspace profile={profile} onSignOut={signOut} />;
}

function LoginScreen({ error }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(error || '');
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    const result = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (result.error) setMessage('Email atau kata sandi tidak cocok, atau akun belum aktif.');
    setBusy(false);
  };
  return <AuthLayout>
    <motion.form className="auth-card" onSubmit={submit} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      <span className="auth-eyebrow">PORTAL SEKOLAH</span><h1>Selamat datang.</h1><p>Masuk memakai akun yang diberikan admin sekolah.</p>
      <label className="field"><span>Email sekolah</span><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@sekolah.id" required /></label>
      <label className="field"><span>Kata sandi</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" required /></label>
      {message && <div className="form-error auth-error">{message}</div>}
      <button className="button button-primary button-full" disabled={busy}>{busy ? 'Memeriksa akun…' : 'Masuk ke aplikasi'} <Icon name="arrow" size={16}/></button>
      <div className="auth-footer"><Icon name="shield" size={15}/> Akun hanya dapat dibuat dan diberi peran oleh admin.</div>
    </motion.form>
  </AuthLayout>;
}

function PasswordSetup({ profile, onComplete, onSignOut }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setMessage('');
    if (password.length < 12) return setMessage('Gunakan kata sandi sekurangnya 12 karakter.');
    if (password !== confirm) return setMessage('Konfirmasi kata sandi belum cocok.');
    setBusy(true);
    const update = await supabase.auth.updateUser({ password });
    if (update.error) { setMessage(errorText(update.error)); setBusy(false); return; }
    const completed = await supabase.rpc('finish_password_setup');
    if (completed.error) { setMessage(errorText(completed.error)); setBusy(false); return; }
    onComplete({ ...profile, must_change_password: false });
    setBusy(false);
  };
  return <AuthLayout><motion.form className="auth-card" onSubmit={submit} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
    <span className="auth-eyebrow">PENGATURAN AKUN</span><h1>Buat kata sandi.</h1><p>Ini hanya perlu dilakukan saat pertama kali masuk. Pilih kata sandi yang tidak digunakan di akun lain.</p>
    <label className="field"><span>Kata sandi baru</span><input type="password" autoComplete="new-password" minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    <label className="field"><span>Ulangi kata sandi</span><input type="password" autoComplete="new-password" minLength={12} value={confirm} onChange={(event) => setConfirm(event.target.value)} required /></label>
    {message && <div className="form-error auth-error">{message}</div>}
    <button className="button button-primary button-full" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan kata sandi'}</button>
    <button className="auth-signout" type="button" onClick={onSignOut}>Keluar dari akun</button>
  </motion.form></AuthLayout>;
}

function AuthLayout({ children }) {
  return <div className="auth-page"><div className="auth-side"><div className="auth-brand"><span className="brand-mark"><Icon name="sparkle" size={20}/></span><span>absen<span> for all</span></span></div><div className="auth-intro"><span className="auth-side-kicker">LEBIH RAPI, LEBIH TERJAGA</span><h2>Setiap hari,<br/><em>lebih teratur.</em></h2><p>Absensi dan pengajuan izin guru dalam satu portal sekolah.</p></div><div className="auth-side-bottom"><Icon name="shield" size={15}/> Akses sekolah yang aman dan terpisah</div></div><div className="auth-main">{children}</div></div>;
}

function AccountIssue({ message, onSignOut }) {
  return <AuthLayout><div className="auth-card account-issue"><span className="auth-eyebrow">AKSES AKUN</span><h1>Akun belum siap.</h1><p>{message}</p><button className="button button-soft button-full" onClick={onSignOut}>Kembali ke halaman masuk</button></div></AuthLayout>;
}

function LoadingScreen() {
  return <div className="loading-screen"><span className="loading-mark"><Icon name="sparkle" size={22}/></span><strong>Memuat portal…</strong></div>;
}

function BackendSetup() {
  return <AuthLayout><div className="auth-card account-issue"><span className="auth-eyebrow">KONFIGURASI BACKEND</span><h1>Sambungkan database.</h1><p>Aplikasi publik hanya menampilkan mode login setelah kredensial Supabase dipasang. Salin contoh dari <code>.env.example</code> ke file <code>.env.local</code>, isi URL dan publishable key proyek, lalu jalankan ulang server.</p><div className="setup-note"><Icon name="shield" size={16}/> Jangan masukkan service role key ke variabel <code>VITE_*</code> atau kode browser.</div></div></AuthLayout>;
}

function Workspace({ profile, onSignOut }) {
  const [data, setData] = useState({ schools: [], teachers: [], attendance: [], leaves: [], holidays: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [page, setPage] = useState('dashboard');
  const [month, setMonth] = useState(monthISO());
  const [selectedLevel, setSelectedLevel] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState('Semua status');
  const [toast, setToast] = useState(null);
  const [qrSchool, setQrSchool] = useState('');
  const [qrSession, setQrSession] = useState(null);
  const [clock, setClock] = useState(Date.now());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [inviteLink, setInviteLink] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const scannerRef = useRef(null);
  const workspaceLoadRef = useRef(0);
  const scanHandledRef = useRef(false);
  const processedUrlQr = useRef('');
  useScrollMotion(page);

  const refresh = useCallback(async () => {
    const loadId = ++workspaceLoadRef.current;
    setLoadError('');
    try {
      const nextData = await readWorkspace(month);
      if (loadId === workspaceLoadRef.current) setData(nextData);
    } catch (error) {
      if (loadId === workspaceLoadRef.current) setLoadError(errorText(error));
    } finally {
      if (loadId === workspaceLoadRef.current) setLoading(false);
    }
  }, [month]);

  useEffect(() => { refresh(); }, [refresh, refreshKey]);
  useEffect(() => {
    if (!qrSchool && data.schools.length) setQrSchool(data.schools[0].name);
  }, [data.schools, qrSchool]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3400);
  }, []);

  const role = profile.role;
  const currentTeacher = data.teachers.find((teacher) => teacher.id === profile.id) || {
    id: profile.id, name: profile.full_name, email: profile.email,
    level: '', school: '', schoolId: profile.school_id,
  };
  const visibleAttendance = role === 'admin' ? data.attendance : data.attendance.filter((row) => row.teacherId === profile.id);
  const visibleLeaves = role === 'admin' ? data.leaves : data.leaves.filter((leave) => leave.teacherId === profile.id);
  const todayAttendance = visibleAttendance.filter((row) => row.date === todayISO());
  const pendingLeaves = data.leaves.filter((leave) => leave.status === 'Menunggu').length;
  const presentPercent = data.teachers.length ? Math.round((data.attendance.filter((row) => row.date === todayISO()).length / data.teachers.length) * 100) : 0;
  const monthAttendance = visibleAttendance.filter((row) => row.date.startsWith(month));
  const monthLeaves = visibleLeaves.filter((leave) => leave.status === 'Disetujui' && leave.startDate.slice(0, 7) <= month && leave.endDate.slice(0, 7) >= month);
  const pageAttendance = monthAttendance.filter((row) => selectedLevel === 'Semua' || row.level === selectedLevel);
  const schools = data.schools.map((school) => school.name);

  const goTo = (next) => { setPage(next); setMobileNavOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const recordAttendance = async (token) => {
    const { error } = await supabase.rpc('check_in_with_qr', { p_token: token });
    if (error) { notify(errorText(error), 'error'); return false; }
    notify('Absensi berhasil dicatat menggunakan waktu server.');
    setRefreshKey((key) => key + 1);
    return true;
  };
  const handleScannedValue = async (value) => {
    try {
      const url = new URL(value, window.location.origin);
      const token = url.searchParams.get('qr') || new URLSearchParams(url.hash.slice(1)).get('qr') || value.trim();
      if (!/^[0-9a-f]{64}$/.test(token)) { notify('QR tidak dikenali.', 'error'); return; }
      setScanOpen(false);
      await recordAttendance(token);
    } catch { notify('QR tidak dikenali.', 'error'); }
  };

  useEffect(() => {
    if (role !== 'teacher') return;
    const url = new URL(window.location.href);
    const token = url.searchParams.get('qr') || new URLSearchParams(url.hash.slice(1)).get('qr');
    if (!token || token === processedUrlQr.current) return;
    processedUrlQr.current = token;
    url.searchParams.delete('qr');
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    recordAttendance(token);
  }, [role, profile.id]);

  useEffect(() => {
    if (page !== 'qr' || role !== 'admin' || !qrSchool) { setQrSession(null); return undefined; }
    const selectedSchool = data.schools.find((school) => school.name === qrSchool);
    if (!selectedSchool) return undefined;
    let cancelled = false;
    let issuing = false;
    const issue = async () => {
      if (issuing) return;
      issuing = true;
      const { data: response, error } = await supabase.rpc('issue_school_qr', { p_school_id: selectedSchool.id });
      issuing = false;
      if (cancelled) return;
      if (error) { setQrSession(null); notify(errorText(error), 'error'); return; }
      setQrSession(response);
    };
    issue();
    const interval = window.setInterval(issue, 50000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [page, role, qrSchool, data.schools, notify]);

  useEffect(() => {
    if (scanOpen || !scannerRef.current) return undefined;
    const scanner = scannerRef.current;
    scannerRef.current = null;
    scanner.stop().catch(() => {}).finally(() => scanner.clear().catch(() => {}));
    return undefined;
  }, [scanOpen]);

  const startScanner = async () => {
    if (role !== 'teacher') return notify('Hanya akun guru yang dapat melakukan absensi.', 'error');
    scanHandledRef.current = false;
    setScanMessage(''); setScanOpen(true);
    window.setTimeout(async () => {
      if (!document.getElementById('prod-qr-reader')) return;
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const scanner = new Html5Qrcode('prod-qr-reader');
        scannerRef.current = scanner;
        await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 235, height: 235 }, aspectRatio: 1 }, async (text) => {
          if (scanHandledRef.current) return;
          scanHandledRef.current = true;
          await scanner.stop(); await scanner.clear(); scannerRef.current = null;
          await handleScannedValue(text);
        }, () => {});
      } catch {
        setScanMessage('Kamera tidak bisa dibuka. Izinkan akses kamera atau coba muat ulang halaman.');
      }
    }, 120);
  };

  const submitLeave = async (entry) => {
    const { error } = await supabase.rpc('submit_leave_request', {
      p_leave_type: entry.kind,
      p_reason: entry.reason,
      p_start_date: entry.startDate,
      p_end_date: entry.endDate,
    });
    if (error) throw new Error(errorText(error));
    await refresh();
  };
  const reviewLeave = async (leaveId, status) => {
    const { error } = await supabase.rpc('review_leave_request', {
      p_request_id: leaveId,
      p_decision: statusValue[status],
      p_admin_note: status === 'Disetujui' ? 'Disetujui oleh admin.' : 'Silakan hubungi admin untuk penjelasan lebih lanjut.',
    });
    if (error) { notify(errorText(error), 'error'); return; }
    notify(status === 'Disetujui' ? 'Pengajuan izin disetujui.' : 'Pengajuan izin ditolak.');
    await refresh();
  };

  const createTeacher = async ({ fullName, email, schoolId }) => {
    const { data: response, error } = await supabase.functions.invoke('manage-user', {
      body: { action: 'create-teacher', fullName, email, schoolId },
    });
    if (error) throw new Error(errorText(error));
    if (response?.error) throw new Error(response.error);
    setInviteLink(response.inviteLink);
    await refresh();
    notify('Akun guru dibuat. Salin tautan undangan sebelum menutup jendela.');
  };
  const resetTeacherPassword = async (teacherId) => {
    const { data: response, error } = await supabase.functions.invoke('manage-user', {
      body: { action: 'reset-teacher-password', teacherId },
    });
    if (error) throw new Error(errorText(error));
    if (response?.error) throw new Error(response.error);
    setInviteLink(response.inviteLink);
    await refresh();
    notify('Tautan pemulihan akun dibuat. Kirimkan secara pribadi kepada guru.');
  };
  const exportCsv = () => {
    const rows = [['Tanggal', 'Waktu', 'Nama guru', 'Tingkat', 'Sekolah', 'Status', 'Catatan']];
    monthAttendance.forEach((row) => rows.push([row.date, row.time, data.teachers.find((person) => person.id === row.teacherId)?.name || currentTeacher.name, row.level, row.school, 'Hadir', 'QR dinamis']));
    visibleLeaves.filter((leave) => leave.status === 'Disetujui').forEach((leave) => {
      const holidayDates = data.holidays.filter((holiday) => holiday.school_id === leave.schoolId).map((holiday) => holiday.holiday_date);
      eachSchoolDay(leave.startDate, leave.endDate, month, (date) => rows.push([date, '', leave.teacherName, leave.level, leave.school, 'Izin disetujui', leave.reason]), holidayDates);
    });
    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `rekap-absen-for-all-${month}.csv`; link.click(); URL.revokeObjectURL(link.href);
    notify('Rekap berhasil diunduh.');
  };

  const qrExpires = qrSession?.expires_at ? new Date(qrSession.expires_at).getTime() : 0;
  const secondsLeft = Math.max(0, Math.ceil((qrExpires - clock) / 1000));
  const qrPayload = qrSession?.token ? `${window.location.origin}${window.location.pathname}#qr=${qrSession.token}` : '';
  const downloadCsv = () => exportCsv();

  if (loading) return <LoadingScreen />;
  if (loadError) return <AuthLayout><div className="auth-card account-issue"><span className="auth-eyebrow">DATA SEKOLAH</span><h1>Data belum termuat.</h1><p>{loadError}</p><button className="button button-primary button-full" onClick={() => { setLoading(true); refresh(); }}>Coba lagi</button><button className="auth-signout" onClick={onSignOut}>Keluar dari akun</button></div></AuthLayout>;

  const nav = NAV_ITEMS.filter((item) => role === 'admin' || !['teachers', 'qr'].includes(item.id));
  return <div className="app-shell production-shell">
    <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
      <a className="brand" href="#dashboard" onClick={(event) => { event.preventDefault(); goTo('dashboard'); }}><span className="brand-mark"><Icon name="sparkle" size={20}/></span><span className="brand-copy"><strong>absen<span> for all</span></strong><small>PORTAL SEKOLAH</small></span></a>
      <div className="workspace-label">MENU UTAMA</div>
      <nav className="main-nav" aria-label="Navigasi utama">{nav.map((item) => <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => goTo(item.id)}><Icon name={item.icon} size={19}/><span>{item.label}</span>{item.id === 'leave' && pendingLeaves > 0 && role === 'admin' && <span className="nav-count">{pendingLeaves}</span>}{page === item.id && <motion.span layoutId="production-nav-glow" className="nav-active-glow"/>}</button>)}</nav>
      <div className="sidebar-spacer"/><div className="help-card"><div className="help-icon"><Icon name="sparkle" size={17}/></div><strong>Butuh bantuan?</strong><p>Hubungi admin sekolah jika ada kendala absensi.</p>{whatsAppLink() ? <a className="help-link" href={whatsAppLink()} target="_blank" rel="noreferrer"><Icon name="message" size={15}/> WhatsApp admin <Icon name="arrow" size={14}/></a> : <span className="help-link help-link-disabled"><Icon name="message" size={15}/> Nomor WhatsApp belum diatur</span>}</div>
      <div className="sidebar-footer"><span className="online-dot"/> Terhubung <span className="footer-version">Akun {role === 'admin' ? 'admin' : 'guru'}</span></div>
    </aside>
    <div className="main-column"><header className="topbar"><button className="icon-button mobile-menu-button" aria-label="Buka menu" onClick={() => setMobileNavOpen((open) => !open)}><Icon name={mobileNavOpen ? 'close' : 'menu'}/></button><div className="breadcrumb"><span>Portal</span><span className="breadcrumb-divider">/</span><strong>{NAV_ITEMS.find((item) => item.id === page)?.label}</strong></div><div className="topbar-actions"><span className="today-chip"><Icon name="calendar" size={16}/>{formatDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'short' })}</span><div className="topbar-separator"/><div className="profile-wrap"><div className="avatar">{profile.full_name.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><div className="profile-text"><strong>{profile.full_name}</strong><span>{role === 'admin' ? 'Administrator' : `${currentTeacher.level} · Guru`}</span></div><button className="signout-button" onClick={onSignOut} title="Keluar" aria-label="Keluar"><Icon name="logout" size={17}/></button></div></div></header>
      <main className="main-content">
        <AnimatePresence mode="wait"><motion.div key={page} className="page-wrap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .2 }}>
          {page === 'dashboard' && <Dashboard role={role} currentTeacher={currentTeacher} teachers={data.teachers} attendance={visibleAttendance} leaves={visibleLeaves} pendingLeaves={role === 'admin' ? pendingLeaves : 0} presentPercent={presentPercent} goTo={goTo} startScanner={startScanner} notify={notify} todayAttendance={todayAttendance}/>}
          {page === 'attendance' && <AttendancePage role={role} currentTeacher={currentTeacher} attendance={pageAttendance} teachers={data.teachers} month={month} setMonth={setMonth} selectedLevel={selectedLevel} setSelectedLevel={setSelectedLevel} startScanner={startScanner}/>}
          {page === 'leave' && <LeavePage role={role} currentTeacher={currentTeacher} teachers={data.teachers} leaves={visibleLeaves} holidays={data.holidays} month={month} approveLeave={reviewLeave} onCreateLeave={submitLeave} notify={notify} filterStatus={filterStatus} setFilterStatus={setFilterStatus} allowAdminCreate={false}/>}
          {page === 'recap' && <RecapPage attendance={monthAttendance} leaves={monthLeaves} holidays={data.holidays} teachers={role === 'teacher' ? [currentTeacher] : data.teachers} month={month} setMonth={setMonth} exportCsv={downloadCsv} selectedLevel={selectedLevel} setSelectedLevel={setSelectedLevel}/>}
          {page === 'qr' && <QrPage schools={schools} qrSchool={qrSchool} setQrSchool={setQrSchool} qrPayload={qrPayload} secondsLeft={secondsLeft} qrTick={clock} notify={notify}/>}
          {page === 'teachers' && role === 'admin' && <AdminTeachersPage teachers={data.teachers} schools={data.schools} onCreateTeacher={createTeacher} onResetPassword={resetTeacherPassword}/>}
        </motion.div></AnimatePresence>
        <footer className="page-footer"><span>© 2026 Absen for all</span><span>Data akun dikelola admin sekolah</span></footer>
      </main></div>

    <AnimatePresence>{scanOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setScanOpen(false)}><motion.div className="scan-modal" initial={{ y: 20, scale: .97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 14, scale: .98, opacity: 0 }} onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">ABSENSI QR</span><h2>Pindai QR sekolah</h2></div><button className="icon-button" onClick={() => setScanOpen(false)} aria-label="Tutup"><Icon name="close"/></button></div><p className="modal-copy">Pindai QR aktif yang ditampilkan admin di sekolahmu.</p><div className="scanner-frame"><div id="prod-qr-reader"/></div>{scanMessage && <div className="form-error">{scanMessage}</div>}<div className="scanner-hint"><Icon name="shield" size={17}/> Token QR divalidasi oleh backend dan kedaluwarsa setelah 60 detik.</div><button className="button button-soft button-full" onClick={() => setScanOpen(false)}>Tutup pemindai</button></motion.div></motion.div>}</AnimatePresence>
    <AnimatePresence>{toast && <motion.div className={`toast toast-${toast.type}`} initial={{ y: 20, opacity: 0, scale: .96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 12, opacity: 0 }}><span className="toast-icon">{toast.type === 'error' ? '!' : '✓'}</span><span>{toast.message}</span></motion.div>}</AnimatePresence>
    <AnimatePresence>{inviteLink && <InviteModal inviteLink={inviteLink} onClose={() => setInviteLink('')} notify={notify}/>}</AnimatePresence>
  </div>;
}

function AdminTeachersPage({ teachers, schools, onCreateTeacher, onResetPassword }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [schoolId, setSchoolId] = useState(schools[0]?.id || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!schools.some((school) => school.id === schoolId) && schools[0]) setSchoolId(schools[0].id); }, [schools, schoolId]);
  const selectedSchool = schools.find((school) => school.id === schoolId);
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await onCreateTeacher({ fullName: fullName.trim(), email: email.trim().toLowerCase(), schoolId }); setFullName(''); setEmail(''); }
    catch (issue) { setError(issue.message || 'Akun guru tidak dapat dibuat.'); }
    finally { setBusy(false); }
  };
  return <>
    <PageHeader eyebrow="AKUN DAN AKSES" title="Data guru" description="Admin membuat akun guru dan mengirim tautan aktivasi pribadi."/>
    <section className="panel teacher-admin-panel prod-reveal"><div className="teacher-admin-heading"><div><span className="eyebrow">BUAT AKUN TERBATAS</span><h2>Undang guru</h2><p>Guru menerima tautan untuk menetapkan kata sandi pertamanya.</p></div><span className="teacher-count-badge"><Icon name="people" size={15}/>{teachers.length} guru</span></div>
      <form className="teacher-form production-teacher-form" onSubmit={submit}><label className="field"><span>Nama lengkap <b>*</b></span><input value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} required/></label><label className="field"><span>Email sekolah <b>*</b></span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required/></label><label className="field"><span>Nama sekolah <b>*</b></span><select value={schoolId} onChange={(event) => setSchoolId(event.target.value)} required>{schools.map((school) => <option key={school.id} value={school.id}>{school.name} · {school.level}</option>)}</select></label><div className="teacher-form-action"><button className="button button-primary" disabled={busy || !selectedSchool}><Icon name="plus" size={16}/>{busy ? 'Membuat akun…' : 'Buat akun guru'}</button></div></form>
      {error && <div className="form-error">{error}</div>}
      <div className="setup-note invite-note"><Icon name="shield" size={16}/> Tautan aktivasi bersifat pribadi dan hanya ditampilkan sekali setelah akun dibuat.</div>
    </section>
    <section className="panel table-panel teacher-list-panel prod-reveal"><div className="table-toolbar"><div><h2>Daftar akun guru</h2><p>Hak akses guru ditetapkan dari profil server.</p></div></div>{teachers.length ? <div className="table-scroll"><table><thead><tr><th>GURU</th><th>TINGKAT / SEKOLAH</th><th>EMAIL</th><th>STATUS</th><th>AKUN</th></tr></thead><tbody>{teachers.map((teacher) => <tr key={teacher.id}><td><div className="person-cell"><div className="person-avatar">{teacher.name.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><strong>{teacher.name}</strong></div></td><td><div className="school-cell"><span className={`level-chip level-${teacher.level.toLowerCase()}`}>{teacher.level}</span><span>{teacher.school}</span></div></td><td>{teacher.email}</td><td><span className={`status-pill ${teacher.mustChangePassword ? 'status-pending' : 'status-approved'}`}><i/>{teacher.mustChangePassword ? 'Perlu aktivasi' : 'Aktif'}</span></td><td><button className="table-action" onClick={async () => { try { await onResetPassword(teacher.id); } catch (issue) { setError(issue.message); } }}>Buat tautan pemulihan</button></td></tr>)}</tbody></table></div> : <div className="empty-state"><h3>Belum ada akun guru</h3><p>Buat akun guru dari formulir di atas.</p></div>}</section>
  </>;
}

function InviteModal({ inviteLink, onClose, notify }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink); notify('Tautan aktivasi disalin. Kirimkan secara pribadi kepada guru.'); }
    catch { notify('Tidak dapat menyalin tautan. Pilih dan salin teks tautan.', 'error'); }
  };
  return <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}><motion.div className="scan-modal invite-modal" initial={{ y: 18, scale: .97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 12, opacity: 0 }} onClick={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">AKUN GURU DIBUAT</span><h2>Salin tautan aktivasi</h2></div><button className="icon-button" onClick={onClose} aria-label="Tutup"><Icon name="close"/></button></div><p className="modal-copy">Kirim tautan ini langsung ke guru yang bersangkutan. Tautan satu kali ini mengizinkan guru menetapkan kata sandinya.</p><textarea className="invite-link-field" readOnly value={inviteLink}/><button className="button button-primary button-full" onClick={copy}><Icon name="download" size={16}/> Salin tautan aktivasi</button><button className="auth-signout" onClick={onClose}>Saya sudah menyimpan tautannya</button></motion.div></motion.div>;
}

function eachSchoolDay(start, end, month, callback, holidayDates = []) {
  const date = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  const holidays = new Set(holidayDates);
  while (date <= last) {
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (date.getDay() !== 0 && date.getDay() !== 6 && !holidays.has(value) && value.startsWith(month)) callback(value);
    date.setDate(date.getDate() + 1);
  }
}

function escapeCsvCell(cell) {
  const value = String(cell ?? '');
  const safeValue = /^[\u0000-\u0020]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}

function whatsAppLink() {
  const configured = ADMIN_WHATSAPP_NUMBER.replace(/\D/g, '');
  return configured ? `https://wa.me/${configured}?text=${encodeURIComponent('Halo admin, saya membutuhkan bantuan terkait absensi guru.')}` : '#';
}
