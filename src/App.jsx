import React, { useState, useEffect } from 'react';
import { initializeApp } from "firebase/app";
import { getFirestore, collection, onSnapshot, doc, setDoc, deleteDoc } from "firebase/firestore";
import { 
  Calendar, CheckCircle, XCircle, User, LogOut, 
  MapPin, Clock, ShieldAlert, Activity, BookOpen,
  Edit3, Plus, X, Trash2, Check
} from 'lucide-react';

// --- CONFIGURATION FIREBASE ---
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

// --- DATES DES VACANCES SCOLAIRES (ZONE A) ---
const HOLIDAYS_ZONE_A = [
  { start: '2026-10-17', end: '2026-11-02' }, // Toussaint 2026
  { start: '2026-12-19', end: '2027-01-04' }, // Noël 2026
  { start: '2027-02-06', end: '2027-02-22' }, // Hiver 2027
  { start: '2027-04-03', end: '2027-04-19' }, // Printemps 2027
  { start: '2027-07-03', end: '2027-09-01' }, // Été 2027
  { start: '2027-10-23', end: '2027-11-08' }  // Toussaint 2027
];

// --- THÈMES RAPIDES POUR LE CAHIER DE SÉANCE ---
const JUDO_THEMES = [
  'Tachi-waza (Debout)',
  'Ne-waza (Sol)',
  'Uchi-komi',
  'Randori',
  'Chutes (Ukemi)',
  'Kata',
  'Jeux / Motricité',
  'Passage de grade'
];

