import React, { useState, useEffect } from 'react';
import {
  Calendar,
  CheckCircle,
  XCircle,
  User,
  LogOut,
  MapPin,
  Clock,
  ShieldAlert,
  Activity,
  BookOpen,
  Plus,
  Edit3,
  Trash2,
  X,
  Save,
  Sun
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc
} from 'firebase/firestore';

// --- CONFIGURATION FIREBASE USPV JUDO ---
const firebaseConfig = {
  apiKey: "AIzaSyD8nGONfOywjTAFozOLdiaK48uN0AUygkk",
  authDomain: "uspv-judo.firebaseapp.com",
  projectId: "uspv-judo",
  storageBucket: "uspv-judo.firebasestorage.app",
  messagingSenderId: "153451349087",
  appId: "1:153451349087:web:7a1d1fbd789d9c020907ea",
  measurementId: "G-JPNR2K3C75"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// --- CALENDRIER DES VACANCES SCOLAIRES (ZONE A) ---
// Format YYYY-MM-DD (inclusif)
const ZONE_A_HOLIDAYS = [
  // Année scolaire 2025-2026
  { name: 'Toussaint 2025', start: '2025-10-18', end: '2025-11-02' },
  { name: 'Noël 2025', start: '2025-12-20', end: '2026-01-04' },
  { name: 'Hiver 2026', start: '2026-02-07', end: '2026-02-22' },
  { name: 'Printemps 2026', start: '2026-04-04', end: '2026-04-19' },
  { name: 'Été 2026', start: '2026-07-04', end: '2026-08-31' },
  // Année scolaire 2026-2027
  { name: 'Toussaint 2026', start: '2026-10-17', end: '2026-11-01' },
  { name: 'Noël 2026', start: '2026-12-19', end: '2027-01-03' },
  { name: 'Hiver 2027', start: '2027-02-13', end: '2027-02-28' },
  { name: 'Printemps 2027', start: '2027-04-10', end: '2027-04-25' },
  { name: 'Été 2027', start: '2027-07-03', end: '2027-08-31' }
];

// Pastilles de thèmes rapides pour le cahier de séances
const QUICK_THEMES = [
  'Tachi-waza (Debout)',
  'Ne-waza (Sol)',
  'Ukemi (Chutes)',
  'Randori',
  'Kumi-kata',
  'Uchi-komi',
  'Échauffement ludique',
  'Kata',
  'Arbitrage / Règles'
];

// Formate une date en YYYY-MM-DD en heure locale
const toLocalDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Vérifie si une date (YYYY-MM-DD) tombe pendant les vacances de la Zone A
const isZoneAHoliday = (dateStr) => {
  return ZONE_A_HOLIDAYS.some((h) => dateStr >= h.start && dateStr <= h.end);
};

// Génère les prochains cours (Mercredi et Vendredi) en tenant compte des vacances Zone A
const generateUpcomingSchedule = () => {
  const now = new Date();
  const schedule = [];
  const addedDays = new Set();

  // On parcourt les 14 prochains jours pour trouver les prochains Mercredi et Vendredi
  for (let offset = 0; offset < 14; offset++) {
    const candidate = new Date(now);
    candidate.setHours(0, 0, 0, 0);
    candidate.setDate(now.getDate() + offset);

    const dayOfWeek = candidate.getDay(); // 3 = Mercredi, 5 = Vendredi
    if (dayOfWeek !== 3 && dayOfWeek !== 5) continue;

    // On garde uniquement le prochain Mercredi et le prochain Vendredi
    if (addedDays.has(dayOfWeek)) continue;

    const dateStr = toLocalDateString(candidate);
    const holiday = isZoneAHoliday(dateStr);
    const dayName = dayOfWeek === 3 ? 'Mercredi' : 'Vendredi';

    // Définition des créneaux selon période scolaire ou vacances
    let dayClasses = [];
    if (holiday) {
      // Vacances Zone A : pas de cours enfants, Ado-Adultes à 18:00 - 19:30
      dayClasses = [
        {
          id: dayOfWeek === 3 ? 'mer-ado' : 'ven-ado',
          day: dayName,
          time: '18:00 - 19:30',
          level: 'Cours Ado-Adultes',
          group: 'ado',
          location: 'Dojo Principal',
          isHoliday: true
        }
      ];
    } else if (dayOfWeek === 3) {
      dayClasses = [
        {
          id: 'mer-enf',
          day: 'Mercredi',
          time: '16:45 - 18:00',
          level: 'Cours Enfants',
          group: 'enf',
          location: 'Dojo Principal',
          isHoliday: false
        },
        {
          id: 'mer-ado',
          day: 'Mercredi',
          time: '18:00 - 19:30',
          level: 'Cours Ado-Adultes',
          group: 'ado',
          location: 'Dojo Principal',
          isHoliday: false
        }
      ];
    } else {
      dayClasses = [
        {
          id: 'ven-enf',
          day: 'Vendredi',
          time: '17:45 - 19:00',
          level: 'Cours Enfants',
          group: 'enf',
          location: 'Dojo Principal',
          isHoliday: false
        },
        {
          id: 'ven-ado',
          day: 'Vendredi',
          time: '19:00 - 20:30',
          level: 'Cours Ado-Adultes',
          group: 'ado',
          location: 'Dojo Principal',
          isHoliday: false
        }
      ];
    }

    // Filtrer les cours déjà terminés aujourd'hui
    const activeClasses = dayClasses
      .map((cls) => {
        const [startStr, endStr] = cls.time.split(' - ');
        const [startH, startM] = startStr.split(':').map(Number);
        const [endH, endM] = endStr.split(':').map(Number);

        const classDate = new Date(candidate);
        classDate.setHours(startH, startM, 0, 0);

        const endDate = new Date(candidate);
        endDate.setHours(endH, endM, 0, 0);

        return {
          ...cls,
          classDate,
          endDate,
          dateString: dateStr,
          sessionId: `${cls.id}_${dateStr}`
        };
      })
      .filter((cls) => cls.endDate > now);

    if (activeClasses.length > 0) {
      schedule.push(...activeClasses);
      addedDays.add(dayOfWeek);
    }

    if (addedDays.size === 2) break;
  }

  // Tri chronologique
  schedule.sort((a, b) => a.classDate - b.classDate);
  return schedule;
};

// --- COMPOSANT LOGO DU CLUB (utilise public/icon.png avec secours USPV) ---
const ClubLogo = ({ size = 'md' }) => {
  const [imgError, setImgError] = useState(false);
  const sizeClasses = size === 'lg' ? 'w-24 h-24 text-2xl' : 'w-11 h-11 text-sm';

  if (imgError) {
    return (
      <div
        className={`${sizeClasses} bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl flex items-center justify-center shadow-md ring-2 ring-blue-100 flex-shrink-0`}
      >
        <span className="text-white font-black tracking-wider">USPV</span>
      </div>
    );
  }

  return (
    <div
      className={`${sizeClasses} bg-white rounded-2xl p-1 shadow-md ring-2 ring-blue-100 flex items-center justify-center overflow-hidden flex-shrink-0`}
    >
      <img
        src="/icon.png"
        alt="Logo USPV Judo"
        onError={() => setImgError(true)}
        className="w-full h-full object-contain rounded-xl"
      />
    </div>
  );
};

// --- COMPOSANT PRINCIPAL ---
export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [attendances, setAttendances] = useState([]);
  const [sessionNotes, setSessionNotes] = useState([]);
  const [dynamicSchedule, setDynamicSchedule] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('planning');

  // États pour le Cahier de séances (filtre + fenêtre d'édition)
  const [cahierFilter, setCahierFilter] = useState('all'); // 'all' | 'enf' | 'ado'
  const [noteModal, setNoteModal] = useState(null); // { sessionId, dateString, level, group, themes, comment, isCustom }
  const [isSavingNote, setIsSavingNote] = useState(false);

  // 1. Chargement du profil local
  useEffect(() => {
    try {
      const storedProfile = localStorage.getItem('uspv_profile');
      if (storedProfile) {
        const parsed = JSON.parse(storedProfile);
        setProfile(parsed);
        setUser({ uid: parsed.uid });
      }
    } catch (err) {
      console.error('Erreur chargement profil:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 2. Synchronisation en temps réel des présences (Firestore)
  useEffect(() => {
    const unsubAttendances = onSnapshot(
      collection(db, 'attendances'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setAttendances(list);
      },
      (err) => console.error('Erreur Firestore attendances:', err)
    );

    const unsubNotes = onSnapshot(
      collection(db, 'session_notes'),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        // Tri du plus récent au plus ancien
        list.sort((a, b) => (b.dateString || '').localeCompare(a.dateString || '') || (b.updatedAt || 0) - (a.updatedAt || 0));
        setSessionNotes(list);
      },
      (err) => console.error('Erreur Firestore session_notes:', err)
    );

    return () => {
      unsubAttendances();
      unsubNotes();
    };
  }, []);

  // 3. Mise à jour automatique du planning (toutes les minutes)
  useEffect(() => {
    const refresh = () => setDynamicSchedule(generateUpcomingSchedule());
    refresh();
    const intervalId = setInterval(refresh, 60000);
    return () => clearInterval(intervalId);
  }, []);

  // Connexion simple par prénom
  const handleLogin = (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const rawName = (formData.get('name') || '').toString().trim();
    if (!rawName) return;

    const cleanUid =
      'usr_' +
      rawName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '');

    const newProfile = { name: rawName, uid: cleanUid };
    setUser({ uid: cleanUid });
    setProfile(newProfile);
    localStorage.setItem('uspv_profile', JSON.stringify(newProfile));
  };

  const handleLogout = () => {
    setUser(null);
    setProfile(null);
    setActiveTab('planning');
    localStorage.removeItem('uspv_profile');
  };

  // Enregistrement d'une présence / absence dans Firestore
  const toggleAttendance = async (sessionId, status) => {
    if (!user || !profile?.name) return;
    const docId = `${sessionId}_${user.uid}`;
    const docRef = doc(db, 'attendances', docId);

    try {
      if (status === 'none') {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, {
          sessionId,
          teacherId: user.uid,
          teacherName: profile.name,
          status,
          updatedAt: Date.now()
        });
      }
    } catch (err) {
      console.error('Erreur mise à jour présence:', err);
    }
  };

  // Ouvrir la fenêtre pour noter le contenu d'un cours
  const openNoteModalForClass = (judoClass) => {
    const existing = sessionNotes.find((n) => n.id === judoClass.sessionId);
    setNoteModal({
      sessionId: judoClass.sessionId,
      dateString: judoClass.dateString,
      level: judoClass.level,
      group: judoClass.group,
      themes: existing?.themes || [],
      comment: existing?.comment || '',
      isCustom: false
    });
  };

  // Ouvrir la fenêtre pour ajouter une séance passée / libre depuis l'onglet Cahier
  const openNewCustomNoteModal = () => {
    const todayStr = toLocalDateString(new Date());
    setNoteModal({
      sessionId: `custom_${todayStr}_${Date.now()}`,
      dateString: todayStr,
      level: 'Cours Enfants',
      group: 'enf',
      themes: [],
      comment: '',
      isCustom: true
    });
  };

  const openEditExistingNote = (note) => {
    setNoteModal({
      sessionId: note.id,
      dateString: note.dateString,
      level: note.level,
      group: note.group || (note.level?.includes('Enfants') ? 'enf' : 'ado'),
      themes: note.themes || [],
      comment: note.comment || '',
      isCustom: false
    });
  };

  const toggleThemeInModal = (theme) => {
    if (!noteModal) return;
    const exists = noteModal.themes.includes(theme);
    setNoteModal({
      ...noteModal,
      themes: exists
        ? noteModal.themes.filter((t) => t !== theme)
        : [...noteModal.themes, theme]
    });
  };

  // Sauvegarde d'une note de séance dans Firestore
  const saveSessionNote = async (e) => {
    e.preventDefault();
    if (!noteModal || !profile?.name) return;
    if (noteModal.themes.length === 0 && !noteModal.comment.trim()) return;

    setIsSavingNote(true);
    try {
      const docRef = doc(db, 'session_notes', noteModal.sessionId);
      await setDoc(docRef, {
        dateString: noteModal.dateString,
        level: noteModal.group === 'enf' ? 'Cours Enfants' : 'Cours Ado-Adultes',
        group: noteModal.group,
        themes: noteModal.themes,
        comment: noteModal.comment.trim(),
        authorName: profile.name,
        updatedAt: Date.now()
      });
      setNoteModal(null);
    } catch (err) {
      console.error('Erreur sauvegarde note de cours:', err);
    } finally {
      setIsSavingNote(false);
    }
  };

  // Suppression d'une note de séance
  const deleteSessionNote = async (noteId) => {
    try {
      await deleteDoc(doc(db, 'session_notes', noteId));
    } catch (err) {
      console.error('Erreur suppression note:', err);
    }
  };

  // Helpers d'affichage
  const formatDateLabel = (dateStr) => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const raw = dateObj.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  };

  const groupedSchedule = dynamicSchedule.reduce((acc, curr) => {
    const dateLabel = formatDateLabel(curr.dateString);
    if (!acc[dateLabel]) acc[dateLabel] = [];
    acc[dateLabel].push(curr);
    return acc;
  }, {});

  const getSessionAttendances = (sessionId) =>
    attendances.filter((a) => a.sessionId === sessionId);

  const getMyAttendanceStatus = (sessionId) => {
    if (!user) return 'none';
    const myAtt = attendances.find(
      (a) => a.sessionId === sessionId && a.teacherId === user.uid
    );
    return myAtt ? myAtt.status : 'none';
  };

  const getNoteForSession = (sessionId) =>
    sessionNotes.find((n) => n.id === sessionId);

  const filteredNotes = sessionNotes.filter((n) => {
    if (cahierFilter === 'all') return true;
    const noteGroup = n.group || (n.level?.includes('Enfants') ? 'enf' : 'ado');
    return noteGroup === cahierFilter;
  });

  // --- ÉCRAN DE CHARGEMENT ---
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center">
        <Activity className="w-8 h-8 text-blue-600 animate-spin mb-4" />
        <p className="text-gray-500 font-medium">Chargement du planning...</p>
      </div>
    );
  }

  // --- ÉCRAN DE CONNEXION ---
  if (!user || !profile?.name) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-blue-50 via-white to-indigo-50 flex flex-col items-center justify-center p-6">
        <div className="bg-white p-8 rounded-3xl shadow-xl border border-blue-100/80 w-full max-w-sm">
          <div className="flex justify-center mb-5">
            <ClubLogo size="lg" />
          </div>
          <h1 className="text-2xl font-extrabold text-center text-gray-900 mb-1">USPV Judo</h1>
          <p className="text-center text-blue-600 font-semibold text-xs uppercase tracking-widest mb-4">
            Espace Professeurs
          </p>
          <p className="text-center text-gray-500 mb-6 text-sm">
            Entrez votre prénom pour accéder au planning et au cahier de séances.
          </p>

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-700 mb-1.5">
                Votre Prénom
              </label>
              <input
                type="text"
                id="name"
                name="name"
                required
                className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="Ex: Mehdi, Fabien..."
              />
            </div>
            <button
              type="submit"
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-3.5 px-4 rounded-xl transition-all shadow-md hover:shadow-lg flex justify-center items-center gap-2"
            >
              <User className="w-5 h-5" />
              Se connecter
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- APPLICATION PRINCIPALE ---
  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* EN-TÊTE */}
      <header className="bg-white/90 backdrop-blur-md px-4 py-3 border-b border-gray-200/80 shadow-sm flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <ClubLogo size="md" />
          <div>
            <h1 className="font-extrabold text-gray-900 text-base leading-tight">USPV Judo</h1>
            <p className="text-xs text-blue-600 font-semibold flex items-center gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Espace Profs • En direct
            </p>
          </div>
        </div>
        <button
          onClick={() => setActiveTab('profile')}
          className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-800 pl-2 pr-3 py-1.5 rounded-full border border-blue-100 transition-colors"
        >
          <span className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-xs shadow-sm">
            {profile.name.charAt(0).toUpperCase()}
          </span>
          <span className="text-xs font-bold max-w-[80px] truncate">{profile.name}</span>
        </button>
      </header>

      <main className="max-w-md mx-auto">
        {/* ONGLET 1 : PLANNING */}
        {activeTab === 'planning' && (
          <div className="p-4 flex flex-col gap-6">
            <div className="bg-blue-50/90 border border-blue-100 rounded-2xl p-3.5 text-sm text-blue-900 flex gap-3 shadow-sm">
              <ShieldAlert className="w-5 h-5 flex-shrink-0 text-blue-600 mt-0.5" />
              <p className="leading-snug">
                Indiquez votre présence sur les prochains créneaux. Les horaires s'adaptent automatiquement pendant les vacances de la Zone A.
              </p>
            </div>

            {Object.keys(groupedSchedule).map((dateLabel) => {
              const dayClasses = groupedSchedule[dateLabel];
              const dayAttendances = attendances.filter((a) =>
                dayClasses.some((c) => c.sessionId === a.sessionId)
              );
              const presentToday = [
                ...new Set(
                  dayAttendances
                    .filter((a) => a.status === 'present')
                    .map((a) => a.teacherName)
                )
              ];
              const absentToday = [
                ...new Set(
                  dayAttendances
                    .filter((a) => a.status === 'absent')
                    .map((a) => a.teacherName)
                )
              ];

              return (
                <div key={dateLabel} className="flex flex-col gap-3">
                  <div className="border-b border-gray-200 pb-3">
                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2 capitalize mb-2">
                      <Calendar className="w-5 h-5 text-blue-600" />
                      {dateLabel}
                    </h2>

                    <div className="flex flex-wrap gap-2 text-xs">
                      {presentToday.length > 0 && (
                        <div className="bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-lg border border-emerald-200 flex items-center gap-1.5 shadow-sm">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span className="font-semibold">Présents :</span> {presentToday.join(', ')}
                        </div>
                      )}
                      {absentToday.length > 0 && (
                        <div className="bg-red-50 text-red-700 px-2.5 py-1 rounded-lg border border-red-200 flex items-center gap-1.5 shadow-sm">
                          <XCircle className="w-3.5 h-3.5" />
                          <span className="font-semibold">Absents :</span> {absentToday.join(', ')}
                        </div>
                      )}
                      {presentToday.length === 0 && absentToday.length === 0 && (
                        <span className="text-gray-400 italic text-xs">
                          En attente de pointage...
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-4">
                    {dayClasses.map((judoClass) => {
                      const classAtts = getSessionAttendances(judoClass.sessionId);
                      const presentTeachers = classAtts.filter((a) => a.status === 'present');
                      const absentTeachers = classAtts.filter((a) => a.status === 'absent');
                      const myStatus = getMyAttendanceStatus(judoClass.sessionId);
                      const sessionNote = getNoteForSession(judoClass.sessionId);

                      return (
                        <div
                          key={judoClass.sessionId}
                          className="bg-white border border-gray-200/90 rounded-2xl p-4 shadow-sm relative overflow-hidden"
                        >
                          <div
                            className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                              judoClass.isHoliday ? 'bg-amber-500' : 'bg-blue-600'
                            }`}
                          ></div>

                          <div className="flex justify-between items-start gap-2 mb-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-bold text-gray-900 text-lg leading-tight">
                                  {judoClass.level}
                                </h3>
                                {judoClass.isHoliday && (
                                  <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-amber-200">
                                    <Sun className="w-3 h-3" />
                                    Vacances
                                  </span>
                                )}
                              </div>
                              <p className="text-gray-500 text-sm flex items-center gap-1.5 mt-1 font-medium">
                                <Clock className="w-3.5 h-3.5 text-blue-500" />
                                {judoClass.time}
                              </p>
                            </div>
                            <span className="bg-blue-50 text-blue-700 text-xs font-bold px-2.5 py-1 rounded-lg border border-blue-100 flex items-center gap-1 flex-shrink-0">
                              <MapPin className="w-3 h-3" />
                              Dojo
                            </span>
                          </div>

                          {/* Liste des présences déclarées */}
                          {classAtts.length > 0 && (
                            <div className="my-3 bg-slate-50 rounded-xl p-3 border border-slate-100">
                              <div className="flex flex-col gap-1.5">
                                {presentTeachers.length > 0 && (
                                  <div className="flex items-start gap-2 text-sm">
                                    <CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                                    <span className="text-gray-700">
                                      <span className="font-semibold">Présents :</span>{' '}
                                      {presentTeachers.map((a) => a.teacherName).join(', ')}
                                    </span>
                                  </div>
                                )}
                                {absentTeachers.length > 0 && (
                                  <div className="flex items-start gap-2 text-sm">
                                    <XCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                                    <span className="text-gray-500">
                                      <span className="font-semibold">Absents :</span>{' '}
                                      {absentTeachers.map((a) => a.teacherName).join(', ')}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Aperçu du contenu de cours si déjà noté */}
                          {sessionNote && (
                            <div className="my-3 bg-indigo-50/70 border border-indigo-100 rounded-xl p-3">
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                                  <BookOpen className="w-3.5 h-3.5" />
                                  Contenu noté ({sessionNote.authorName})
                                </span>
                                <button
                                  onClick={() => openNoteModalForClass(judoClass)}
                                  className="text-xs text-indigo-600 font-semibold hover:underline"
                                >
                                  Modifier
                                </button>
                              </div>
                              {sessionNote.themes?.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mb-1.5">
                                  {sessionNote.themes.map((t) => (
                                    <span
                                      key={t}
                                      className="bg-white text-indigo-700 text-[11px] font-semibold px-2 py-0.5 rounded-md border border-indigo-200"
                                    >
                                      {t}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {sessionNote.comment && (
                                <p className="text-xs text-gray-700 leading-relaxed">
                                  {sessionNote.comment}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Boutons de pointage */}
                          <div className="flex gap-2 mt-2 pt-3 border-t border-gray-100">
                            <button
                              onClick={() =>
                                toggleAttendance(
                                  judoClass.sessionId,
                                  myStatus === 'present' ? 'none' : 'present'
                                )
                              }
                              className={`flex-1 flex justify-center items-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                                myStatus === 'present'
                                  ? 'bg-emerald-100 text-emerald-800 border-2 border-emerald-500 shadow-sm'
                                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-2 border-transparent'
                              }`}
                            >
                              <CheckCircle
                                className={`w-4 h-4 ${
                                  myStatus === 'present' ? 'text-emerald-600' : ''
                                }`}
                              />
                              Je serai là
                            </button>

                            <button
                              onClick={() =>
                                toggleAttendance(
                                  judoClass.sessionId,
                                  myStatus === 'absent' ? 'none' : 'absent'
                                )
                              }
                              className={`flex-1 flex justify-center items-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                                myStatus === 'absent'
                                  ? 'bg-red-100 text-red-800 border-2 border-red-500 shadow-sm'
                                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-2 border-transparent'
                              }`}
                            >
                              <XCircle
                                className={`w-4 h-4 ${
                                  myStatus === 'absent' ? 'text-red-600' : ''
                                }`}
                              />
                              Absent
                            </button>
                          </div>

                          {/* Bouton rapide Cahier de séance */}
                          {!sessionNote && (
                            <button
                              onClick={() => openNoteModalForClass(judoClass)}
                              className="w-full mt-2.5 py-2 px-3 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Noter le contenu / thème du cours
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ONGLET 2 : CAHIER DE SÉANCES */}
        {activeTab === 'cahier' && (
          <div className="p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">Cahier de séances</h2>
                <p className="text-xs text-gray-500">
                  Suivi partagé des thèmes travaillés sur le tatami
                </p>
              </div>
              <button
                onClick={openNewCustomNoteModal}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>

            {/* Filtres par groupe */}
            <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-sm">
              {[
                { key: 'all', label: 'Tous' },
                { key: 'enf', label: 'Enfants' },
                { key: 'ado', label: 'Ado-Adultes' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setCahierFilter(tab.key)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                    cahierFilter === tab.key
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Liste des séances notées */}
            {filteredNotes.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-gray-700">
                  Aucune séance enregistrée pour le moment.
                </p>
                <p className="text-xs text-gray-500">
                  Cliquez sur « Ajouter » ou sur un cours du planning pour noter les techniques travaillées.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredNotes.map((note) => {
                  const isEnf = note.group === 'enf' || note.level?.includes('Enfants');
                  return (
                    <div
                      key={note.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <span
                            className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md mb-1 ${
                              isEnf
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            }`}
                          >
                            {note.level}
                          </span>
                          <h3 className="font-bold text-gray-900 text-sm capitalize">
                            {formatDateLabel(note.dateString)}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditExistingNote(note)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Modifier"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteSessionNote(note.id)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {note.themes?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {note.themes.map((theme) => (
                            <span
                              key={theme}
                              className="bg-slate-100 text-slate-700 text-xs font-semibold px-2.5 py-1 rounded-lg"
                            >
                              {theme}
                            </span>
                          ))}
                        </div>
                      )}

                      {note.comment && (
                        <p className="text-sm text-gray-700 bg-slate-50 rounded-xl p-2.5 border border-slate-100 whitespace-pre-line">
                          {note.comment}
                        </p>
                      )}

                      <p className="text-[11px] text-gray-400 mt-2.5 text-right">
                        Noté par <span className="font-semibold text-gray-600">{note.authorName}</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 3 : PROFIL */}
        {activeTab === 'profile' && (
          <div className="p-4 flex flex-col gap-6">
            <div className="bg-white rounded-3xl shadow-sm border border-gray-200/80 p-6 flex flex-col items-center text-center">
              <div className="mb-4">
                <ClubLogo size="lg" />
              </div>
              <h2 className="text-xl font-extrabold text-gray-900">{profile.name}</h2>
              <p className="text-blue-600 font-semibold text-xs uppercase tracking-wider mt-1 mb-6">
                Professeur • USPV Judo
              </p>

              <button
                onClick={handleLogout}
                className="w-full flex justify-center items-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-3 px-4 rounded-xl transition-colors border border-red-100"
              >
                <LogOut className="w-5 h-5" />
                Changer de professeur
              </button>
            </div>
          </div>
        )}
      </main>

      {/* FENÊTRE MODALE : NOTER LE CONTENU D'UN COURS */}
      {noteModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-extrabold text-gray-900 text-lg">Contenu de la séance</h3>
                <p className="text-xs text-gray-500 capitalize">
                  {noteModal.isCustom
                    ? 'Ajouter un cours passé ou libre'
                    : `${noteModal.level} • ${formatDateLabel(noteModal.dateString)}`}
                </p>
              </div>
              <button
                onClick={() => setNoteModal(null)}
                className="p-2 rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveSessionNote} className="flex flex-col gap-4">
              {noteModal.isCustom && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={noteModal.dateString}
                      onChange={(e) =>
                        setNoteModal({ ...noteModal, dateString: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Groupe</label>
                    <select
                      value={noteModal.group}
                      onChange={(e) =>
                        setNoteModal({
                          ...noteModal,
                          group: e.target.value,
                          level:
                            e.target.value === 'enf'
                              ? 'Cours Enfants'
                              : 'Cours Ado-Adultes'
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white"
                    >
                      <option value="enf">Cours Enfants</option>
                      <option value="ado">Cours Ado-Adultes</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  Thèmes abordés (sélection rapide)
                </label>
                <div className="flex flex-wrap gap-2">
                  {QUICK_THEMES.map((theme) => {
                    const selected = noteModal.themes.includes(theme);
                    return (
                      <button
                        type="button"
                        key={theme}
                        onClick={() => toggleThemeInModal(theme)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          selected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        {theme}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Détails / techniques travaillées
                </label>
                <textarea
                  rows={3}
                  value={noteModal.comment}
                  onChange={(e) =>
                    setNoteModal({ ...noteModal, comment: e.target.value })
                  }
                  placeholder="Ex: O-soto-gari en déplacement, retournement sur tortue, 4x2min de randori..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={
                  isSavingNote ||
                  (noteModal.themes.length === 0 && !noteModal.comment.trim())
                }
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-md flex items-center justify-center gap-2 transition-all"
              >
                <Save className="w-4 h-4" />
                {isSavingNote ? 'Enregistrement...' : 'Enregistrer la séance'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* BARRE DE NAVIGATION DU BAS */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-gray-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.04)] pb-safe z-10">
        <div className="max-w-md mx-auto flex justify-around px-2 py-2">
          <button
            onClick={() => setActiveTab('planning')}
            className={`flex-1 py-2 rounded-2xl flex flex-col items-center gap-1 transition-all ${
              activeTab === 'planning'
                ? 'text-blue-600 bg-blue-50/80'
                : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            <Calendar className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Planning</span>
          </button>
          <button
            onClick={() => setActiveTab('cahier')}
            className={`flex-1 py-2 rounded-2xl flex flex-col items-center gap-1 transition-all ${
              activeTab === 'cahier'
                ? 'text-blue-600 bg-blue-50/80'
                : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Cahier</span>
          </button>
          <button
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-2 rounded-2xl flex flex-col items-center gap-1 transition-all ${
              activeTab === 'profile'
                ? 'text-blue-600 bg-blue-50/80'
                : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Profil</span>
          </button>
        </div>
      </nav>
    </div>
  );
}