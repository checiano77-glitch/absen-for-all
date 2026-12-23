import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { ADMIN_WHATSAPP_NUMBER } from './config.js';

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
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const monthISO = () => todayISO().slice(0, 7);
const id = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const safeRead = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

const seedTeachers = [
  { id: 'g-001', name: 'Bu Ratna Puspita', level: 'TK', school: 'TK Pelita Harapan', email: 'ratna@sekolah.id' },
  { id: 'g-002', name: 'Pak Dimas Pratama', level: 'SD', school: 'SD Negeri 01', email: 'dimas@sekolah.id' },
  { id: 'g-003', name: 'Bu Sari Wulandari', level: 'SMP', school: 'SMP Negeri 04', email: 'sari@sekolah.id' },
  { id: 'g-004', name: 'Pak Arif Nugroho', level: 'SMK', school: 'SMK Karya Bangsa', email: 'arif@sekolah.id' },
  { id: 'g-005', name: 'Bu Maya Lestari', level: 'SD', school: 'SD Negeri 01', email: 'maya@sekolah.id' },
];

const makeSampleData = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const date = todayISO();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayISO = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  return {
    version: 1,
    teachers: seedTeachers,
    attendance: [
      { id: id(), teacherId: 'g-001', date, time: '07:08', level: 'TK', school: 'TK Pelita Harapan', status: 'Hadir', source: 'QR' },
      { id: id(), teacherId: 'g-002', date, time: '07:16', level: 'SD', school: 'SD Negeri 01', status: 'Hadir', source: 'QR' },
      { id: id(), teacherId: 'g-003', date, time: '07:23', level: 'SMP', school: 'SMP Negeri 04', status: 'Hadir', source: 'QR' },
      { id: id(), teacherId: 'g-004', date: yesterdayISO, time: '07:12', level: 'SMK', school: 'SMK Karya Bangsa', status: 'Hadir', source: 'QR' },
      { id: id(), teacherId: 'g-005', date: yesterdayISO, time: '07:04', level: 'SD', school: 'SD Negeri 01', status: 'Hadir', source: 'QR' },
      { id: id(), teacherId: 'g-001', date: `${yyyy}-${mm}-03`, time: '07:10', level: 'TK', school: 'TK Pelita Harapan', status: 'Hadir', source: 'QR' },
    ],
    leaves: [
      { id: id(), teacherId: 'g-004', teacherName: 'Pak Arif Nugroho', level: 'SMK', school: 'SMK Karya Bangsa', kind: 'Sakit', reason: 'Sedang kurang sehat dan perlu beristirahat.', startDate: date, endDate: date, days: 1, status: 'Menunggu', createdAt: new Date().toISOString(), note: '' },
      { id: id(), teacherId: 'g-005', teacherName: 'Bu Maya Lestari', level: 'SD', school: 'SD Negeri 01', kind: 'Urusan keluarga', reason: 'Ada keperluan keluarga yang perlu ditangani.', startDate: yesterdayISO, endDate: yesterdayISO, days: 1, status: 'Disetujui', createdAt: new Date(Date.now() - 86400000).toISOString(), note: 'Disetujui oleh admin.' },
      { id: id(), teacherId: 'g-002', teacherName: 'Pak Dimas Pratama', level: 'SD', school: 'SD Negeri 01', kind: 'Dinas', reason: 'Mengikuti kegiatan koordinasi guru.', startDate: `${yyyy}-${mm}-18`, endDate: `${yyyy}-${mm}-19`, days: 2, status: 'Ditolak', createdAt: new Date(Date.now() - 172800000).toISOString(), note: 'Tanggal kegiatan perlu disesuaikan.' },
    ],
    holidays: [],
  };
};

export function Icon({ name, size = 20, strokeWidth = 1.8 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    check: <><path d="M20 7 10 17l-5-5"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h.01M12 15h.01M16 15h.01"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m8 14 4-4 4 3 5-7"/></>,
    qr: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v2M17 20h2M20 19v2"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
    down: <path d="m7 10 5 5 5-5"/>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    people: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6"/></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></>,
    close: <path d="m18 6-12 12M6 6l12 12"/>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
    camera: <><path d="M14 4h-4l-2 3H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    sparkle: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></>,
    filter: <><path d="M4 7h16M7 12h10M10 17h4"/></>,
    message: <><path d="M20.2 11.7a8.2 8.2 0 0 1-8.2 8.2 8.6 8.6 0 0 1-3.7-.9L4 20l1-4a8.2 8.2 0 1 1 15.2-4.3Z"/><path d="M8.7 8.4c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.5.4l.6 1.4c.1.2 0 .4-.1.6l-.5.6c-.1.1-.2.3-.1.5.4.7 1 1.3 1.7 1.7.2.1.4.1.5 0l.7-.7c.2-.2.4-.2.6-.1l1.3.6c.3.1.4.3.4.5 0 .4-.2 1-.6 1.3-.4.4-1 .6-1.6.5-.8-.1-1.7-.4-2.7-1.2-.9-.7-1.7-1.6-2.1-2.4-.5-.9-.6-1.7-.4-2.3.1-.4.3-.7.5-.9Z"/></>,
  };
  return <svg {...common}>{paths[name] || paths.sparkle}</svg>;
}

const formatDate = (date, options = { day: 'numeric', month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat('id-ID', options).format(new Date(`${date}T12:00:00`));
const formatTime = (date) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(date));
const monthName = (value) => new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(`${value}-15T12:00:00`));

