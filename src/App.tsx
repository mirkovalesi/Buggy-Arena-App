import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, collection, onSnapshot, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { 
  Trophy, Plus, Trash2, Swords, Users, History, 
  BarChart3, Search, Share2, Info, AlertTriangle, 
  X, CheckCircle2, Database, Copy, RefreshCw
} from 'lucide-react';

// --- Configurazione Firebase ---
// Ripristinata la configurazione dinamica per il Canvas
const firebaseConfig = {
  apiKey: "AIzaSyCrhdcnAKxbOTo4eRPc31ZzwXkBmWkfHHA",
  authDomain: "buggy-arena.firebaseapp.com",
  databaseURL: "https://buggy-arena-default-rtdb.firebaseio.com",
  projectId: "buggy-arena",
  storageBucket: "buggy-arena.firebasestorage.app",
  messagingSenderId: "652424767149",
  appId: "1:652424767149:web:e49e10bd0e886ad68b8824",
  measurementId: "G-2W2X7WYKYJ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const PLAYERS = ["Mr2", "Buggy", "Foxy"];
const VALID_POINTS = [0, 1, 2, 3];

export default function App() {
  const [user, setUser] = useState(null);
  const [tournaments, setTournaments] = useState([]);
  
  const [selectedTournamentId, setSelectedTournamentId] = useState("overall");
  const [newTournamentName, setNewTournamentName] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [dashboardSubTab, setDashboardSubTab] = useState("beyblades");
  const [isSyncing, setIsSyncing] = useState(true);
  const [notification, setNotification] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [importCode, setImportCode] = useState("");

  // Stati Match-up
  const [muBey1, setMuBey1] = useState("");
  const [muBey2, setMuBey2] = useState("");

  const [editingBeyblades, setEditingBeyblades] = useState({ "Mr2": "", "Buggy": "", "Foxy": "" });
  const [matchForm, setMatchForm] = useState({ player1: PLAYERS[0], player2: PLAYERS[1], bey1: "", bey2: "", points1: 0, points2: 0 });

  // 1. Autenticazione 
  useEffect(() => {
    const initAuth = async () => {
      try {
         if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth Error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // 2. Sincronizzazione Dati Real-time
  useEffect(() => {
    if (!user) return;
    setIsSyncing(true);
    
    // Riferimento basato esclusivamente sull'ID corrente (appId)
    const tourneysRef = collection(db, 'artifacts', appId, 'public', 'data', 'tournaments');
    
    const unsubscribe = onSnapshot(tourneysRef, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setTournaments(data);
        setIsSyncing(false);
      }, 
      (error) => {
        console.error("Sync Error:", error);
        setIsSyncing(false);
        notify("Errore di sincronizzazione col Cloud", "error");
      }
    );
    return () => unsubscribe();
  }, [user]);

  // Notifiche
  const notify = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3000);
  };

  // Helper Riferimento Documento
  const getDocRef = (id) => doc(db, 'artifacts', appId, 'public', 'data', 'tournaments', id || selectedTournamentId);

  // Logiche e Statistiche
  const currentTourney = useMemo(() => tournaments.find(t => t.id === selectedTournamentId), [tournaments, selectedTournamentId]);

  const allMatches = useMemo(() => {
    if (selectedTournamentId === "overall") return tournaments.flatMap(t => t.matches || []);
    return currentTourney?.matches || [];
  }, [tournaments, selectedTournamentId, currentTourney]);

  const beyStats = useMemo(() => {
    const map = {};
    allMatches.forEach((m) => {
      const sides = [
        { player: m.player1, bey: m.bey1, win: m.winner === "player1", points: m.points1 },
        { player: m.player2, bey: m.bey2, win: m.winner === "player2", points: m.points2 }
      ];
      sides.forEach(s => {
        if (!s.bey) return;
        if (!map[s.bey]) map[s.bey] = { player: s.player, name: s.bey, matches: 0, wins: 0, points: 0 };
        map[s.bey].matches++;
        if (s.win) map[s.bey].wins++;
        map[s.bey].points += s.points;
      });
    });
    return Object.values(map).sort((a, b) => b.points - a.points || b.wins - a.wins);
  }, [allMatches]);

  const playerStats = useMemo(() => {
    const map = {};
    PLAYERS.forEach(p => map[p] = { name: p, matches: 0, wins: 0, points: 0 });
    allMatches.forEach((m) => {
      if (map[m.player1]) {
        map[m.player1].matches++;
        map[m.player1].points += m.points1;
        if (m.winner === "player1") map[m.player1].wins++;
      }
      if (map[m.player2]) {
        map[m.player2].matches++;
        map[m.player2].points += m.points2;
        if (m.winner === "player2") map[m.player2].wins++;
      }
    });
    return Object.values(map).sort((a, b) => b.points - a.points || b.wins - a.wins);
  }, [allMatches]);

  const matchupData = useMemo(() => {
    if (!muBey1 || !muBey2) return null;
    let count = 0, win1 = 0, win2 = 0, points1 = 0, points2 = 0;
    allMatches.forEach(m => {
      if ((m.bey1 === muBey1 && m.bey2 === muBey2) || (m.bey1 === muBey2 && m.bey2 === muBey1)) {
        count++;
        if (m.bey1 === muBey1) {
          points1 += m.points1; points2 += m.points2;
          if (m.winner === "player1") win1++; else if (m.winner === "player2") win2++;
        } else {
          points1 += m.points2; points2 += m.points1;
          if (m.winner === "player2") win1++; else if (m.winner === "player1") win2++;
        }
      }
    });
    return { count, win1, win2, points1, points2 };
  }, [allMatches, muBey1, muBey2]);

  const allAvailableBeys = useMemo(() => {
    const set = new Set();
    tournaments.forEach(t => {
      Object.values(t.playerBeyblades || {}).forEach(list => list.forEach(b => set.add(b)));
    });
    return Array.from(set).sort();
  }, [tournaments]);

  // --- AZIONI DATABASE ---

  const handleExportData = () => {
    try {
      const dataStr = JSON.stringify(tournaments);
      // Codifica in Base64 per facilitare il copia-incolla
      const base64 = btoa(unescape(encodeURIComponent(dataStr)));
      
      const textArea = document.createElement("textarea");
      textArea.value = base64;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      
      notify("Codice di Backup copiato!");
    } catch (err) {
      notify("Errore durante l'esportazione", "error");
    }
  };

  const handleImportData = async () => {
    if (!importCode.trim() || !user) return;
    try {
      const jsonStr = decodeURIComponent(escape(atob(importCode.trim())));
      const data = JSON.parse(jsonStr);
      
      if (Array.isArray(data)) {
        // Salva ogni torneo esportato nel nuovo database cloud corrente
        for (const t of data) {
          await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'tournaments', t.id), t);
        }
        notify("Dati ripristinati con successo!");
        setImportCode("");
      } else {
        throw new Error("Formato non valido");
      }
    } catch (err) {
      console.error(err);
      notify("Codice Backup non valido", "error");
    }
  };

  const addTournament = async () => {
    if (!newTournamentName || !user) return;
    const id = Date.now().toString();
    try {
      await setDoc(getDocRef(id), {
        name: newTournamentName,
        matches: [],
        playerBeyblades: { "Mr2": [], "Buggy": [], "Foxy": [] },
        createdAt: new Date().toISOString()
      });
      setNewTournamentName("");
      setSelectedTournamentId(id);
      notify("Torneo creato!");
    } catch (err) {
      notify("Errore creazione", "error");
    }
  };

  const deleteTournament = async (id) => {
    if (!user) return;
    try {
      await deleteDoc(getDocRef(id));
      if (selectedTournamentId === id) setSelectedTournamentId("overall");
      notify("Torneo eliminato");
      setDeleteConfirm(null);
    } catch (err) {
      notify("Errore eliminazione", "error");
    }
  };

  const saveBeyblades = async (player) => {
    const bey = editingBeyblades[player]?.trim();
    if (!currentTourney || !bey || !user) return;
    try {
      const updatedBeys = [...(currentTourney.playerBeyblades?.[player] || []), bey];
      await updateDoc(getDocRef(), { [`playerBeyblades.${player}`]: updatedBeys });
      setEditingBeyblades({ ...editingBeyblades, [player]: "" });
      notify("Beyblade aggiunto");
    } catch (err) {
      notify("Errore aggiunta", "error");
    }
  };

  const removeBeyblade = async (player, bey) => {
    if (!currentTourney || !user) return;
    try {
      const updatedBeys = (currentTourney.playerBeyblades?.[player] || []).filter(b => b !== bey);
      await updateDoc(getDocRef(), { [`playerBeyblades.${player}`]: updatedBeys });
      notify("Beyblade rimosso");
    } catch (err) {
      notify("Errore rimozione", "error");
    }
  };

  const addMatch = async (e) => {
    e.preventDefault();
    if (selectedTournamentId === "overall" || !user) return;
    const winner = matchForm.points1 > matchForm.points2 ? "player1" : matchForm.points2 > matchForm.points1 ? "player2" : "draw";
    const matchId = Date.now().toString();
    try {
      await updateDoc(getDocRef(), {
        matches: arrayUnion({ ...matchForm, id: matchId, winner, timestamp: new Date().toISOString() })
      });
      setMatchForm({ ...matchForm, bey1: "", bey2: "", points1: 0, points2: 0 });
      notify("Risultato salvato!");
    } catch (err) {
      notify("Errore salvataggio", "error");
    }
  };

  const deleteMatch = async (match) => {
    if (selectedTournamentId === "overall" || !user) return;
    try {
      await updateDoc(getDocRef(), {
        matches: arrayRemove(match)
      });
      notify("Match rimosso");
    } catch (err) {
      notify("Errore cancellazione", "error");
    }
  };

  const copyUrlToClipboard = () => {
    const url = window.location.href;
    const textArea = document.createElement("textarea");
    textArea.value = url;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      notify("Link copiato!");
    } catch (err) {
      console.error('Copy error:', err);
    }
    document.body.removeChild(textArea);
  };

  if (!user) return (
    <div className="h-screen flex flex-col items-center justify-center bg-slate-900 text-indigo-400 gap-4">
      <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      <p className="font-black uppercase tracking-widest text-sm animate-pulse">Inizializzazione Arena...</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24 md:pb-8 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      
      {/* Notifications */}
      {notification && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300 ${notification.type === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'}`}>
          <CheckCircle2 className="w-5 h-5" />
          <span className="font-black text-xs uppercase tracking-widest">{notification.msg}</span>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[110] flex items-center justify-center p-6">
          <div className="bg-white rounded-[2.5rem] p-10 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="bg-red-50 w-16 h-16 rounded-full flex items-center justify-center mb-6 mx-auto">
              <AlertTriangle className="w-8 h-8 text-red-600" />
            </div>
            <h4 className="text-xl font-black text-center text-slate-900 mb-2 uppercase italic">Eliminare Torneo?</h4>
            <p className="text-slate-400 text-center text-sm mb-8 font-medium">Questa azione cancellerà tutti i match di questo specifico torneo.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-4 rounded-2xl font-black text-xs uppercase tracking-widest text-slate-400 hover:bg-slate-50 transition">Annulla</button>
              <button onClick={() => deleteTournament(deleteConfirm)} className="flex-1 py-4 bg-red-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-red-200 hover:bg-red-700 transition">Elimina</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="bg-indigo-600 p-2.5 rounded-2xl shadow-lg shadow-indigo-200">
            <Swords className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-800 uppercase italic leading-none">Buggy Arena</h1>
            <div className="flex items-center gap-2 mt-1.5">
              <div className={`w-2 h-2 rounded-full ${isSyncing ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500'}`}></div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                {isSyncing ? 'Sincronizzazione...' : 'Dati Salvati nel Cloud'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select 
            className="bg-slate-100 border-none rounded-xl px-4 py-3 text-xs font-black outline-none focus:ring-2 ring-indigo-500 cursor-pointer shadow-sm min-w-[200px]"
            value={selectedTournamentId}
            onChange={(e) => setSelectedTournamentId(e.target.value)}
          >
            <option value="overall">🌍 DATABASE GLOBALE</option>
            {tournaments.map(t => <option key={t.id} value={t.id}>🏆 {t.name.toUpperCase()}</option>)}
          </select>
          <button 
            className="p-3 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition min-w-[44px] flex items-center justify-center group"
            onClick={copyUrlToClipboard}
            title="Copia link applicazione"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        
        {/* Navigation Tabs */}
        <div className="flex bg-white p-1.5 rounded-2xl shadow-sm border border-slate-200 w-fit mx-auto md:mx-0">
          <TabBtn active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<BarChart3 className="w-4 h-4"/>} label="Classifiche" />
          <TabBtn active={activeTab === 'matches'} onClick={() => setActiveTab('matches')} icon={<Swords className="w-4 h-4"/>} label="Match" />
          <TabBtn active={activeTab === 'management'} onClick={() => setActiveTab('management')} icon={<Database className="w-4 h-4"/>} label="Arena" />
        </div>

        {activeTab === "dashboard" && (
          <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-500">
            <div className="flex gap-4 border-b border-slate-200 overflow-x-auto pb-0.5 no-scrollbar">
              <SubTabBtn active={dashboardSubTab === 'beyblades'} onClick={() => setDashboardSubTab('beyblades')} label="Top Beyblade" />
              <SubTabBtn active={dashboardSubTab === 'players'} onClick={() => setDashboardSubTab('players')} label="Top Players" />
              <SubTabBtn active={dashboardSubTab === 'matchups'} onClick={() => setDashboardSubTab('matchups')} label="Match-up History" />
            </div>

            {dashboardSubTab === 'beyblades' && (
              <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-[10px] font-black uppercase text-slate-400">
                    <tr>
                      <th className="px-6 py-4">#</th>
                      <th className="px-6 py-4">Beyblade</th>
                      <th className="px-6 py-4">Giocatore</th>
                      <th className="px-6 py-4 text-center">Match</th>
                      <th className="px-6 py-4 text-center">Win</th>
                      <th className="px-6 py-4 text-center">Punti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {beyStats.map((b, i) => (
                      <tr key={b.name} className="hover:bg-slate-50 transition-colors group">
                        <td className="px-6 py-5 font-black text-slate-300 group-hover:text-indigo-600">{(i + 1).toString().padStart(2, '0')}</td>
                        <td className="px-6 py-5 font-black text-slate-800 uppercase tracking-tight">{b.name}</td>
                        <td className="px-6 py-5">
                          <span className="px-2 py-1 bg-slate-100 rounded-lg text-[10px] font-bold text-slate-500 uppercase">{b.player}</span>
                        </td>
                        <td className="px-6 py-5 text-center font-bold text-slate-500">{b.matches}</td>
                        <td className="px-6 py-5 text-center font-black text-emerald-600">{b.wins}</td>
                        <td className="px-6 py-5 text-center font-black text-lg text-indigo-600">{b.points}</td>
                      </tr>
                    ))}
                    {beyStats.length === 0 && (
                      <tr><td colSpan="6" className="py-20 text-center text-slate-400 font-bold italic">Nessun dato in questa Arena</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {dashboardSubTab === 'players' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {playerStats.map((p, i) => (
                  <div key={p.name} className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100 relative overflow-hidden group hover:shadow-xl transition-all duration-300">
                    <div className="absolute -right-4 -top-6 text-slate-50 group-hover:text-indigo-50 transition-colors font-black text-9xl italic z-0">#{i+1}</div>
                    <div className="relative z-10">
                      <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-1">Elite Blader</p>
                      <h3 className="text-3xl font-black text-slate-800 uppercase italic mb-8">{p.name}</h3>
                      <div className="grid grid-cols-3 gap-3">
                        <StatBox label="M" value={p.matches} />
                        <StatBox label="W" value={p.wins} color="text-emerald-600" />
                        <StatBox label="PTS" value={p.points} color="text-indigo-600" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {dashboardSubTab === 'matchups' && (
              <div className="max-w-3xl mx-auto space-y-6">
                <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-6 items-center">
                  <div className="flex-1 w-full">
                    <label className="text-[10px] font-black text-slate-400 uppercase ml-2 mb-2 block">Beyblade A</label>
                    <select 
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-4 font-black outline-none focus:ring-4 ring-indigo-50 transition-all uppercase"
                      value={muBey1} onChange={e => setMuBey1(e.target.value)}
                    >
                      <option value="">Scegli...</option>
                      {allAvailableBeys.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-col items-center">
                    <div className="w-10 h-10 bg-slate-900 text-white rounded-full flex items-center justify-center font-black italic text-xs shadow-lg">VS</div>
                  </div>
                  <div className="flex-1 w-full">
                    <label className="text-[10px] font-black text-slate-400 uppercase ml-2 mb-2 block">Beyblade B</label>
                    <select 
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-4 font-black outline-none focus:ring-4 ring-indigo-50 transition-all uppercase"
                      value={muBey2} onChange={e => setMuBey2(e.target.value)}
                    >
                      <option value="">Scegli...</option>
                      {allAvailableBeys.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                </div>

                {matchupData && matchupData.count > 0 ? (
                  <div className="bg-indigo-600 p-10 rounded-[3rem] text-white shadow-2xl shadow-indigo-200 text-center animate-in zoom-in-95 duration-500">
                    <div className="flex justify-around items-center gap-4 mb-10">
                      <div className="flex-1">
                        <p className="text-4xl font-black mb-2">{matchupData.win1}</p>
                        <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Vittorie</p>
                        <h4 className="mt-4 font-black uppercase text-xl truncate px-2">{muBey1}</h4>
                      </div>
                      <div className="h-20 w-px bg-white/20"></div>
                      <div className="flex-1">
                        <p className="text-4xl font-black mb-2">{matchupData.win2}</p>
                        <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Vittorie</p>
                        <h4 className="mt-4 font-black uppercase text-xl truncate px-2">{muBey2}</h4>
                      </div>
                    </div>
                    <div className="bg-white/10 rounded-2xl py-4 mb-8">
                      <p className="text-sm font-black uppercase tracking-widest">Battaglie: {matchupData.count}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-white rounded-2xl p-6 text-slate-900">
                        <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Punti {muBey1}</p>
                        <p className="text-3xl font-black text-indigo-600">{matchupData.points1}</p>
                      </div>
                      <div className="bg-white rounded-2xl p-6 text-slate-900">
                        <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Punti {muBey2}</p>
                        <p className="text-3xl font-black text-indigo-600">{matchupData.points2}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white p-16 rounded-[3rem] border-2 border-dashed border-slate-200 text-center">
                    <Search className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                    <p className="text-slate-400 font-bold italic">Seleziona due Beyblade per il confronto</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "matches" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in slide-in-from-bottom-4 duration-500">
            <div className="lg:col-span-1">
              <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-200 sticky top-28">
                <h3 className="font-black text-slate-800 text-xl mb-8 flex items-center gap-2 uppercase italic tracking-tighter">
                   Registra Match
                </h3>
                {selectedTournamentId === "overall" ? (
                  <div className="bg-amber-50 text-amber-700 p-6 rounded-2xl border border-amber-200 flex gap-3">
                    <Info className="w-5 h-5 flex-shrink-0" />
                    <p className="text-xs font-bold leading-relaxed">
                      Scegli un torneo dal menu in alto per registrare i risultati.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={addMatch} className="space-y-8">
                    {[1, 2].map(num => (
                      <div key={num} className="space-y-4">
                        <div className="flex justify-between items-end px-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Giocatore {num}</label>
                          <select 
                            className="text-xs font-black text-indigo-600 bg-transparent outline-none uppercase"
                            value={matchForm[`player${num}`]} 
                            onChange={e => setMatchForm({...matchForm, [`player${num}`]: e.target.value, [`bey${num}`]: ""})}
                          >
                            {PLAYERS.map(p => <option key={p} value={p}>{p}</option>)}
                          </select>
                        </div>
                        <select 
                          required className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl p-4 font-black text-sm outline-none focus:border-indigo-400 transition-all uppercase"
                          value={matchForm[`bey${num}`]} onChange={e => setMatchForm({...matchForm, [`bey${num}`]: e.target.value})}
                        >
                          <option value="">Beyblade...</option>
                          {(currentTourney?.playerBeyblades?.[matchForm[`player${num}`]] || []).map(b => <option key={b} value={b}>{b}</option>)}
                        </select>
                        <div className="flex gap-2">
                          {VALID_POINTS.map(p => (
                            <button 
                              key={p} type="button" onClick={() => setMatchForm({...matchForm, [`points${num}`]: p})}
                              className={`flex-1 py-3 rounded-xl font-black text-sm transition-all border-2 ${matchForm[`points${num}`] === p ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg' : 'bg-white text-slate-400 border-slate-100 hover:border-indigo-100'}`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button type="submit" className="w-full bg-slate-900 text-white font-black py-5 rounded-2xl shadow-xl hover:bg-black transition transform active:scale-95 uppercase text-xs tracking-[0.2em]">
                      Salva Match
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="bg-white rounded-[2.5rem] shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-8 border-b border-slate-50 flex justify-between items-center">
                  <h3 className="font-black text-slate-800 uppercase italic flex items-center gap-2 tracking-tight">
                    <History className="w-5 h-5 text-indigo-500" /> Storico Cloud
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{allMatches.length} Match</span>
                </div>
                <div className="divide-y divide-slate-50 max-h-[80vh] overflow-y-auto custom-scrollbar">
                  {allMatches.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).map((m, idx) => (
                    <MatchCard key={m.id || idx} match={m} onDelete={() => deleteMatch(m)} canDelete={selectedTournamentId !== "overall"} />
                  ))}
                  {allMatches.length === 0 && (
                    <div className="py-32 text-center">
                      <Swords className="w-12 h-12 text-slate-100 mx-auto mb-4" />
                      <p className="text-slate-300 font-bold italic">L'arena è pronta per la prima sfida...</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "management" && (
          <div className="max-w-4xl mx-auto space-y-10 animate-in zoom-in-95 duration-500">
            
            {/* Sezione Backup e Ripristino */}
            <div className="bg-white p-10 rounded-[3rem] shadow-sm border-2 border-indigo-100 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                <Database className="w-32 h-32 text-indigo-900" />
              </div>
              <h3 className="font-black text-xl text-slate-800 uppercase italic flex items-center gap-3 mb-6">
                <RefreshCw className="w-6 h-6 text-indigo-600" /> Backup e Ripristino Arena
              </h3>
              <p className="text-sm text-slate-500 mb-8 max-w-2xl leading-relaxed">
                Usa questa sezione per creare una copia di sicurezza offline dei tuoi tornei. Se aggiorni l'app, incolla il codice qui per ricaricare tutti i dati.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Esporta Dati Attuali</label>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={handleExportData}
                      className="w-full flex items-center justify-center gap-2 bg-slate-900 text-white p-4 rounded-2xl font-black text-xs uppercase shadow-lg hover:bg-black transition active:scale-95 tracking-widest"
                    >
                      <Copy className="w-4 h-4" /> Copia Codice Backup
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Importa Dati (Ripristino)</label>
                  <div className="flex items-center gap-2">
                    <input 
                      className="flex-1 bg-white border-2 border-slate-100 p-3.5 rounded-2xl outline-none focus:border-indigo-500 font-mono text-xs transition-all"
                      placeholder="Incolla codice di backup..."
                      value={importCode}
                      onChange={(e) => setImportCode(e.target.value)}
                    />
                    <button 
                      onClick={handleImportData}
                      className="bg-indigo-600 text-white p-4 rounded-2xl font-black text-[10px] uppercase shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition active:scale-95"
                    >
                      Ripristina
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Creazione Torneo */}
            <div className="bg-indigo-600 p-10 rounded-[3rem] text-white shadow-2xl shadow-indigo-100">
              <h3 className="font-black text-2xl mb-8 uppercase italic flex items-center gap-3">
                <Trophy className="w-8 h-8 text-yellow-300" /> Crea Nuovo Torneo
              </h3>
              <div className="flex flex-col md:flex-row gap-4">
                <input 
                  className="flex-1 bg-white/10 border-2 border-white/10 px-6 py-4 rounded-2xl outline-none focus:bg-white focus:text-slate-900 font-black transition-all placeholder:text-white/40"
                  placeholder="Nome Torneo (es. Summer Cup)"
                  value={newTournamentName} onChange={(e) => setNewTournamentName(e.target.value)}
                />
                <button onClick={addTournament} className="bg-white text-indigo-600 px-10 py-4 rounded-2xl font-black uppercase text-xs hover:bg-indigo-50 transition active:scale-95 shadow-lg">Crea</button>
              </div>
            </div>

            {/* Tornei Esistenti */}
            <div className="bg-white p-10 rounded-[3rem] shadow-sm border border-slate-200">
              <h3 className="font-black text-xl text-slate-800 uppercase italic flex items-center gap-2 mb-8">
                <History className="w-6 h-6 text-indigo-500" /> Tornei in Memoria
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tournaments.map(t => (
                  <div key={t.id} className="flex items-center justify-between p-6 bg-slate-50 rounded-2xl border border-slate-100 group">
                    <div>
                      <h4 className="font-black text-slate-800 uppercase text-sm">{t.name}</h4>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">{t.matches?.length || 0} Battaglie</p>
                    </div>
                    <button 
                      onClick={() => setDeleteConfirm(t.id)}
                      className="p-3 text-red-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {tournaments.length === 0 && <p className="col-span-2 text-center py-10 text-slate-300 font-bold italic">Nessun torneo in questa Arena</p>}
              </div>
            </div>

            {/* Gestione Roster */}
            {selectedTournamentId !== "overall" && (
              <div className="bg-white p-10 rounded-[3rem] shadow-sm border border-slate-200 space-y-8">
                <div className="flex justify-between items-center">
                  <h3 className="font-black text-xl text-slate-800 uppercase italic flex items-center gap-2">
                    <Users className="w-6 h-6 text-indigo-500" /> Roster: {currentTourney?.name}
                  </h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {PLAYERS.map(player => (
                    <div key={player} className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                      <p className="font-black text-indigo-600 uppercase text-xs mb-6 tracking-widest text-center">{player}</p>
                      <div className="flex gap-2 mb-6">
                        <input 
                          className="flex-1 text-xs p-3 rounded-xl border-2 border-white focus:border-indigo-400 outline-none font-black uppercase shadow-inner"
                          placeholder="Bey..."
                          value={editingBeyblades[player]}
                          onChange={e => setEditingBeyblades({...editingBeyblades, [player]: e.target.value})}
                          onKeyPress={e => e.key === 'Enter' && saveBeyblades(player)}
                        />
                        <button onClick={() => saveBeyblades(player)} className="bg-white p-3 rounded-xl text-indigo-600 shadow-sm border border-slate-100 hover:bg-indigo-600 hover:text-white transition active:scale-90">
                          <Plus className="w-5 h-5" />
                        </button>
                      </div>
                      <div className="space-y-2">
                        {(currentTourney?.playerBeyblades?.[player] || []).map(bey => (
                          <div key={bey} className="bg-white px-4 py-3 rounded-xl border border-slate-100 text-[11px] font-black text-slate-700 uppercase flex justify-between items-center group shadow-sm">
                            {bey}
                            <button 
                              onClick={() => removeBeyblade(player, bey)}
                              className="opacity-0 group-hover:opacity-100 text-red-300 hover:text-red-500 transition-all p-1"
                            >
                              <X className="w-4 h-4"/>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Navigazione Mobile */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-xl shadow-2xl flex items-center gap-2 p-2 rounded-[2.5rem] md:hidden z-50 border border-white/10">
        <MobTab active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<BarChart3 className="w-5 h-5"/>} label="Classifica" />
        <MobTab active={activeTab === 'matches'} onClick={() => setActiveTab('matches')} icon={<Swords className="w-5 h-5"/>} label="Match" />
        <MobTab active={activeTab === 'management'} onClick={() => setActiveTab('management')} icon={<Database className="w-5 h-5"/>} label="Arena" />
      </nav>
    </div>
  );
}

// UI Components
const TabBtn = ({ active, onClick, icon, label }) => (
  <button onClick={onClick} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black transition-all ${active ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'text-slate-500 hover:bg-slate-50'}`}>
    {icon} {label}
  </button>
);

const SubTabBtn = ({ active, onClick, label }) => (
  <button onClick={onClick} className={`px-4 py-3 text-[10px] font-black uppercase tracking-[0.15em] transition-all border-b-2 ${active ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>
    {label}
  </button>
);

const MobTab = ({ active, onClick, icon, label }) => (
  <button onClick={onClick} className={`px-5 py-3 rounded-3xl flex flex-col items-center gap-1 transition-all ${active ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500'}`}>
    {icon} <span className="text-[8px] font-black uppercase tracking-tight">{label}</span>
  </button>
);

const StatBox = ({ label, value, color = "text-slate-800" }) => (
  <div className="bg-slate-50 p-4 rounded-2xl text-center border border-slate-100">
    <p className="text-[9px] font-black text-slate-400 uppercase mb-1">{label}</p>
    <p className={`text-xl font-black ${color}`}>{value}</p>
  </div>
);

const MatchCard = ({ match, onDelete, canDelete }) => {
  const is1Winner = match.winner === 'player1';
  const is2Winner = match.winner === 'player2';

  return (
    <div className="p-8 hover:bg-slate-50/50 transition-colors group relative">
      <div className="flex justify-between items-center mb-6">
        <span className="text-[9px] font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full uppercase tracking-widest">Arena Match</span>
        <div className="flex items-center gap-3">
          <span className="text-[9px] font-bold text-slate-300 uppercase">{new Date(match.timestamp).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'})}</span>
          {canDelete && (
            <button 
              onClick={onDelete}
              className="opacity-0 group-hover:opacity-100 p-1 text-slate-200 hover:text-red-500 transition"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-4">
        {/* Player 1 */}
        <div className={`flex-1 p-4 rounded-3xl border transition-all ${is1Winner ? 'bg-emerald-50 border-emerald-100 shadow-sm' : 'bg-white border-slate-100'}`}>
          <p className="text-[8px] font-black text-slate-400 uppercase mb-1">{match.player1}</p>
          <p className="text-xs font-black text-slate-800 uppercase truncate">{match.bey1}</p>
          <p className={`text-2xl font-black mt-2 ${is1Winner ? 'text-emerald-600' : 'text-slate-300'}`}>{match.points1}</p>
        </div>
        
        <div className="text-[10px] font-black text-slate-200 italic px-2">VS</div>

        {/* Player 2 */}
        <div className={`flex-1 p-4 rounded-3xl border text-right transition-all ${is2Winner ? 'bg-emerald-50 border-emerald-100 shadow-sm' : 'bg-white border-slate-100'}`}>
          <p className="text-[8px] font-black text-slate-400 uppercase mb-1">{match.player2}</p>
          <p className="text-xs font-black text-slate-800 uppercase truncate">{match.bey2}</p>
          <p className={`text-2xl font-black mt-2 ${is2Winner ? 'text-emerald-600' : 'text-slate-300'}`}>{match.points2}</p>
        </div>
      </div>
    </div>
  );
};