// Formate une date YYYY-MM-DD en français lisible (ex: Mercredi 16 décembre)
const formatDateFr = (dateString) => {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-').map(Number);
  const dateObj = new Date(year, month - 1, day);
  const raw = dateObj.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

// Vérifie si une date précise tombe pendant les vacances
const isHoliday = (dateObj) => {
  const localDate = new Date(dateObj.getTime() - (dateObj.getTimezoneOffset() * 60000));
  const dateString = localDate.toISOString().split('T')[0];
  return HOLIDAYS_ZONE_A.some(h => dateString >= h.start && dateString <= h.end);
};

// --- MOTEUR DE CALENDRIER INTELLIGENT ---
const getUpcomingSchedule = () => {
  const now = new Date();
  let schedule = [];
  let addedDays = 0;
  let daysChecked = 0;

  // On cherche les 2 prochains jours de cours (Mercredi et Vendredi)
  while (addedDays < 2 && daysChecked < 14) { 
    const checkDate = new Date(now);
    checkDate.setDate(now.getDate() + daysChecked);
    const dayOfWeek = checkDate.getDay();

    if (dayOfWeek === 3 || dayOfWeek === 5) { // 3 = Mercredi, 5 = Vendredi
      const isHol = isHoliday(checkDate);
      const dayName = dayOfWeek === 3 ? 'Mercredi' : 'Vendredi';
      let dailyClasses = [];

      if (isHol) {
        // HORAIRES VACANCES : Uniquement Ado-Adultes de 18h à 19h30
        dailyClasses.push({ 
          id: `${dayName.substring(0,3).toLowerCase()}-ado-vac`, 
          day: dayName, 
          time: '18:00 - 19:30', 
          level: 'Cours Ado-Adultes', 
          location: 'Dojo Principal', 
          isHoliday: true 
        });
      } else {
        // HORAIRES NORMAUX
        dailyClasses.push({ 
          id: `${dayName.substring(0,3).toLowerCase()}-enf`, 
          day: dayName, 
          time: dayName === 'Mercredi' ? '16:45 - 18:00' : '17:45 - 19:00', 
          level: 'Cours Enfants', 
          location: 'Dojo Principal', 
          isHoliday: false 
        });
        dailyClasses.push({ 
          id: `${dayName.substring(0,3).toLowerCase()}-ado`, 
          day: dayName, 
          time: dayName === 'Mercredi' ? '18:00 - 19:30' : '19:00 - 20:30', 
          level: 'Cours Ado-Adultes', 
          location: 'Dojo Principal', 
          isHoliday: false 
        });
      }

      let hasValidClassThisDay = false;

      // On vérifie que le cours n'est pas déjà terminé aujourd'hui
      dailyClasses.forEach(cls => {
        const [startStr, endStr] = cls.time.split(' - ');
        const [startH, startM] = startStr.split(':').map(Number);
        const [endH, endM] = endStr.split(':').map(Number);

        const classStart = new Date(checkDate);
        classStart.setHours(startH, startM, 0, 0);

        const classEnd = new Date(checkDate);
        classEnd.setHours(endH, endM, 0, 0);

        if (now < classEnd) {
          const localDate = new Date(classStart.getTime() - (classStart.getTimezoneOffset() * 60000));
          const dateString = localDate.toISOString().split('T')[0];
          const sessionId = `${cls.id}_${dateString}`;

          schedule.push({
             ...cls,
             classDate: classStart,
             dateString,
             sessionId
          });
          hasValidClassThisDay = true;
        }
      });

      if (hasValidClassThisDay) addedDays++;
    }
    daysChecked++;
  }

  // Tri chronologique
  schedule.sort((a, b) => a.classDate - b.classDate);
  return schedule;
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
  
  // États pour le cahier de séance (filtre, édition, suppression)
  const [logFilter, setLogFilter] = useState('all');
  const [editingNote, setEditingNote] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Chargement du profil
  useEffect(() => {
    try {
      const storedProfile = localStorage.getItem('uspv_profile');
      if (storedProfile) {
        const parsedProfile = JSON.parse(storedProfile);
        setProfile(parsedProfile);
        setUser({ uid: parsedProfile.uid });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Synchronisation Firebase en temps réel
  useEffect(() => {
    const unsubscribeAttendances = onSnapshot(collection(db, "attendances"), (snapshot) => {
      const attendancesData = [];
      snapshot.forEach((doc) => {
        attendancesData.push(doc.data());
      });
      setAttendances(attendancesData);
    });

    const unsubscribeNotes = onSnapshot(collection(db, "session_notes"), (snapshot) => {
      const notesData = [];
      snapshot.forEach((doc) => {
        notesData.push(doc.data());
      });
      // Tri du plus récent au plus ancien
      notesData.sort((a, b) => {
        if (b.dateString !== a.dateString) {
          return b.dateString.localeCompare(a.dateString);
        }
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      setSessionNotes(notesData);
    });

    return () => {
      unsubscribeAttendances();
      unsubscribeNotes();
    };
  }, []);

  // Mise à jour du calendrier
  useEffect(() => {
    const updateSchedule = () => {
      setDynamicSchedule(getUpcomingSchedule());
    };
    updateSchedule();
    const intervalId = setInterval(updateSchedule, 60000); // Actualisation toutes les minutes
    return () => clearInterval(intervalId);
  }, []);

  const handleLogin = (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const name = formData.get('name');
    if (name) {
      const newUid = 'usr_' + name.toLowerCase().replace(/\s/g, '');
      const newProfile = { name, uid: newUid };
      setUser({ uid: newUid });
      setProfile(newProfile);
      localStorage.setItem('uspv_profile', JSON.stringify(newProfile));
    }
  };

  const toggleAttendance = async (sessionId, status) => {
    if (!user || !profile || !profile.name) return;
    
    const docId = `${sessionId}_${user.uid}`;
    const docRef = doc(db, "attendances", docId);

    try {
      if (status === 'none') {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, {
          id: docId,
          sessionId,
          teacherId: user.uid,
          teacherName: profile.name,
          status,
          updatedAt: Date.now()
        });
      }
    } catch (error) {
      console.error("Erreur d'enregistrement :", error);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setProfile(null);
    setActiveTab('planning');
    localStorage.removeItem('uspv_profile');
  };

  // --- GESTION DU CAHIER DE SÉANCE ---
  const openNoteEditorForClass = (judoClass) => {
    const existing = sessionNotes.find(n => n.id === judoClass.sessionId);
    setEditingNote({
      id: judoClass.sessionId,
      dateString: judoClass.dateString,
      level: judoClass.level,
      tags: existing?.tags || [],
      content: existing?.content || '',
      isNewManual: false
    });
  };

  const openManualNoteEditor = () => {
    const now = new Date();
    const localDate = new Date(now.getTime() - (now.getTimezoneOffset() * 60000));
    const todayString = localDate.toISOString().split('T')[0];
    setEditingNote({
      id: `manual_${Date.now()}`,
      dateString: todayString,
      level: 'Cours Enfants',
      tags: [],
      content: '',
      isNewManual: true
    });
  };

  const toggleNoteTag = (tag) => {
    if (!editingNote) return;
    const hasTag = editingNote.tags.includes(tag);
    const nextTags = hasTag
      ? editingNote.tags.filter(t => t !== tag)
      : [...editingNote.tags, tag];
    setEditingNote({ ...editingNote, tags: nextTags });
  };

  const saveSessionNote = async (e) => {
    e.preventDefault();
    if (!editingNote || !profile?.name) return;

    const trimmedContent = editingNote.content.trim();
    if (editingNote.tags.length === 0 && !trimmedContent) {
      setEditingNote(null);
      return;
    }

    try {
      await setDoc(doc(db, "session_notes", editingNote.id), {
        id: editingNote.id,
        dateString: editingNote.dateString,
        level: editingNote.level,
        tags: editingNote.tags,
        content: trimmedContent,
        authorName: profile.name,
        updatedAt: Date.now()
      });
      setEditingNote(null);
    } catch (error) {
      console.error("Erreur lors de l'enregistrement de la note :", error);
    }
  };

  const deleteSessionNote = async (noteId) => {
    try {
      await deleteDoc(doc(db, "session_notes", noteId));
      setConfirmDeleteId(null);
    } catch (error) {
      console.error("Erreur lors de la suppression :", error);
    }
  };

  const groupedSchedule = dynamicSchedule.reduce((acc, curr) => {
    const dateOptions = { weekday: 'long', day: 'numeric', month: 'long' };
    const rawDateLabel = curr.classDate.toLocaleDateString('fr-FR', dateOptions);
    const dateLabel = rawDateLabel.charAt(0).toUpperCase() + rawDateLabel.slice(1);
    if (!acc[dateLabel]) acc[dateLabel] = [];
    acc[dateLabel].push(curr);
    return acc;
  }, {});

  const getSessionAttendances = (sessionId) => attendances.filter(a => a.sessionId === sessionId);
  const getMyAttendanceStatus = (sessionId) => {
    if (!user) return 'none';
    const myAtt = attendances.find(a => a.sessionId === sessionId && a.teacherId === user.uid);
    return myAtt ? myAtt.status : 'none';
  };

  const getSessionNote = (sessionId) => sessionNotes.find(n => n.id === sessionId);

  const filteredNotes = sessionNotes.filter(note => {
    if (logFilter === 'all') return true;
    return note.level === logFilter;
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center">
        <Activity className="w-8 h-8 text-blue-600 animate-spin mb-4" />
        <p className="text-gray-500 font-medium">Chargement du planning...</p>
      </div>
    );
  }

  if (!user || !profile?.name) {
    return (
      <div className="min-h-screen bg-blue-50 flex flex-col items-center justify-center p-6">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-sm">
          <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-md">
            <span className="text-white font-black text-xl">USPV</span>
          </div>
          <h1 className="text-2xl font-bold text-center text-gray-900 mb-2">Bienvenue !</h1>
          <p className="text-center text-gray-500 mb-6 text-sm">Entrez votre prénom pour accéder au planning.</p>
          
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">Votre Prénom</label>
              <input 
                type="text" 
                id="name" 
                name="name" 
                required
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                placeholder="Ex: Mehdi, Fabien..."
              />
            </div>
            <button 
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl transition-colors shadow-md flex justify-center items-center gap-2"
            >
              <User className="w-5 h-5" />
              Se connecter
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <header className="bg-white px-4 py-3 shadow-sm flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center shadow-inner">
            <span className="text-white font-bold text-sm tracking-wider">USPV</span>
          </div>
          <div>
            <h1 className="font-extrabold text-gray-900 leading-tight">Judo</h1>
            <p className="text-xs text-blue-600 font-semibold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
              En direct
            </p>
          </div>
        </div>
        <div className="w-8 h-8 bg-blue-50 text-blue-700 rounded-full flex items-center justify-center font-bold text-sm">
          {profile.name.charAt(0).toUpperCase()}
        </div>
      </header>

      <main className="max-w-md mx-auto">
        {activeTab === 'planning' && (
          <div className="p-4 flex flex-col gap-6">
            <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 text-sm text-blue-800 flex gap-3 shadow-sm">
              <ShieldAlert className="w-5 h-5 flex-shrink-0 text-blue-600" />
              <p>Indiquez votre présence sur les créneaux pour informer l'équipe.</p>
            </div>

            {Object.keys(groupedSchedule).map(dateLabel => {
              const dayClasses = groupedSchedule[dateLabel];
              const dayAttendances = attendances.filter(a => dayClasses.some(c => c.sessionId === a.sessionId));
              const presentToday = [...new Set(dayAttendances.filter(a => a.status === 'present').map(a => a.teacherName))];
              const absentToday = [...new Set(dayAttendances.filter(a => a.status === 'absent').map(a => a.teacherName))];

              return (
                <div key={dateLabel} className="flex flex-col gap-3 mb-2">
                  <div className="border-b border-gray-200 pb-3">
                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2 capitalize mb-2">
                      <Calendar className="w-5 h-5 text-blue-600" />
                      {dateLabel}
                    </h2>
                    
                    <div className="flex flex-wrap gap-2 text-xs">
                      {presentToday.length > 0 && (
                        <div className="bg-green-50 text-green-700 px-2.5 py-1 rounded-md border border-green-200 flex items-center gap-1.5 shadow-sm">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span className="font-medium">Présents :</span> {presentToday.join(', ')}
                        </div>
                      )}
                      {absentToday.length > 0 && (
                        <div className="bg-red-50 text-red-700 px-2.5 py-1 rounded-md border border-red-200 flex items-center gap-1.5 shadow-sm">
                          <XCircle className="w-3.5 h-3.5" />
                          <span className="font-medium">Absents :</span> {absentToday.join(', ')}
                        </div>
                      )}
                      {presentToday.length === 0 && absentToday.length === 0 && (
                        <span className="text-gray-400 italic text-xs">En attente de pointage...</span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex flex-col gap-4">
                    {dayClasses.map(judoClass => {
                      const classAtts = getSessionAttendances(judoClass.sessionId);
                      const presentTeachers = classAtts.filter(a => a.status === 'present');
                      const absentTeachers = classAtts.filter(a => a.status === 'absent');
                      const myStatus = getMyAttendanceStatus(judoClass.sessionId);

                      return (
                        <div key={judoClass.sessionId} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                          <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${judoClass.isHoliday ? 'bg-orange-400' : 'bg-blue-500'}`}></div>
                          
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h3 className="font-bold text-gray-900 text-lg leading-tight flex items-center gap-2">
                                {judoClass.level}
                                {judoClass.isHoliday && (
                                  <span className="bg-orange-100 text-orange-700 text-[10px] uppercase font-black px-2 py-0.5 rounded-full border border-orange-200">
                                    🌴 Vacances
                                  </span>
                                )}
                              </h3>
                              <p className="text-gray-500 text-sm flex items-center gap-1 mt-1">
                                <Clock className="w-3.5 h-3.5" />
                                <span className={judoClass.isHoliday ? 'font-bold text-orange-600' : ''}>
                                  {judoClass.time}
                                </span>
                              </p>
                            </div>
                            <span className="bg-blue-50 text-blue-700 text-xs font-bold px-2.5 py-1 rounded-md border border-blue-100 flex items-center gap-1 mt-1">
                              <MapPin className="w-3 h-3" />
                              Dojo
                            </span>
                          </div>

                          {classAtts.length > 0 && (
                            <div className="my-3 bg-gray-50 rounded-lg p-3 border border-gray-100">
                              <div className="flex flex-col gap-1.5">
                                {presentTeachers.length > 0 && (
                                  <div className="flex items-start gap-2 text-sm">
                                    <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                                    <span className="text-gray-700">
                                      <span className="font-medium">Présents :</span> {presentTeachers.map(a => a.teacherName).join(', ')}
                                    </span>
                                  </div>
                                )}
                                {absentTeachers.length > 0 && (
                                  <div className="flex items-start gap-2 text-sm">
                                    <XCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                                    <span className="text-gray-500">
                                      <span className="font-medium">Absents :</span> {absentTeachers.map(a => a.teacherName).join(', ')}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          <div className="flex gap-2 mt-2 pt-3 border-t border-gray-50">
                            <button
                              onClick={() => toggleAttendance(judoClass.sessionId, myStatus === 'present' ? 'none' : 'present')}
                              className={`flex-1 flex justify-center items-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
                                myStatus === 'present' 
                                  ? 'bg-green-100 text-green-800 border-2 border-green-500 shadow-sm' 
                                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-2 border-transparent'
                              }`}
                            >
                              <CheckCircle className={`w-4 h-4 ${myStatus === 'present' ? 'text-green-600' : ''}`} />
                              Présent
                            </button>
                            
                            <button
                              onClick={() => toggleAttendance(judoClass.sessionId, myStatus === 'absent' ? 'none' : 'absent')}
                              className={`flex-1 flex justify-center items-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
                                myStatus === 'absent' 
                                  ? 'bg-red-100 text-red-800 border-2 border-red-500 shadow-sm' 
                                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border-2 border-transparent'
                              }`}
                            >
                              <XCircle className={`w-4 h-4 ${myStatus === 'absent' ? 'text-red-600' : ''}`} />
                              Absent
                            </button>
                          </div>

                          {/* --- APERÇU / BOUTON CONTENU DU COURS --- */}
                          {(() => {
                            const note = getSessionNote(judoClass.sessionId);
                            return (
                              <div className="mt-3 pt-3 border-t border-gray-100">
                                {note ? (
                                  <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-3">
                                    <div className="flex items-center justify-between mb-1.5">
                                      <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                                        <BookOpen className="w-3.5 h-3.5" />
                                        Contenu de la séance
                                      </span>
                                      <button
                                        onClick={() => openNoteEditorForClass(judoClass)}
                                        className="text-xs font-semibold text-amber-700 hover:text-amber-900 flex items-center gap-1"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        Modifier
                                      </button>
                                    </div>
                                    {note.tags && note.tags.length > 0 && (
                                      <div className="flex flex-wrap gap-1 mb-1.5">
                                        {note.tags.map(tag => (
                                          <span key={tag} className="bg-white text-amber-800 text-[11px] font-semibold px-2 py-0.5 rounded-full border border-amber-200">
                                            {tag}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {note.content && (
                                      <p className="text-sm text-gray-800 whitespace-pre-line">{note.content}</p>
                                    )}
                                    <p className="text-[11px] text-amber-700/80 mt-1.5 text-right">
                                      Noté par {note.authorName}
                                    </p>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => openNoteEditorForClass(judoClass)}
                                    className="w-full py-2 px-3 rounded-lg border border-dashed border-gray-300 text-gray-500 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50/50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    Noter le contenu / thème du cours
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* --- ONGLET CAHIER DE SÉANCE (HISTORIQUE PÉDAGOGIQUE) --- */}
        {activeTab === 'cahier' && (
          <div className="p-4 flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Cahier de séances</h2>
                <p className="text-xs text-gray-500">Suivi de ce qui a été travaillé au dojo</p>
              </div>
              <button
                onClick={openManualNoteEditor}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2 px-3 rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>

            {/* Filtres par groupe */}
            <div className="flex gap-2 bg-gray-100 p-1 rounded-xl">
              {[
                { key: 'all', label: 'Tous' },
                { key: 'Cours Enfants', label: 'Enfants' },
                { key: 'Cours Ado-Adultes', label: 'Ado-Adultes' }
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setLogFilter(tab.key)}
                  className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                    logFilter === tab.key
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Liste des séances notées */}
            {filteredNotes.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center flex flex-col items-center gap-2">
                <BookOpen className="w-10 h-10 text-gray-300" />
                <p className="text-gray-600 font-semibold text-sm">Aucune séance notée pour le moment</p>
                <p className="text-gray-400 text-xs">
                  Clique sur « Ajouter » ou note un cours directement depuis le planning.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredNotes.map(note => {
                  const isEnfants = note.level === 'Cours Enfants';
                  return (
                    <div key={note.id} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <span className={`inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-full mb-1 ${
                            isEnfants
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {note.level}
                          </span>
                          <h3 className="text-sm font-bold text-gray-900">
                            {formatDateFr(note.dateString)}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setEditingNote({ ...note, isNewManual: false })}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Modifier"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {confirmDeleteId === note.id ? (
                            <div className="flex items-center gap-1 bg-red-50 px-2 py-1 rounded-lg border border-red-200">
                              <button
                                onClick={() => deleteSessionNote(note.id)}
                                className="text-[11px] font-bold text-red-600 hover:text-red-800"
                              >
                                Confirmer
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-gray-400 hover:text-gray-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(note.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {note.tags && note.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {note.tags.map(tag => (
                            <span key={tag} className="bg-blue-50 text-blue-700 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-blue-100">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {note.content && (
                        <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3 border border-gray-100 whitespace-pre-line">
                          {note.content}
                        </p>
                      )}

                      <p className="text-[11px] text-gray-400 mt-2 text-right">
                        Mis à jour par <span className="font-semibold text-gray-600">{note.authorName}</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="p-4 flex flex-col gap-6">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col items-center text-center">
              <div className="w-20 h-20 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-3xl font-bold mb-4 shadow-inner">
                {profile.name.charAt(0).toUpperCase()}
              </div>
              <h2 className="text-xl font-bold text-gray-900">{profile.name}</h2>
              <p className="text-gray-500 text-sm mb-6">Professeur de Judo</p>
              
              <button 
                onClick={handleLogout}
                className="w-full flex justify-center items-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 font-semibold py-3 px-4 rounded-xl transition-colors border border-red-100"
              >
                <LogOut className="w-5 h-5" />
                Se déconnecter
              </button>
            </div>
          </div>
        )}
      </main>

      {/* --- FENÊTRE D'ÉDITION DU CONTENU DE SÉANCE --- */}
      {editingNote && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                  Contenu du cours
                </h3>
                {!editingNote.isNewManual && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {editingNote.level} • {formatDateFr(editingNote.dateString)}
                  </p>
                )}
              </div>
              <button
                onClick={() => setEditingNote(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 bg-gray-100 rounded-full"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveSessionNote} className="flex flex-col gap-4">
              {editingNote.isNewManual && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={editingNote.dateString}
                      onChange={(e) => setEditingNote({ ...editingNote, dateString: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Groupe</label>
                    <select
                      value={editingNote.level}
                      onChange={(e) => setEditingNote({ ...editingNote, level: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                    >
                      <option value="Cours Enfants">Cours Enfants</option>
                      <option value="Cours Ado-Adultes">Cours Ado-Adultes</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-2">
                  Thèmes travaillés (sélection rapide)
                </label>
                <div className="flex flex-wrap gap-2">
                  {JUDO_THEMES.map(tag => {
                    const selected = editingNote.tags.includes(tag);
                    return (
                      <button
                        type="button"
                        key={tag}
                        onClick={() => toggleNoteTag(tag)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all flex items-center gap-1 ${
                          selected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">
                  Détails / Techniques précises
                </label>
                <textarea
                  rows={3}
                  value={editingNote.content}
                  onChange={(e) => setEditingNote({ ...editingNote, content: e.target.value })}
                  placeholder="Ex: Révision O-soto-gari, retournement sur tortue, 4 randoris de 2 min..."
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-600 font-semibold text-sm hover:bg-gray-200 transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 shadow-md transition-colors"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 pb-safe z-10">
        <div className="max-w-md mx-auto flex justify-around">
          <button 
            onClick={() => setActiveTab('planning')}
            className={`flex-1 py-4 flex flex-col items-center gap-1 transition-colors ${activeTab === 'planning' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <Calendar className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Planning</span>
          </button>
          <button 
            onClick={() => setActiveTab('cahier')}
            className={`flex-1 py-4 flex flex-col items-center gap-1 transition-colors ${activeTab === 'cahier' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <BookOpen className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Cahier</span>
          </button>
          <button 
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-4 flex flex-col items-center gap-1 transition-colors ${activeTab === 'profile' ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <User className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Profil</span>
          </button>
        </div>
      </nav>
    </div>
  );
}