function App() {
  const [data, setData] = useState(() => safeRead('absen-for-all:data', null) || makeSampleData());
  const [activePage, setActivePage] = useState('dashboard');
  const [role, setRole] = useState(() => safeRead('absen-for-all:role', 'admin'));
  const [teacherId, setTeacherId] = useState(() => safeRead('absen-for-all:teacher', seedTeachers[0].id));
  const [month, setMonth] = useState(monthISO());
  const [toast, setToast] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState('Semua');
  const [qrSchool, setQrSchool] = useState('SD Negeri 01');
  const [qrTick, setQrTick] = useState(Date.now());
  const [filterStatus, setFilterStatus] = useState('Semua status');
  const mainRef = useRef(null);
  const scannerRef = useRef(null);
  const scanHandledRef = useRef(false);
  const initialQrHandledRef = useRef(false);
  const toastTimer = useRef(null);

  useEffect(() => localStorage.setItem('absen-for-all:data', JSON.stringify(data)), [data]);
  useEffect(() => localStorage.setItem('absen-for-all:role', JSON.stringify(role)), [role]);
  useEffect(() => localStorage.setItem('absen-for-all:teacher', JSON.stringify(teacherId)), [teacherId]);

  useEffect(() => {
    let cancelled = false;
    let lenis;
    let gsap;
    let tick;
    Promise.all([import('lenis'), import('gsap'), import('gsap/ScrollTrigger')]).then(([lenisModule, gsapModule, scrollModule]) => {
      if (cancelled) return;
      const LenisClass = lenisModule.default;
      const { ScrollTrigger } = scrollModule;
      gsap = gsapModule.gsap;
      gsap.registerPlugin(ScrollTrigger);
      lenis = new LenisClass({ autoRaf: false, smoothWheel: true });
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    });
    return () => {
      cancelled = true;
      if (gsap && tick) gsap.ticker.remove(tick);
      if (lenis) lenis.destroy();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let context;
    let refreshId;
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([gsapModule, scrollModule]) => {
      if (cancelled) return;
      const gsap = gsapModule.gsap;
      const { ScrollTrigger } = scrollModule;
      gsap.registerPlugin(ScrollTrigger);
      context = gsap.context(() => {
        gsap.fromTo('.page-enter', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out', stagger: 0.07, clearProps: 'all' });
        gsap.utils.toArray('.reveal-card').forEach((element) => {
          gsap.fromTo(element, { y: 22, opacity: 0 }, {
            y: 0, opacity: 1, duration: 0.65, ease: 'power3.out',
            scrollTrigger: { trigger: element, start: 'top 92%', once: true },
          });
        });
      }, mainRef);
      refreshId = requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(refreshId);
      context?.revert();
    };
  }, [activePage]);

  useEffect(() => {
    const interval = window.setInterval(() => setQrTick(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (role === 'teacher' && activePage === 'teachers') setActivePage('dashboard');
  }, [activePage, role]);

  useEffect(() => {
    if (scanOpen || !scannerRef.current) return undefined;
    const scanner = scannerRef.current;
    scannerRef.current = null;
    scanner.stop().catch(() => {}).finally(() => scanner.clear().catch(() => {}));
    return undefined;
  }, [scanOpen]);

  const currentTeacher = data.teachers.find((teacher) => teacher.id === teacherId) || data.teachers[0];
  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const openWhatsApp = () => {
    const number = ADMIN_WHATSAPP_NUMBER.replace(/\D/g, '');
    if (!number) return notify('Tambahkan nomor admin di src/config.js untuk mengaktifkan WhatsApp.', 'error');
    const message = encodeURIComponent('Halo admin, saya ingin bertanya mengenai absensi guru.');
    window.open(`https://wa.me/${number}?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  const registerAttendance = useCallback((school, source = 'QR') => {
    const teacher = data.teachers.find((item) => item.id === teacherId) || data.teachers[0];
    if (!teacher) return notify('Tambahkan data guru terlebih dahulu.', 'error');
    const existing = data.attendance.some((item) => item.teacherId === teacher.id && item.date === todayISO());
    if (existing) return notify(`${teacher.name} sudah tercatat hadir hari ini.`, 'error');
    const now = new Date();
    const row = {
      id: id(), teacherId: teacher.id, date: todayISO(),
      time: formatTime(now), level: teacher.level, school: school || teacher.school,
      status: 'Hadir', source,
    };
    setData((prev) => ({ ...prev, attendance: [row, ...prev.attendance] }));
    notify(`Absensi ${teacher.name} berhasil dicatat.`);
  }, [data.attendance, data.teachers, notify, teacherId]);

  const goTo = (page) => {
    setActivePage(page);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScannedValue = (raw) => {
    try {
      const url = new URL(raw, window.location.origin);
      const school = url.searchParams.get('school');
      const expires = Number(url.searchParams.get('expires'));
      const token = url.searchParams.get('token');
      if (!school || !token || !expires || expires < Date.now() || expires - Date.now() > 70000) {
        notify('QR sudah kedaluwarsa atau tidak valid. Minta QR terbaru.', 'error');
        return;
      }
      const request = data.leaves.find((leave) => leave.teacherId === teacherId && leave.status === 'Disetujui' && leave.startDate <= todayISO() && leave.endDate >= todayISO());
      if (request) return notify('Absensi tidak dicatat karena izin guru sudah disetujui hari ini.', 'error');
      setScanOpen(false);
      registerAttendance(school, 'QR dinamis');
    } catch {
      notify('QR tidak dikenali. Pindai QR Absen for all.', 'error');
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!initialQrHandledRef.current && params.has('token') && params.has('school')) {
      initialQrHandledRef.current = true;
      handleScannedValue(window.location.href);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []); // QR opened directly by a teacher: process it once.

  const visibleAttendance = role === 'teacher' ? data.attendance.filter((item) => item.teacherId === teacherId) : data.attendance;
  const visibleLeaves = role === 'teacher' ? data.leaves.filter((item) => item.teacherId === teacherId) : data.leaves;
  const todayAttendance = visibleAttendance.filter((item) => item.date === todayISO());
  const monthAttendance = visibleAttendance.filter((item) => item.date.startsWith(month));
  const monthLeaves = visibleLeaves.filter((item) => item.status === 'Disetujui' && item.startDate.slice(0, 7) <= month && item.endDate.slice(0, 7) >= month);
  const activeTeachers = data.teachers;
  const pendingLeaves = data.leaves.filter((item) => item.status === 'Menunggu').length;
  const presentPercent = activeTeachers.length ? Math.round((todayAttendance.length / activeTeachers.length) * 100) : 0;

  const approveLeave = (leaveId, status) => {
    const request = data.leaves.find((leave) => leave.id === leaveId);
    if (status === 'Disetujui' && request) {
      const conflict = data.attendance.find((row) => row.teacherId === request.teacherId && row.date >= request.startDate && row.date <= request.endDate);
      if (conflict) return notify(`Persetujuan dibatalkan: guru sudah tercatat hadir pada ${formatDate(conflict.date, { day: 'numeric', month: 'short' })}.`, 'error');
    }
    setData((prev) => ({
      ...prev,
      leaves: prev.leaves.map((leave) => leave.id === leaveId
        ? { ...leave, status, note: status === 'Disetujui' ? 'Disetujui oleh admin.' : 'Pengajuan belum dapat disetujui. Silakan hubungi admin.' }
        : leave),
    }));
    notify(status === 'Disetujui' ? 'Pengajuan izin disetujui.' : 'Pengajuan izin ditolak.', status === 'Disetujui' ? 'success' : 'error');
  };

  const resetDemo = () => {
    const fresh = makeSampleData();
    setData(fresh);
    setRole('admin');
    setTeacherId(fresh.teachers[0].id);
    setMonth(monthISO());
    notify('Data demo dikembalikan ke kondisi awal.');
  };

  const exportCsv = () => {
    const rows = [['Tanggal', 'Waktu', 'Nama guru', 'Tingkat', 'Sekolah', 'Status', 'Sumber / alasan']];
    const teachersById = new Map(data.teachers.map((teacher) => [teacher.id, teacher]));
    monthAttendance.forEach((item) => rows.push([
      item.date, item.time, teachersById.get(item.teacherId)?.name || 'Guru', item.level, item.school, item.status, item.source,
    ]));
    visibleLeaves.filter((leave) => leave.status === 'Disetujui').forEach((leave) => {
      eachSchoolDayInMonth(leave.startDate, leave.endDate, month, (date) => rows.push([
        date, '', leave.teacherName, leave.level, leave.school, 'Izin disetujui', leave.reason,
      ]));
    });
    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `rekap-absensi-${month}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    notify('Rekap kehadiran dan izin berhasil diunduh.');
  };

  const filteredAttendance = monthAttendance.filter((item) => selectedLevel === 'Semua' || item.level === selectedLevel);
  const pageAttendance = filteredAttendance.filter((item) => role === 'admin' || item.teacherId === teacherId);
  const schools = [...new Set(data.teachers.map((teacher) => teacher.school))];
  const qrWindowStart = Math.floor(qrTick / 60000) * 60000;
  const qrExpires = qrWindowStart + 60000;
  const qrToken = `${qrWindowStart.toString(36)}-${qrSchool.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}`;
  const qrPayload = `${window.location.origin}${window.location.pathname}?school=${encodeURIComponent(qrSchool)}&token=${qrToken}&expires=${qrExpires}`;
  const secondsLeft = Math.max(0, Math.ceil((qrExpires - qrTick) / 1000));

  const startScanner = async () => {
    scanHandledRef.current = false;
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      await scannerRef.current.clear().catch(() => {});
      scannerRef.current = null;
    }
    setScanOpen(true);
    window.setTimeout(async () => {
      const target = document.getElementById('qr-reader');
      if (!target) return;
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const scanner = new Html5Qrcode('qr-reader');
        scannerRef.current = scanner;
        await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 }, async (decodedText) => {
          if (scanHandledRef.current) return;
          scanHandledRef.current = true;
          await scanner.stop();
          await scanner.clear();
          scannerRef.current = null;
          handleScannedValue(decodedText);
        }, () => {});
      } catch {
        notify('Kamera tidak bisa dibuka. Cek izin kamera atau gunakan QR lewat tautan.', 'error');
      }
    }, 120);
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#dashboard" onClick={(event) => { event.preventDefault(); goTo('dashboard'); }}>
          <span className="brand-mark"><span className="brand-mark-inner"><Icon name="sparkle" size={20} /></span></span>
          <span className="brand-copy"><strong>absen<span> for all</span></strong><small>PORTAL GURU</small></span>
        </a>

        <div className="workspace-label">MENU UTAMA</div>
        <nav className="main-nav" aria-label="Navigasi utama">
          {NAV_ITEMS.filter((item) => role === 'admin' || item.id !== 'teachers').map((item) => (
            <button key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => goTo(item.id)}>
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === 'leave' && pendingLeaves > 0 && role === 'admin' && <span className="nav-count">{pendingLeaves}</span>}
              {activePage === item.id && <motion.span layoutId="nav-glow" className="nav-active-glow" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <div className="help-card">
          <div className="help-icon"><Icon name="sparkle" size={17} /></div>
          <strong>Butuh bantuan?</strong>
          <p>Hubungi admin sekolah jika ada kendala absensi.</p>
          <button className="help-link" onClick={openWhatsApp}><Icon name="message" size={15}/> WhatsApp admin <Icon name="arrow" size={14} /></button>
        </div>
        <div className="sidebar-footer"><span className="online-dot" /> Sistem aktif <span className="footer-version">v1.0.0</span></div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label="Buka menu" onClick={() => setMobileNavOpen((open) => !open)}><Icon name={mobileNavOpen ? 'close' : 'menu'} /></button>
          <div className="breadcrumb"><span>Portal</span><span className="breadcrumb-divider">/</span><strong>{NAV_ITEMS.find((item) => item.id === activePage)?.label}</strong></div>
          <div className="topbar-actions">
            <span className="today-chip"><Icon name="calendar" size={16} /> {formatDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'short' })}</span>
            <button className="icon-button notification-button" aria-label="Notifikasi" onClick={() => { goTo('leave'); notify(`${pendingLeaves} pengajuan izin menunggu persetujuan.`); }}><Icon name="bell" size={19} />{pendingLeaves > 0 && <span className="notification-dot" />}</button>
            <div className="topbar-separator" />
            <div className="profile-wrap">
              <div className="avatar">{role === 'admin' ? 'AD' : (currentTeacher?.name || 'GU').split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div>
              <div className="profile-text"><strong>{role === 'admin' ? 'Admin Sekolah' : currentTeacher?.name}</strong><span>{role === 'admin' ? 'Administrator' : `${currentTeacher?.level} · Guru`}</span></div>
              <Icon name="down" size={15} />
            </div>
          </div>
        </header>

        <main className="main-content" ref={mainRef}>
          <AnimatePresence mode="wait">
            <motion.div key={activePage} className="page-wrap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.2 }}>
              {activePage === 'dashboard' && <Dashboard
                role={role} currentTeacher={currentTeacher} teachers={data.teachers} attendance={visibleAttendance}
                leaves={visibleLeaves} pendingLeaves={role === 'admin' ? pendingLeaves : 0} presentPercent={presentPercent}
                goTo={goTo} startScanner={startScanner} notify={notify} setRole={setRole}
                setTeacherId={setTeacherId} todayAttendance={todayAttendance}
              />}
              {activePage === 'attendance' && <AttendancePage
                role={role} currentTeacher={currentTeacher} attendance={pageAttendance} teachers={data.teachers}
                month={month} setMonth={setMonth} selectedLevel={selectedLevel} setSelectedLevel={setSelectedLevel}
                registerAttendance={registerAttendance} startScanner={startScanner}
              />}
              {activePage === 'teachers' && role === 'admin' && <TeachersPage teachers={data.teachers} setData={setData} notify={notify} />}
              {activePage === 'leave' && <LeavePage
                role={role} currentTeacher={currentTeacher} teachers={data.teachers} leaves={visibleLeaves}
                holidays={data.holidays}
                month={month} approveLeave={approveLeave} onCreateLeave={(entry) => setData((prev) => ({ ...prev, leaves: [entry, ...prev.leaves] }))} notify={notify} filterStatus={filterStatus} setFilterStatus={setFilterStatus}
              />}
              {activePage === 'recap' && <RecapPage
                attendance={monthAttendance} leaves={monthLeaves} holidays={data.holidays} teachers={role === 'teacher' ? [currentTeacher] : data.teachers} month={month} setMonth={setMonth}
                exportCsv={exportCsv} selectedLevel={selectedLevel} setSelectedLevel={setSelectedLevel}
              />}
              {activePage === 'qr' && <QrPage
                schools={schools} qrSchool={qrSchool} setQrSchool={setQrSchool} qrPayload={qrPayload}
                secondsLeft={secondsLeft} qrTick={qrTick} notify={notify}
              />}
            </motion.div>
          </AnimatePresence>
          <footer className="page-footer"><span>© 2026 Absen for all</span><span>Dibuat untuk sekolah yang terus bertumbuh <span className="footer-heart">♥</span></span></footer>
        </main>
      </div>

      <AnimatePresence>
        {scanOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setScanOpen(false)}>
          <motion.div className="scan-modal" initial={{ y: 20, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 14, scale: 0.98, opacity: 0 }} onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading"><div><span className="eyebrow">ABSENSI QR</span><h2>Pindai QR sekolah</h2></div><button className="icon-button" aria-label="Tutup" onClick={() => setScanOpen(false)}><Icon name="close" /></button></div>
            <p className="modal-copy">Arahkan kamera ke QR dinamis yang sedang ditampilkan di sekolah.</p>
            <div className="scanner-frame"><div id="qr-reader" /></div>
            <div className="scanner-hint"><Icon name="shield" size={17} /> QR berubah setiap 60 detik untuk menjaga keabsahan absensi.</div>
            <button className="button button-soft button-full" onClick={() => setScanOpen(false)}>Tutup pemindai</button>
          </motion.div>
        </motion.div>}
      </AnimatePresence>

      <AnimatePresence>
        {toast && <motion.div className={`toast toast-${toast.type}`} initial={{ y: 20, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 12, opacity: 0 }}>
          <span className="toast-icon">{toast.type === 'error' ? '!' : '✓'}</span><span>{toast.message}</span>
        </motion.div>}
      </AnimatePresence>

      <div className="demo-tools">
        <span className="demo-label"><span className="demo-dot" /> DEMO</span>
        <label className="demo-select-wrap"><span>Mode</span><select value={role} onChange={(event) => setRole(event.target.value)}><option value="admin">Admin sekolah</option><option value="teacher">Guru</option></select></label>
        {role === 'teacher' && <label className="demo-select-wrap"><span>Guru</span><select value={teacherId} onChange={(event) => setTeacherId(event.target.value)}>{data.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>}
        <button className="demo-reset" onClick={resetDemo}>Reset data</button>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, action }) {
  return <div className="page-header page-enter"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <div className="header-action">{action}</div>}</div>;
}

function StatCard({ icon, label, value, suffix, hint, tone = 'purple', trend }) {
  return <motion.div className={`stat-card reveal-card stat-${tone}`} whileHover={{ y: -3 }} transition={{ type: 'spring', stiffness: 280, damping: 20 }}>
    <div className="stat-top"><span className="stat-icon"><Icon name={icon} size={19} /></span>{trend && <span className="stat-trend">{trend}</span>}</div>
    <div className="stat-label">{label}</div><div className="stat-value">{value}<span>{suffix}</span></div><div className="stat-hint">{hint}</div>
  </motion.div>;
}

function TeachersPage({ teachers, setData, notify }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [level, setLevel] = useState('SD');
  const [school, setSchool] = useState('');
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim() || !school.trim()) return setError('Nama guru dan nama sekolah harus diisi.');
    if (email.trim() && teachers.some((teacher) => teacher.email?.toLowerCase() === email.trim().toLowerCase())) {
      return setError('Email ini sudah digunakan oleh guru lain.');
    }
    const teacher = { id: id(), name: name.trim(), email: email.trim(), level, school: school.trim() };
    setData((prev) => ({ ...prev, teachers: [...prev.teachers, teacher] }));
    setName(''); setEmail(''); setSchool(''); setError('');
    notify(`${teacher.name} berhasil ditambahkan.`);
  };

  return <>
    <PageHeader eyebrow="DATA SEKOLAH" title="Data guru" description="Kelola daftar guru yang digunakan untuk absensi, izin, dan rekap." />
    <section className="panel teacher-admin-panel reveal-card">
      <div className="teacher-admin-heading"><div><span className="eyebrow">TAMBAHKAN PENGGUNA</span><h2>Guru baru</h2><p>Nama dan sekolah akan ditampilkan pada data kehadiran.</p></div><span className="teacher-count-badge"><Icon name="people" size={15}/> {teachers.length} guru</span></div>
      <form className="teacher-form" onSubmit={submit}>
        <label className="field"><span>Nama lengkap <b>*</b></span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: Bu Ani Permata" required /></label>
        <label className="field"><span>Email guru</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@sekolah.id" /></label>
        <label className="field"><span>Tingkat <b>*</b></span><select value={level} onChange={(event) => setLevel(event.target.value)}>{SCHOOL_LEVELS.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="field"><span>Nama sekolah <b>*</b></span><input value={school} onChange={(event) => setSchool(event.target.value)} placeholder="Contoh: SD Negeri 01" required /></label>
        <div className="teacher-form-action">{error && <span className="form-error">{error}</span>}<button className="button button-primary" type="submit"><Icon name="plus" size={16}/> Tambahkan guru</button></div>
      </form>
    </section>
    <section className="panel table-panel teacher-list-panel reveal-card"><div className="table-toolbar"><div><h2>Daftar guru</h2><p>Guru yang terdaftar untuk absensi dan pengajuan izin.</p></div></div>
      <div className="table-scroll"><table><thead><tr><th>GURU</th><th>TINGKAT / SEKOLAH</th><th>EMAIL</th><th>STATUS</th></tr></thead><tbody>{teachers.map((teacher) => <tr key={teacher.id}><td><div className="person-cell"><div className="person-avatar">{teacher.name.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><strong>{teacher.name}</strong></div></td><td><div className="school-cell"><span className={`level-chip level-${teacher.level.toLowerCase()}`}>{teacher.level}</span><span>{teacher.school}</span></div></td><td>{teacher.email || 'Belum diisi'}</td><td><span className="status-pill status-approved"><i/>Aktif</span></td></tr>)}</tbody></table></div>
    </section>
  </>;
}

export function Dashboard({ role, currentTeacher, teachers, attendance, leaves, pendingLeaves, presentPercent, goTo, startScanner, notify, setRole, setTeacherId, todayAttendance }) {
  const date = todayISO();
  const myAttendance = attendance.find((item) => item.teacherId === currentTeacher?.id && item.date === date);
  const myPending = leaves.filter((item) => item.teacherId === currentTeacher?.id && item.status === 'Menunggu').length;
  const recent = [...attendance].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).slice(0, 5);
  const byId = new Map(teachers.map((teacher) => [teacher.id, teacher]));
  const week = Array.from({ length: 7 }, (_, index) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + index);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { label: new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(d).slice(0, 2), count: attendance.filter((item) => item.date === key).length };
  });
  const maxCount = Math.max(teachers.length, ...week.map((item) => item.count), 1);

  return <>
    <PageHeader eyebrow="DASHBOARD" title={role === 'admin' ? 'Selamat datang, Admin 👋' : `Halo, ${currentTeacher?.name.split(' ')[0]} 👋`} description={formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} action={<button className="button button-primary" onClick={role === 'admin' ? () => goTo('qr') : startScanner}><Icon name={role === 'admin' ? 'qr' : 'camera'} size={17} />{role === 'admin' ? 'Tampilkan QR' : 'Absen sekarang'}<Icon name="arrow" size={16} /></button>} />
    {role === 'teacher' ? <div className="teacher-welcome page-enter">
      <div className="teacher-welcome-copy"><span className="welcome-kicker">HARI INI · {currentTeacher?.level}</span><h2>Semoga harimu<br /><em>menyenangkan.</em></h2><p>{currentTeacher?.school}</p><div className="welcome-actions"><button className="button button-light" onClick={startScanner}><Icon name="camera" size={17} /> Pindai QR hadir</button><button className="text-button light-text" onClick={() => goTo('leave')}>Ajukan izin <Icon name="arrow" size={15} /></button></div></div>
      <div className="welcome-illustration"><div className="welcome-orbit orbit-one"/><div className="welcome-orbit orbit-two"/><div className="welcome-card"><div className="welcome-card-mark"><Icon name="check" size={23}/></div><span>STATUS HARI INI</span><strong>{myAttendance ? 'Hadir' : 'Belum absen'}</strong><small>{myAttendance ? `Tercatat pukul ${myAttendance.time}` : 'Jangan lupa untuk absen'}</small></div><div className="welcome-stamp">{new Date().getDate()}<small>{new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date()).toUpperCase()}</small></div></div>
    </div> : <div className="stats-grid page-enter">
      <StatCard icon="people" label="Total guru" value={teachers.length} hint="Guru aktif terdaftar" tone="purple" trend="Semua tingkat" />
      <StatCard icon="check" label="Hadir hari ini" value={todayAttendance.length} suffix={<span> / {teachers.length}</span>} hint="Guru telah melakukan absensi" tone="pink" trend={`${presentPercent}% kehadiran`} />
      <StatCard icon="calendar" label="Menunggu persetujuan" value={pendingLeaves} hint="Pengajuan izin perlu ditinjau" tone="peach" trend={pendingLeaves ? 'Perlu tindakan' : 'Semua beres'} />
      <StatCard icon="chart" label="Tingkat kehadiran" value={presentPercent} suffix="%" hint="Dari total guru hari ini" tone="lavender" trend="Hari ini" />
    </div>}

    {role === 'admin' ? <div className="dashboard-grid">
      <section className="panel attendance-chart-panel reveal-card">
        <div className="panel-heading"><div><span className="eyebrow">AKTIVITAS</span><h2>Ringkasan kehadiran</h2><p>Aktivitas absensi selama 7 hari terakhir</p></div><button className="select-button" onClick={() => notify('Grafik menampilkan jumlah guru yang hadir per hari.')}>7 hari <Icon name="down" size={15}/></button></div>
        <div className="chart-summary"><div><strong>{attendance.filter((item) => item.date.startsWith(monthISO())).length}</strong><span> absensi tercatat bulan ini</span></div><div className="chart-legend"><i /> Kehadiran</div></div>
        <div className="bar-chart">{week.map((item, index) => <div className="bar-column" key={`${item.label}-${index}`}><div className="bar-track"><motion.div className={`bar-fill ${index === week.length - 1 ? 'bar-today' : ''}`} initial={{ height: 0 }} animate={{ height: `${Math.max(item.count ? 12 : 3, (item.count / maxCount) * 100)}%` }} transition={{ duration: 0.6, delay: index * 0.06, ease: 'easeOut' }} /></div><span>{item.label}</span></div>)}</div>
        <div className="chart-footnote"><span><span className="chart-foot-icon"><Icon name="sparkle" size={14}/></span> Rekap otomatis dari catatan kehadiran</span><button className="text-button" onClick={() => goTo('recap')}>Lihat rekap <Icon name="arrow" size={15}/></button></div>
      </section>
      <section className="panel today-panel reveal-card">
        <div className="panel-heading"><div><span className="eyebrow">HARI INI</span><h2>Ringkasan sekolah</h2><p>{formatDate(date, { day: 'numeric', month: 'long' })}</p></div><button className="round-action" aria-label="Lihat absensi" onClick={() => goTo('attendance')}><Icon name="arrow" size={17}/></button></div>
        <div className="attendance-progress-wrap"><div className="attendance-progress"><div className="progress-track"><motion.div className="progress-fill" initial={{ width: 0 }} animate={{ width: `${presentPercent}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}/></div><div className="progress-numbers"><strong>{todayAttendance.length}<span> hadir</span></strong><span>{Math.max(0, teachers.length - todayAttendance.length)} belum absen</span></div></div><div className="progress-ring" style={{ '--progress': `${presentPercent}%` }}><div><strong>{presentPercent}%</strong><small>hadir</small></div></div></div>
        <div className="level-breakdown">{SCHOOL_LEVELS.map((level) => { const total = teachers.filter((teacher) => teacher.level === level).length; const count = todayAttendance.filter((row) => row.level === level).length; return <div className="level-row" key={level}><span className={`level-chip level-${level.toLowerCase()}`}>{level}</span><span>{teachers.filter((teacher) => teacher.level === level)[0]?.school || 'Belum ada sekolah'}</span><strong>{count}<small> / {total}</small></strong></div>; })}</div>
        <button className="button button-soft button-full" onClick={() => goTo('attendance')}>Lihat data absensi <Icon name="arrow" size={16}/></button>
      </section>
      <section className="panel recent-panel reveal-card">
        <div className="panel-heading"><div><span className="eyebrow">TERBARU</span><h2>Aktivitas absensi</h2><p>Catatan kehadiran terbaru</p></div><button className="text-button" onClick={() => goTo('attendance')}>Lihat semua <Icon name="arrow" size={15}/></button></div>
        <AttendanceTable rows={recent} teachersById={byId} compact />
      </section>
      <section className="panel pending-panel reveal-card">
        <div className="panel-heading"><div><span className="eyebrow">PERLU DITINJAU</span><h2>Pengajuan izin</h2><p>{pendingLeaves ? `${pendingLeaves} pengajuan menunggu persetujuan` : 'Tidak ada pengajuan tertunda'}</p></div><button className="round-action" aria-label="Lihat pengajuan izin" onClick={() => goTo('leave')}><Icon name="arrow" size={17}/></button></div>
        {leaves.filter((item) => item.status === 'Menunggu').slice(0, 3).length ? <div className="pending-list">{leaves.filter((item) => item.status === 'Menunggu').slice(0, 3).map((leave) => <div className="pending-item" key={leave.id}><div className="person-avatar">{leave.teacherName.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><div className="pending-person"><strong>{leave.teacherName}</strong><span>{leave.kind} · {leave.days} hari</span></div><span className="status-pill status-pending">Menunggu</span></div>)}</div> : <div className="empty-compact"><span><Icon name="check" size={18}/></span><p>Semua pengajuan sudah ditinjau.</p></div>}
        <button className="button button-soft button-full" onClick={() => goTo('leave')}>Kelola pengajuan <Icon name="arrow" size={16}/></button>
      </section>
    </div> : <TeacherHomeCards myAttendance={myAttendance} myPending={myPending} leaves={leaves.filter((item) => item.teacherId === currentTeacher?.id)} goTo={goTo} />}
    <div className="quick-note page-enter"><span className="quick-note-icon"><Icon name="shield" size={17}/></span><div><strong>Data absensi tersimpan di perangkat ini</strong><p>Mode demo menyimpan data lokal di browser. Untuk dipakai bersama seluruh sekolah, sambungkan aplikasi ke Google Sheets atau backend.</p></div><button className="text-button" onClick={() => notify('Pada mode produksi, data perlu disimpan di backend bersama.')}>Pelajari <Icon name="arrow" size={14}/></button></div>
  </>;
}

function TeacherHomeCards({ myAttendance, myPending, leaves, goTo }) {
  return <div className="teacher-home-grid page-enter">
    <section className="panel teacher-action-panel"><span className="eyebrow">ABSENSI HARI INI</span><h2>{myAttendance ? 'Kehadiranmu sudah tercatat.' : 'Yuk, catat kehadiranmu.'}</h2><p>{myAttendance ? `Kamu hadir pukul ${myAttendance.time}. Terima kasih sudah datang tepat waktu.` : 'Pindai QR dinamis yang ditampilkan sekolah untuk melakukan absensi.'}</p><button className="button button-primary" onClick={() => goTo('attendance')}><Icon name={myAttendance ? 'check' : 'camera'} size={17}/>{myAttendance ? 'Lihat riwayat' : 'Buka absensi'}<Icon name="arrow" size={15}/></button><div className="action-decoration"><Icon name="check" size={60}/></div></section>
    <section className="panel teacher-leave-panel"><div className="panel-heading"><div><span className="eyebrow">IZIN SAYA</span><h2>Pengajuan izin</h2><p>{myPending ? `${myPending} pengajuan sedang ditinjau` : 'Pantau pengajuan izinmu'}</p></div><span className="leave-count">{leaves.length}</span></div><div className="teacher-leave-actions"><button className="button button-primary button-full" onClick={() => goTo('leave')}><Icon name="plus" size={16}/> Buat pengajuan izin</button><button className="text-button" onClick={() => goTo('leave')}>Lihat riwayat <Icon name="arrow" size={14}/></button></div></section>
  </div>;
}

export function AttendancePage({ role, currentTeacher, attendance, teachers, month, setMonth, selectedLevel, setSelectedLevel, registerAttendance, startScanner }) {
  const teachersById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
  const logged = role === 'teacher' && attendance.some((item) => item.teacherId === currentTeacher?.id && item.date === todayISO());
  return <>
    <PageHeader eyebrow="KEHADIRAN" title="Data absensi" description="Pantau kehadiran guru dengan catatan yang rapi dan mudah ditinjau." action={role === 'teacher' ? <button className="button button-primary" disabled={logged} onClick={startScanner}><Icon name="camera" size={17}/>{logged ? 'Sudah absen hari ini' : 'Pindai QR hadir'}</button> : <button className="button button-primary" onClick={startScanner}><Icon name="camera" size={17}/>Pindai QR</button>} />
    <div className="stats-grid compact-stats page-enter"><StatCard icon="check" label="Total hadir" value={attendance.length} hint={`Periode ${monthName(month)}`} tone="purple"/><StatCard icon="clock" label="Tepat waktu" value={attendance.filter((row) => row.time <= '07:30').length} hint="Tercatat sebelum 07.30" tone="pink"/><StatCard icon="people" label="Tingkat sekolah" value={selectedLevel === 'Semua' ? '4' : '1'} suffix={selectedLevel === 'Semua' ? ' tingkat' : ` · ${selectedLevel}`} hint="TK, SD, SMP, dan SMK" tone="lavender"/></div>
    <section className="panel table-panel reveal-card"><div className="table-toolbar"><div><h2>Riwayat kehadiran</h2><p>Data absensi berdasarkan periode yang dipilih.</p></div><div className="toolbar-controls"><label className="control-with-icon"><Icon name="calendar" size={16}/><input type="month" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Pilih bulan"/></label><label className="select-control"><Icon name="filter" size={16}/><select value={selectedLevel} onChange={(event) => setSelectedLevel(event.target.value)}><option>Semua</option>{SCHOOL_LEVELS.map((level) => <option key={level}>{level}</option>)}</select><Icon name="down" size={14}/></label></div></div><AttendanceTable rows={attendance} teachersById={teachersById}/></section>
  </>;
}

function AttendanceTable({ rows, teachersById, compact = false }) {
  if (!rows.length) return <div className="empty-state"><span className="empty-icon"><Icon name="calendar" size={22}/></span><h3>Belum ada catatan absensi</h3><p>Catatan kehadiran akan tampil di sini setelah guru melakukan absensi.</p></div>;
  return <div className={`table-scroll ${compact ? 'compact-table' : ''}`}><table><thead><tr><th>GURU</th><th>TINGKAT / SEKOLAH</th><th>TANGGAL</th><th>WAKTU</th><th>STATUS</th></tr></thead><tbody>{rows.map((row) => { const teacher = teachersById.get(row.teacherId) || { name: 'Guru', level: row.level, school: row.school }; return <tr key={row.id}><td><div className="person-cell"><div className="person-avatar">{teacher.name.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><strong>{teacher.name}</strong></div></td><td><div className="school-cell"><span className={`level-chip level-${row.level.toLowerCase()}`}>{row.level}</span><span>{row.school}</span></div></td><td>{formatDate(row.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td><span className="time-cell"><Icon name="clock" size={14}/>{row.time}</span></td><td><span className="status-pill status-approved">Hadir</span></td></tr>; })}</tbody></table></div>;
}

export function LeavePage({ role, currentTeacher, teachers, leaves, holidays = [], month, approveLeave, onCreateLeave, notify, filterStatus, setFilterStatus, allowAdminCreate = true }) {
  const [formOpen, setFormOpen] = useState(role === 'teacher');
  const [kind, setKind] = useState('Sakit');
  const [reason, setReason] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(todayISO());
  const [teacherValue, setTeacherValue] = useState(currentTeacher?.id || teachers[0]?.id || '');
  const [teacherFilter, setTeacherFilter] = useState('Semua');
  const [error, setError] = useState('');

  useEffect(() => setTeacherValue(currentTeacher?.id || teachers[0]?.id || ''), [currentTeacher?.id, teachers]);
  const selectedTeacher = teachers.find((teacher) => teacher.id === (role === 'teacher' ? currentTeacher?.id : teacherValue)) || teachers[0];
  const teacherHolidays = holidays.filter((holiday) => holiday.school_id === selectedTeacher?.schoolId).map((holiday) => holiday.holiday_date);
  const days = countSchoolDays(startDate, endDate, teacherHolidays);
  const visible = leaves.filter((leave) => {
    if (role === 'teacher' && leave.teacherId !== currentTeacher?.id) return false;
    if (filterStatus !== 'Semua status' && leave.status !== filterStatus) return false;
    if (teacherFilter !== 'Semua' && leave.level !== teacherFilter) return false;
    return leave.status === 'Menunggu' || (leave.startDate.slice(0, 7) <= month && leave.endDate.slice(0, 7) >= month);
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const submit = async (event) => {
    event.preventDefault();
    if (!selectedTeacher) return setError('Pilih data guru terlebih dahulu.');
    if (!reason.trim()) return setError('Tuliskan alasan singkat pengajuan izin.');
    if (endDate < startDate) return setError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
    if (!days) return setError('Rentang tanggal tidak memuat hari sekolah.');
    const overlaps = leaves.some((leave) => leave.teacherId === selectedTeacher.id && leave.status !== 'Ditolak' && startDate <= leave.endDate && endDate >= leave.startDate);
    if (overlaps) return setError('Tanggal bertabrakan dengan pengajuan izin lain yang belum ditolak.');
    const entry = {
      id: id(), teacherId: selectedTeacher.id, teacherName: selectedTeacher.name,
      level: selectedTeacher.level, school: selectedTeacher.school, kind,
      reason: reason.trim(), startDate, endDate, days, status: 'Menunggu', createdAt: new Date().toISOString(), note: '',
    };
    try {
      await onCreateLeave(entry);
      setReason(''); setStartDate(todayISO()); setEndDate(todayISO()); setError('');
      if (role === 'admin') setFormOpen(false);
      notify('Pengajuan izin berhasil dikirim dan menunggu persetujuan.');
    } catch (submitError) {
      setError(submitError.message || 'Pengajuan izin gagal dikirim.');
    }
  };

  return <>
    <PageHeader eyebrow="PENGAJUAN IZIN" title={role === 'teacher' ? 'Izin dan ketidakhadiran' : 'Kelola pengajuan izin'} description={role === 'teacher' ? 'Ajukan izin dan pantau perkembangannya dari satu tempat.' : 'Tinjau pengajuan izin guru dan perbarui status persetujuan.'} action={role === 'admin' && allowAdminCreate && <button className="button button-primary" onClick={() => setFormOpen((open) => !open)}><Icon name={formOpen ? 'close' : 'plus'} size={17}/>{formOpen ? 'Tutup formulir' : 'Buat pengajuan'}</button>} />
    {role === 'teacher' && <div className="leave-tip page-enter"><span className="leave-tip-icon"><Icon name="sparkle" size={18}/></span><div><strong>Pengajuan izin bisa dilakukan dari mana saja</strong><p>Tidak perlu menunggu memindai QR sekolah. Isi tanggal dan alasan, lalu pengajuanmu akan masuk ke admin.</p></div></div>}
    {formOpen && (role === 'teacher' || allowAdminCreate) && <motion.form className="panel leave-form reveal-card" onSubmit={submit} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
      <div className="form-header"><div><span className="eyebrow">FORMULIR BARU</span><h2>Ajukan izin</h2><p>Data pengajuan akan masuk ke daftar untuk ditinjau admin.</p></div><span className="form-step">01 <i /> 02 <i /> 03</span></div>
      <div className="form-grid">{role === 'admin' && <label className="field"><span>Nama guru <b>*</b></span><select value={teacherValue} onChange={(event) => setTeacherValue(event.target.value)}>{teachers.map((teacher) => <option value={teacher.id} key={teacher.id}>{teacher.name} · {teacher.level}</option>)}</select></label>}
        <label className="field"><span>Jenis izin <b>*</b></span><select value={kind} onChange={(event) => setKind(event.target.value)}><option>Sakit</option><option>Urusan keluarga</option><option>Dinas</option><option>Lainnya</option></select></label>
        <label className="field"><span>Tanggal mulai <b>*</b></span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></label>
        <label className="field"><span>Tanggal selesai <b>*</b></span><input type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} required /></label>
        <div className="days-summary"><span className="days-summary-icon"><Icon name="calendar" size={18}/></span><div><small>JUMLAH HARI SEKOLAH</small><strong>{days} hari</strong></div><span>Dihitung otomatis<br/>Senin–Jumat</span></div>
        <label className="field field-full"><span>Alasan izin <b>*</b></span><textarea rows="3" maxLength="500" placeholder="Tuliskan alasan singkat pengajuan izin..." value={reason} onChange={(event) => setReason(event.target.value)} required /><small className="field-note">Cukup tuliskan informasi yang diperlukan. Maksimal 500 karakter.</small></label>
      </div>
      {error && <div className="form-error">{error}</div>}
      <div className="form-actions"><span><Icon name="shield" size={15}/> Data pengajuan hanya untuk keperluan sekolah.</span><button className="button button-primary" type="submit">Kirim pengajuan <Icon name="arrow" size={16}/></button></div>
    </motion.form>}
    <div className="leave-summary-grid page-enter"><div className="leave-summary-card"><span className="leave-summary-icon summary-pending"><Icon name="clock" size={18}/></span><div><small>MENUNGGU</small><strong>{visible.filter((leave) => leave.status === 'Menunggu').length}</strong></div></div><div className="leave-summary-card"><span className="leave-summary-icon summary-approved"><Icon name="check" size={18}/></span><div><small>DISETUJUI</small><strong>{visible.filter((leave) => leave.status === 'Disetujui').length}</strong></div></div><div className="leave-summary-card"><span className="leave-summary-icon summary-rejected"><Icon name="close" size={18}/></span><div><small>DITOLAK</small><strong>{visible.filter((leave) => leave.status === 'Ditolak').length}</strong></div></div><div className="leave-summary-card"><span className="leave-summary-icon summary-days"><Icon name="calendar" size={18}/></span><div><small>HARI IZIN DISETUJUI</small><strong>{visible.filter((leave) => leave.status === 'Disetujui').reduce((sum, item) => sum + countSchoolDaysInMonth(item.startDate, item.endDate, month, holidays.filter((holiday) => holiday.school_id === item.schoolId).map((holiday) => holiday.holiday_date)), 0)}</strong></div></div></div>
    <section className="panel table-panel reveal-card"><div className="table-toolbar"><div><h2>{role === 'teacher' ? 'Riwayat pengajuan' : 'Daftar pengajuan'}</h2><p>{role === 'teacher' ? 'Lihat status terbaru dari setiap pengajuan izin.' : 'Pengajuan yang menunggu perlu ditinjau sebelum masuk rekap.'}</p></div><div className="toolbar-controls"><span className="period-label"><Icon name="calendar" size={15}/>{monthName(month)}</span>{role === 'admin' && <label className="select-control"><Icon name="filter" size={16}/><select value={teacherFilter} onChange={(event) => setTeacherFilter(event.target.value)}><option>Semua</option>{SCHOOL_LEVELS.map((level) => <option key={level}>{level}</option>)}</select><Icon name="down" size={14}/></label>}<label className="select-control"><select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}><option>Semua status</option><option>Menunggu</option><option>Disetujui</option><option>Ditolak</option></select><Icon name="down" size={14}/></label></div></div>
      {visible.length ? <div className="leave-cards">{visible.map((leave) => <LeaveRow key={leave.id} leave={leave} role={role} approveLeave={approveLeave} />)}</div> : <div className="empty-state"><span className="empty-icon"><Icon name="calendar" size={22}/></span><h3>Belum ada pengajuan izin</h3><p>Pengajuan izin yang sesuai filter akan tampil di sini.</p></div>}
    </section>
  </>;
}

function LeaveRow({ leave, role, approveLeave }) {
  const [expanded, setExpanded] = useState(false);
  return <div className={`leave-row ${expanded ? 'leave-row-expanded' : ''}`}><button className="leave-row-main" onClick={() => setExpanded((value) => !value)}><div className="person-avatar leave-avatar">{leave.teacherName.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><div className="leave-row-person"><strong>{leave.teacherName}</strong><span>{leave.level} · {leave.school}</span></div><span className={`leave-kind kind-${leave.kind === 'Sakit' ? 'sick' : 'other'}`}>{leave.kind}</span><div className="leave-date"><span>{formatDate(leave.startDate, { day: 'numeric', month: 'short' })}{leave.endDate !== leave.startDate && ` – ${formatDate(leave.endDate, { day: 'numeric', month: 'short' })}`}</span><small>{leave.days} hari sekolah</small></div><StatusPill status={leave.status}/><Icon name="down" size={17}/></button>
    <AnimatePresence>{expanded && <motion.div className="leave-row-detail" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}><div className="leave-reason"><span>ALASAN PENGAJUAN</span><p>{leave.reason}</p>{leave.note && <small>Catatan admin: {leave.note}</small>}</div>{role === 'admin' && leave.status === 'Menunggu' && <div className="leave-approval-actions"><button className="button button-danger-soft" onClick={() => approveLeave(leave.id, 'Ditolak')}><Icon name="close" size={16}/> Tolak</button><button className="button button-primary" onClick={() => approveLeave(leave.id, 'Disetujui')}><Icon name="check" size={16}/> Setujui</button></div>}</motion.div>}</AnimatePresence>
  </div>;
}

function StatusPill({ status }) {
  const className = status === 'Disetujui' ? 'status-approved' : status === 'Ditolak' ? 'status-rejected' : 'status-pending';
  return <span className={`status-pill ${className}`}><i/>{status}</span>;
}

export function RecapPage({ attendance, leaves, holidays = [], teachers, month, setMonth, exportCsv, selectedLevel, setSelectedLevel }) {
  const list = selectedLevel === 'Semua' ? teachers : teachers.filter((teacher) => teacher.level === selectedLevel);
  const stats = list.map((teacher) => {
    const presence = attendance.filter((item) => item.teacherId === teacher.id).length;
    const holidayDates = holidays.filter((holiday) => holiday.school_id === teacher.schoolId).map((holiday) => holiday.holiday_date);
    const leaveDays = leaves.filter((item) => item.teacherId === teacher.id && item.status === 'Disetujui').reduce((sum, item) => sum + countSchoolDaysInMonth(item.startDate, item.endDate, month, holidayDates), 0);
    return { ...teacher, presence, leaveDays, total: presence + leaveDays };
  });
  const totalPresent = stats.reduce((sum, row) => sum + row.presence, 0);
  const totalLeave = stats.reduce((sum, row) => sum + row.leaveDays, 0);
  return <>
    <PageHeader eyebrow="REKAPITULASI" title="Rekap bulanan" description="Lihat rangkuman kehadiran dan izin guru per periode." action={<button className="button button-primary" onClick={exportCsv}><Icon name="download" size={17}/>Unduh CSV</button>} />
    <div className="recap-hero page-enter"><div><span className="eyebrow">PERIODE REKAP</span><h2>{monthName(month)}</h2><p>Ringkasan kehadiran untuk seluruh tingkat sekolah.</p></div><label className="month-select"><Icon name="calendar" size={17}/><input type="month" value={month} onChange={(event) => setMonth(event.target.value)}/><Icon name="down" size={15}/></label><div className="recap-hero-mark"><Icon name="chart" size={62}/></div></div>
    <div className="recap-stat-grid page-enter"><div className="recap-stat"><span className="recap-stat-icon recap-icon-purple"><Icon name="check" size={19}/></span><div><small>TOTAL KEHADIRAN</small><strong>{totalPresent}</strong><span>catatan hadir</span></div></div><div className="recap-stat"><span className="recap-stat-icon recap-icon-pink"><Icon name="calendar" size={19}/></span><div><small>TOTAL IZIN DISETUJUI</small><strong>{totalLeave}</strong><span>hari sekolah</span></div></div><div className="recap-stat"><span className="recap-stat-icon recap-icon-peach"><Icon name="people" size={19}/></span><div><small>GURU TERDAFTAR</small><strong>{list.length}</strong><span>guru aktif</span></div></div></div>
    <section className="panel table-panel reveal-card"><div className="table-toolbar"><div><h2>Rincian per guru</h2><p>Data disusun menurut tingkat dan sekolah.</p></div><div className="toolbar-controls"><label className="select-control"><Icon name="filter" size={16}/><select value={selectedLevel} onChange={(event) => setSelectedLevel(event.target.value)}><option>Semua</option>{SCHOOL_LEVELS.map((level) => <option key={level}>{level}</option>)}</select><Icon name="down" size={14}/></label></div></div>
      {stats.length ? <div className="table-scroll"><table><thead><tr><th>GURU</th><th>TINGKAT / SEKOLAH</th><th>HADIR</th><th>IZIN DISETUJUI</th><th>TOTAL HARI TERCATAT</th></tr></thead><tbody>{stats.map((row) => <tr key={row.id}><td><div className="person-cell"><div className="person-avatar">{row.name.split(' ').slice(-1)[0].slice(0, 2).toUpperCase()}</div><strong>{row.name}</strong></div></td><td><div className="school-cell"><span className={`level-chip level-${row.level.toLowerCase()}`}>{row.level}</span><span>{row.school}</span></div></td><td><span className="number-chip number-present">{row.presence} hari</span></td><td><span className="number-chip number-leave">{row.leaveDays} hari</span></td><td><strong className="total-number">{row.total} hari</strong></td></tr>)}</tbody></table></div> : <div className="empty-state"><h3>Belum ada guru di tingkat ini</h3></div>}
    </section>
    <div className="recap-footnote"><Icon name="shield" size={17}/><span>Rekap izin hanya menghitung pengajuan dengan status <strong>Disetujui</strong>. Pengajuan yang menunggu atau ditolak tetap tersedia di menu izin.</span></div>
  </>;
}

export function QrPage({ schools, qrSchool, setQrSchool, qrPayload, secondsLeft, qrTick, notify }) {
  const progress = Math.max(0, (secondsLeft / 60) * 100);
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(qrPayload); notify('Tautan QR aktif berhasil disalin.'); }
    catch { notify('Clipboard tidak tersedia di browser ini.', 'error'); }
  };
  return <>
    <PageHeader eyebrow="ABSENSI BERBASIS QR" title="QR dinamis sekolah" description="Tampilkan kode sementara agar guru dapat mencatat kehadiran di lokasi sekolah." action={<span className="live-badge"><i/>QR SEDANG AKTIF</span>} />
    <div className="qr-layout page-enter">
      <section className="qr-display-card"><div className="qr-display-top"><span><span className="qr-live-dot"/> KODE ABSENSI AKTIF</span><span className="level-chip level-sd">{qrSchool}</span></div><div className="qr-display-main"><div className="qr-paper">{qrPayload ? <QRCodeSVG value={qrPayload} size={226} level="M" includeMargin={false} fgColor="#2E1A2E" bgColor="#FFFFFF" /> : <div className="qr-waiting"><Icon name="clock" size={28}/><span>Menyiapkan QR…</span></div>}</div><div className="qr-timer"><div className="timer-copy"><span>Kode diperbarui dalam</span><strong>00:{String(secondsLeft).padStart(2, '0')}</strong></div><div className="timer-track"><motion.div key={Math.floor(qrTick / 1000)} className="timer-fill" initial={{ width: `${progress}%` }} animate={{ width: `${progress}%` }} /></div></div></div><div className="qr-display-bottom"><Icon name="shield" size={16}/> Minta guru memindai kode yang tampil di layar sekolah.</div></section>
      <section className="qr-info-panel"><span className="eyebrow">PENGATURAN TAMPILAN</span><h2>Siap untuk absensi?</h2><p>Pilih sekolah yang akan menampilkan QR. Kode berganti otomatis setiap 60 detik.</p><label className="field"><span>Lokasi sekolah</span><select value={qrSchool} onChange={(event) => setQrSchool(event.target.value)}>{schools.map((school) => <option key={school}>{school}</option>)}</select></label><div className="qr-status-row"><span className="status-icon"><Icon name="check" size={17}/></span><div><strong>Sesi QR berjalan</strong><small>Perbarui otomatis setiap menit</small></div><span className="status-pill status-approved">Aktif</span></div><button className="button button-primary button-full" onClick={copyLink}><Icon name="download" size={16}/> Salin tautan QR aktif</button><div className="qr-caution"><Icon name="sparkle" size={16}/><span>Gunakan layar di dalam sekolah. Jangan bagikan tautan QR yang sedang aktif.</span></div></section>
    </div>
    <div className="qr-explainer reveal-card"><div className="qr-explainer-icon"><Icon name="shield" size={19}/></div><div><strong>Bagaimana QR dinamis bekerja?</strong><p>Setiap QR membawa identitas sekolah dan masa berlaku singkat. Guru perlu memindai kode yang sedang aktif, lalu masuk sebagai dirinya sebelum absensi dicatat.</p></div><div className="qr-explainer-note"><span>60 detik</span><small>masa berlaku kode</small></div></div>
  </>;
}

function countSchoolDays(start, end, holidayDates = []) {
  if (!start || !end || end < start) return 0;
  let count = 0;
  const date = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  const holidays = new Set(holidayDates);
  while (date <= last) {
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (date.getDay() !== 0 && date.getDay() !== 6 && !holidays.has(iso)) count += 1;
    date.setDate(date.getDate() + 1);
  }
  return count;
}

function escapeCsvCell(cell) {
  const value = String(cell ?? '');
  const safeValue = /^[\u0000-\u0020]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}

function eachSchoolDayInMonth(start, end, month, callback, holidayDates = []) {
  if (!start || !end || end < start) return;
  const date = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  const holidays = new Set(holidayDates);
  while (date <= last) {
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (date.getDay() !== 0 && date.getDay() !== 6 && !holidays.has(iso) && iso.startsWith(month)) callback(iso);
    date.setDate(date.getDate() + 1);
  }
}

function countSchoolDaysInMonth(start, end, month, holidayDates = []) {
  let count = 0;
  eachSchoolDayInMonth(start, end, month, () => { count += 1; }, holidayDates);
  return count;
}

export default App;
