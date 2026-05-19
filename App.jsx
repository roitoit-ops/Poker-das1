import { useState, useEffect } from 'react';
import { Trophy, Plus, Minus, RotateCcw, Crown, Dice5, X, History, Sparkles, ChevronRight, Pause, Play, Save, BookOpen, Undo2, Calculator } from 'lucide-react';

// === STOCKAGE via localStorage (persistant sur iPhone) ===
const storage = {
  async get(key) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : null;
    } catch (e) {
      return null;
    }
  },
  async set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      console.error('Storage set error:', e);
      return false;
    }
  },
  async delete(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  },
  async list(prefix) {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) keys.push(k);
      }
      return keys;
    } catch (e) {
      return [];
    }
  }
};

export default function PokerDasScoreApp() {
  const [screen, setScreen] = useState('home');
  const [players, setPlayers] = useState([]);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [winner, setWinner] = useState(null);
  const [showCombinations, setShowCombinations] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showPaused, setShowPaused] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [scoringPlayer, setScoringPlayer] = useState(null);
  const [manualPlayer, setManualPlayer] = useState(null);
  const [gameHistory, setGameHistory] = useState([]);
  const [savedGames, setSavedGames] = useState([]);
  const [pausedGames, setPausedGames] = useState([]);
  const [currentGameId, setCurrentGameId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showPauseDialog, setShowPauseDialog] = useState(false);
  const [pauseName, setPauseName] = useState('');

  const WIN_SCORE = 200;

  const FACES = [
    { name: '9', points: 1 },
    { name: '10', points: 1 },
    { name: 'V', points: 2 },
    { name: 'D', points: 2 },
    { name: 'R', points: 3 },
    { name: 'As', points: 5 },
  ];

  const pairScore = (f) => 5 + 2 * f.points;
  const brelanScore = (f) => 18 + 3 * f.points;
  const carreScore = (f) => 70 + 4 * f.points;
  const soleilScore = (f) => 90 + 5 * f.points;
  const fullScore = (brelan, paire) => 50 + 3 * brelan.points + 2 * paire.points;
  const twoPairScore = (high, low) => 12 + 2 * high.points + 2 * low.points;

  // Chargement initial
  useEffect(() => {
    const load = async () => {
      try {
        const gameKeys = await storage.list('game:');
        const games = [];
        for (const k of gameKeys) {
          const val = await storage.get(k);
          if (val) {
            try { games.push(JSON.parse(val)); } catch (e) {}
          }
        }
        games.sort((a, b) => b.date - a.date);
        setSavedGames(games);

        const pausedKeys = await storage.list('paused:');
        const paused = [];
        for (const k of pausedKeys) {
          const val = await storage.get(k);
          if (val) {
            try { paused.push(JSON.parse(val)); } catch (e) {}
          }
        }
        paused.sort((a, b) => b.date - a.date);
        setPausedGames(paused);

        const current = await storage.get('current_game');
        if (current) {
          try {
            const data = JSON.parse(current);
            if (data.players && data.players.length > 0) {
              setPlayers(data.players);
              setGameHistory(data.history || []);
              setScreen('game');
            }
          } catch (e) {}
        }
      } catch (e) {
        console.error('Load error:', e);
      }
      setLoading(false);
    };
    load();
  }, []);

  // Auto-save partie en cours
  useEffect(() => {
    if (loading) return;
    if (players.length > 0 && screen === 'game') {
      storage.set('current_game', JSON.stringify({ players, history: gameHistory }));
    }
  }, [players, gameHistory, screen, loading]);

  const addPlayer = () => {
    if (newPlayerName.trim() && players.length < 8) {
      setPlayers([...players, { id: Date.now() + Math.random(), name: newPlayerName.trim(), score: 0 }]);
      setNewPlayerName('');
    }
  };

  const removePlayer = (id) => setPlayers(players.filter(p => p.id !== id));

  const startGame = () => {
    if (players.length >= 2) {
      setGameHistory([]);
      setCurrentGameId(null);
      setScreen('game');
    }
  };

  const adjustScore = (playerId, amount, label = null) => {
    if (amount === 0) return;
    const player = players.find(p => p.id === playerId);
    if (!player) return;

    const newScore = Math.max(0, player.score + amount);
    const actualAmount = newScore - player.score;

    const updated = players.map(p => p.id === playerId ? { ...p, score: newScore } : p);
    setPlayers(updated);

    setGameHistory([{
      id: Date.now() + Math.random(),
      playerId: playerId,
      playerName: player.name,
      amount: actualAmount,
      label: label,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    }, ...gameHistory.slice(0, 49)]);

    const winningPlayer = updated.find(p => p.score >= WIN_SCORE);
    if (winningPlayer) {
      setWinner(winningPlayer);
      saveGameToHistory(updated, winningPlayer);
      setScreen('end');
    }
  };

  const undoLastForPlayer = (playerId) => {
    const lastEntry = gameHistory.find(h => h.playerId === playerId);
    if (!lastEntry) return;
    const updated = players.map(p => {
      if (p.id === playerId) return { ...p, score: Math.max(0, p.score - lastEntry.amount) };
      return p;
    });
    setPlayers(updated);
    setGameHistory(gameHistory.filter(h => h.id !== lastEntry.id));
  };

  const saveGameToHistory = async (finalPlayers, finalWinner) => {
    const gameData = {
      id: 'game:' + Date.now(),
      date: Date.now(),
      dateStr: new Date().toLocaleString('fr-FR'),
      players: finalPlayers,
      winner: finalWinner.name,
    };
    await storage.set(gameData.id, JSON.stringify(gameData));
    await storage.delete('current_game');

    if (currentGameId && typeof currentGameId === 'string' && currentGameId.startsWith('paused:')) {
      await storage.delete(currentGameId);
      setPausedGames(pausedGames.filter(g => g.id !== currentGameId));
    }
    setSavedGames([gameData, ...savedGames]);
  };

  const pauseGame = async () => {
    const name = pauseName.trim();
    if (!name) return;

    const pausedId = (currentGameId && typeof currentGameId === 'string' && currentGameId.startsWith('paused:'))
      ? currentGameId
      : 'paused:' + Date.now();

    const pausedData = {
      id: pausedId,
      date: Date.now(),
      dateStr: new Date().toLocaleString('fr-FR'),
      name: name,
      players: players,
      history: gameHistory,
    };

    await storage.set(pausedId, JSON.stringify(pausedData));
    await storage.delete('current_game');

    const existing = pausedGames.findIndex(g => g.id === pausedId);
    let newPaused;
    if (existing >= 0) {
      newPaused = [...pausedGames];
      newPaused[existing] = pausedData;
    } else {
      newPaused = [pausedData, ...pausedGames];
    }
    setPausedGames(newPaused);

    setPlayers([]);
    setGameHistory([]);
    setCurrentGameId(null);
    setShowPauseDialog(false);
    setPauseName('');
    setScreen('home');
  };

  const resumeGame = (game) => {
    setPlayers(game.players);
    setGameHistory(game.history || []);
    setCurrentGameId(game.id);
    setShowPaused(false);
    setScreen('game');
  };

  const deletePausedGame = async (id) => {
    await storage.delete(id);
    setPausedGames(pausedGames.filter(g => g.id !== id));
  };

  const newGame = async () => {
    setPlayers([]);
    setGameHistory([]);
    setWinner(null);
    setCurrentGameId(null);
    setScreen('setup');
    await storage.delete('current_game');
  };

  const backToHome = async () => {
    setPlayers([]);
    setGameHistory([]);
    setWinner(null);
    setCurrentGameId(null);
    setScreen('home');
    await storage.delete('current_game');
  };

  const resetCurrentGame = () => {
    setPlayers(players.map(p => ({ ...p, score: 0 })));
    setGameHistory([]);
    setShowResetConfirm(false);
  };

  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center">
        <div className="text-amber-500 font-serif text-xl">Chargement...</div>
      </div>
    );
  }

  if (screen === 'home') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-950 via-red-950 to-stone-950 text-stone-100">
        <div className="max-w-2xl mx-auto px-5 py-8">
          <div className="text-center mb-10 mt-6">
            <div className="inline-block">
              <div className="flex items-center justify-center gap-3 mb-2">
                <div className="w-12 h-1 bg-amber-500"></div>
                <Dice5 className="text-amber-500" size={36} />
                <div className="w-12 h-1 bg-amber-500"></div>
              </div>
              <h1 className="font-serif text-6xl font-bold tracking-tight text-amber-100">Poker d'As</h1>
              <p className="text-amber-500/80 italic text-sm mt-2 tracking-widest">LE BLUFF ROYAL</p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => setScreen('setup')}
              className="w-full bg-gradient-to-r from-red-900 to-red-800 hover:from-red-800 hover:to-red-700 border border-amber-600/40 rounded-lg p-5 transition-all active:scale-95 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <div className="font-serif text-2xl font-bold text-amber-100">Nouvelle partie</div>
                  <div className="text-amber-200/60 text-sm">Lancer une partie de 2 à 8 joueurs</div>
                </div>
                <ChevronRight className="text-amber-400" size={28} />
              </div>
            </button>

            {pausedGames.length > 0 && (
              <button
                onClick={() => setShowPaused(true)}
                className="w-full bg-gradient-to-r from-amber-900/60 to-stone-900 hover:from-amber-900 border border-amber-700/40 rounded-lg p-4 transition-all active:scale-95"
              >
                <div className="flex items-center justify-between">
                  <div className="text-left flex items-center gap-3">
                    <Pause className="text-amber-400" size={22} />
                    <div>
                      <div className="font-serif text-lg text-amber-100">Reprendre une partie</div>
                      <div className="text-amber-200/60 text-xs">{pausedGames.length} partie{pausedGames.length > 1 ? 's' : ''} en pause</div>
                    </div>
                  </div>
                  <ChevronRight className="text-amber-400" size={22} />
                </div>
              </button>
            )}

            <button
              onClick={() => setShowRules(true)}
              className="w-full bg-stone-900/50 hover:bg-stone-900 border border-stone-700 rounded-lg p-4 transition-all active:scale-95"
            >
              <div className="flex items-center justify-between">
                <div className="text-left flex items-center gap-3">
                  <BookOpen className="text-amber-500" size={20} />
                  <div>
                    <div className="font-serif text-lg text-stone-100">Règles du jeu</div>
                    <div className="text-stone-400 text-xs">Comment jouer au Poker d'As</div>
                  </div>
                </div>
                <ChevronRight className="text-stone-500" size={22} />
              </div>
            </button>

            <button
              onClick={() => setShowCombinations(true)}
              className="w-full bg-stone-900/50 hover:bg-stone-900 border border-stone-700 rounded-lg p-4 transition-all active:scale-95"
            >
              <div className="flex items-center justify-between">
                <div className="text-left flex items-center gap-3">
                  <Sparkles className="text-amber-500" size={20} />
                  <div>
                    <div className="font-serif text-lg text-stone-100">Tableau des combinaisons</div>
                    <div className="text-stone-400 text-xs">Voir tous les points possibles</div>
                  </div>
                </div>
                <ChevronRight className="text-stone-500" size={22} />
              </div>
            </button>

            {savedGames.length > 0 && (
              <button
                onClick={() => setShowHistory(true)}
                className="w-full bg-stone-900/50 hover:bg-stone-900 border border-stone-700 rounded-lg p-4 transition-all active:scale-95"
              >
                <div className="flex items-center justify-between">
                  <div className="text-left flex items-center gap-3">
                    <History className="text-amber-500" size={20} />
                    <div>
                      <div className="font-serif text-lg text-stone-100">Historique des parties</div>
                      <div className="text-stone-400 text-xs">{savedGames.length} partie{savedGames.length > 1 ? 's' : ''} terminée{savedGames.length > 1 ? 's' : ''}</div>
                    </div>
                  </div>
                  <ChevronRight className="text-stone-500" size={22} />
                </div>
              </button>
            )}
          </div>

          <div className="mt-12 text-center text-stone-500 text-xs">
            <p>Premier joueur à <span className="text-amber-500 font-bold">200 points</span> gagne</p>
          </div>
        </div>

        {showCombinations && <CombinationsModal onClose={() => setShowCombinations(false)} faces={FACES} pairScore={pairScore} brelanScore={brelanScore} carreScore={carreScore} soleilScore={soleilScore} fullScore={fullScore} twoPairScore={twoPairScore} />}
        {showHistory && <HistoryModal onClose={() => setShowHistory(false)} games={savedGames} onDelete={async (id) => { await storage.delete(id); setSavedGames(savedGames.filter(g => g.id !== id)); }} />}
        {showPaused && <PausedModal onClose={() => setShowPaused(false)} games={pausedGames} onResume={resumeGame} onDelete={deletePausedGame} />}
        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      </div>
    );
  }

  if (screen === 'setup') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-950 via-red-950 to-stone-950 text-stone-100">
        <div className="max-w-2xl mx-auto px-5 py-6">
          <div className="flex items-center justify-between mb-6">
            <button onClick={backToHome} className="text-amber-500 hover:text-amber-400">← Retour</button>
            <h2 className="font-serif text-2xl text-amber-100">Nouvelle partie</h2>
            <div className="w-16"></div>
          </div>

          <div className="bg-stone-900/60 rounded-lg p-5 border border-stone-700 mb-5">
            <h3 className="font-serif text-lg text-amber-200 mb-3">Joueurs ({players.length}/8)</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
                placeholder="Nom du joueur"
                maxLength={20}
                disabled={players.length >= 8}
                className="flex-1 bg-stone-950 border border-stone-700 rounded-md px-4 py-3 text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
              />
              <button
                onClick={addPlayer}
                disabled={!newPlayerName.trim() || players.length >= 8}
                className="bg-amber-700 hover:bg-amber-600 disabled:bg-stone-700 text-white px-4 rounded-md transition-colors"
              >
                <Plus size={22} />
              </button>
            </div>
          </div>

          {players.length > 0 && (
            <div className="space-y-2 mb-6">
              {players.map((p, i) => (
                <div key={p.id} className="bg-stone-900/60 border border-stone-700 rounded-lg p-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-red-900 border border-amber-600/50 flex items-center justify-center text-amber-200 font-bold">{i + 1}</div>
                    <span className="font-serif text-lg">{p.name}</span>
                  </div>
                  <button onClick={() => removePlayer(p.id)} className="text-stone-500 hover:text-red-400"><X size={20} /></button>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={startGame}
            disabled={players.length < 2}
            className="w-full bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-600 hover:to-amber-500 disabled:from-stone-700 disabled:to-stone-700 text-white font-serif text-xl py-4 rounded-lg shadow-xl transition-all active:scale-95"
          >
            {players.length < 2 ? `Ajoute ${2 - players.length} joueur${players.length === 0 ? 's' : ''} de plus` : 'Lancer la partie'}
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'game') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-950 via-red-950/50 to-stone-950 text-stone-100">
        <div className="max-w-2xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4 gap-2">
            <div className="flex items-center gap-3">
              <button onClick={() => setShowRules(true)} className="text-amber-500 hover:text-amber-400" title="Règles"><BookOpen size={18} /></button>
              <button onClick={() => setShowCombinations(true)} className="text-amber-500 hover:text-amber-400" title="Combinaisons"><Sparkles size={18} /></button>
            </div>
            <h2 className="font-serif text-xl text-amber-100 flex-1 text-center">Poker d'As</h2>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  const existing = currentGameId ? pausedGames.find(g => g.id === currentGameId) : null;
                  setPauseName(existing?.name || `Partie du ${new Date().toLocaleDateString('fr-FR')}`);
                  setShowPauseDialog(true);
                }}
                className="text-amber-400 hover:text-amber-300"
                title="Pause"
              >
                <Pause size={18} />
              </button>
              <button onClick={() => setShowResetConfirm(true)} className="text-stone-400 hover:text-red-400" title="Reset">
                <RotateCcw size={16} />
              </button>
            </div>
          </div>

          <div className="space-y-3 mb-4">
            {sortedPlayers.map((p, idx) => {
              const isLeader = idx === 0 && p.score > 0;
              const progress = Math.min(100, (p.score / WIN_SCORE) * 100);
              const lastEntry = gameHistory.find(h => h.playerId === p.id);
              return (
                <div key={p.id} className={`relative rounded-lg border overflow-hidden transition-all ${isLeader ? 'bg-gradient-to-r from-amber-950/80 to-stone-900 border-amber-600/50 shadow-lg shadow-amber-900/20' : 'bg-stone-900/60 border-stone-700'}`}>
                  <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-red-900/30 to-amber-900/30 transition-all duration-500" style={{ width: `${progress}%` }}></div>
                  <div className="relative p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {isLeader && <Crown className="text-amber-400 flex-shrink-0" size={18} />}
                        <span className="font-serif text-lg truncate">{p.name}</span>
                      </div>
                      <div className="text-right ml-2">
                        <div className={`font-serif font-bold text-2xl ${isLeader ? 'text-amber-300' : 'text-stone-100'}`}>{p.score}</div>
                        <div className="text-xs text-stone-500">/ {WIN_SCORE}</div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setScoringPlayer(p)}
                        className="flex-1 bg-red-900/80 hover:bg-red-800 active:scale-95 text-amber-100 px-3 py-2 rounded text-sm font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <Sparkles size={14} />
                        Combinaison
                      </button>
                      <button
                        onClick={() => setManualPlayer(p)}
                        className="flex-1 bg-stone-800 hover:bg-stone-700 active:scale-95 text-stone-200 px-3 py-2 rounded text-sm font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <Calculator size={14} />
                        Manuel
                      </button>
                      <button
                        onClick={() => undoLastForPlayer(p.id)}
                        disabled={!lastEntry}
                        className="bg-amber-800/80 hover:bg-amber-700 disabled:bg-stone-800/40 disabled:cursor-not-allowed active:scale-95 text-amber-100 disabled:text-stone-600 px-3 py-2 rounded transition-all"
                        title={lastEntry ? `Annuler: ${lastEntry.amount > 0 ? '+' : ''}${lastEntry.amount} pts` : 'Rien à annuler'}
                      >
                        <Undo2 size={14} />
                      </button>
                    </div>
                    {lastEntry && (
                      <div className="text-xs text-stone-500 mt-1.5 italic">
                        Dernier : {lastEntry.amount > 0 ? '+' : ''}{lastEntry.amount} pts{lastEntry.label ? ` (${lastEntry.label})` : ''}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {gameHistory.length > 0 && (
            <div className="bg-stone-900/40 rounded-lg p-3 border border-stone-800">
              <div className="text-xs text-stone-500 mb-2 font-serif uppercase tracking-wider">Dernières actions</div>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {gameHistory.slice(0, 6).map(h => (
                  <div key={h.id} className="text-sm flex items-center justify-between text-stone-400 gap-2">
                    <span className="truncate flex-1">{h.playerName}{h.label ? ` — ${h.label}` : ''}</span>
                    <span className={`font-bold ${h.amount > 0 ? 'text-amber-400' : 'text-red-400'}`}>{h.amount > 0 ? '+' : ''}{h.amount}</span>
                    <span className="text-xs text-stone-600">{h.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {showCombinations && <CombinationsModal onClose={() => setShowCombinations(false)} faces={FACES} pairScore={pairScore} brelanScore={brelanScore} carreScore={carreScore} soleilScore={soleilScore} fullScore={fullScore} twoPairScore={twoPairScore} />}
        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
        {showResetConfirm && <ConfirmModal title="Réinitialiser la partie ?" message="Tous les scores reviendront à 0." onConfirm={resetCurrentGame} onCancel={() => setShowResetConfirm(false)} />}
        {showPauseDialog && <PauseDialog value={pauseName} onChange={setPauseName} onConfirm={pauseGame} onCancel={() => setShowPauseDialog(false)} />}
        {scoringPlayer && (
          <ScoringModal
            player={scoringPlayer}
            faces={FACES}
            pairScore={pairScore} brelanScore={brelanScore} carreScore={carreScore}
            soleilScore={soleilScore} fullScore={fullScore} twoPairScore={twoPairScore}
            onSelect={(amount, label) => { adjustScore(scoringPlayer.id, amount, label); setScoringPlayer(null); }}
            onClose={() => setScoringPlayer(null)}
          />
        )}
        {manualPlayer && (
          <ManualScoreModal
            player={manualPlayer}
            onSubmit={(amount) => { adjustScore(manualPlayer.id, amount, 'Manuel'); setManualPlayer(null); }}
            onClose={() => setManualPlayer(null)}
          />
        )}
      </div>
    );
  }

  if (screen === 'end' && winner) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-950 via-red-950 to-stone-950 text-stone-100 flex items-center justify-center px-5">
        <div className="max-w-md w-full text-center">
          <div className="mb-6 relative">
            <div className="absolute inset-0 bg-amber-500/20 blur-3xl rounded-full"></div>
            <Trophy className="relative mx-auto text-amber-400 drop-shadow-2xl" size={120} strokeWidth={1.5} />
          </div>
          <p className="text-amber-300/80 text-sm uppercase tracking-widest mb-2">Victoire</p>
          <h2 className="font-serif text-5xl font-bold text-amber-100 mb-2">{winner.name}</h2>
          <p className="text-amber-400 text-2xl font-serif italic mb-8">{winner.score} points</p>

          <div className="bg-stone-900/60 rounded-lg p-5 border border-amber-700/40 mb-6">
            <p className="text-stone-400 text-xs uppercase tracking-wider mb-3">Classement final</p>
            <div className="space-y-2">
              {sortedPlayers.map((p, i) => (
                <div key={p.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-amber-500 font-bold">{i + 1}.</span>
                    <span className="font-serif">{p.name}</span>
                  </div>
                  <span className="font-bold text-stone-300">{p.score}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <button onClick={newGame} className="w-full bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-600 hover:to-amber-500 text-white font-serif text-lg py-3 rounded-lg transition-all active:scale-95">
              Nouvelle partie
            </button>
            <button onClick={backToHome} className="w-full bg-stone-800 hover:bg-stone-700 text-stone-200 py-3 rounded-lg transition-all active:scale-95">
              Retour à l'accueil
            </button>
          </div>
        </div>
      </div>
    );
  }
}

// === MODAL SCORING PAR COMBINAISON (cliquable) ===
function ScoringModal({ player, faces, pairScore, brelanScore, carreScore, soleilScore, fullScore, twoPairScore, onSelect, onClose }) {
  const [tab, setTab] = useState('simple');
  return (
    <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-stone-800 bg-gradient-to-r from-red-950/80 to-stone-900 flex-shrink-0">
          <div>
            <h3 className="font-serif text-xl text-amber-200">Points pour {player.name}</h3>
            <p className="text-xs text-stone-400 mt-0.5">Touchez une combinaison pour l'ajouter</p>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-100"><X size={24} /></button>
        </div>

        {/* Onglets bien visibles et plus grands */}
        <div className="flex border-b-2 border-amber-700/30 bg-stone-950/80 flex-shrink-0">
          {[
            { key: 'simple', label: 'Simples' },
            { key: 'pairs', label: '2 Paires' },
            { key: 'full', label: 'Full' },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex-1 py-3 text-sm font-serif font-bold transition-all ${tab === t.key ? 'text-amber-300 bg-gradient-to-b from-red-950/60 to-stone-900 border-b-4 border-amber-500 -mb-0.5' : 'text-stone-400 hover:text-amber-200 hover:bg-stone-900/40'}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto flex-1 p-4">
          {tab === 'simple' && <SimpleClickable faces={faces} pairScore={pairScore} brelanScore={brelanScore} carreScore={carreScore} soleilScore={soleilScore} onSelect={onSelect} />}
          {tab === 'pairs' && <TwoPairsClickable faces={faces} twoPairScore={twoPairScore} onSelect={onSelect} />}
          {tab === 'full' && <FullClickable faces={faces} fullScore={fullScore} onSelect={onSelect} />}
        </div>
      </div>
    </div>
  );
}

function SimpleClickable({ faces, pairScore, brelanScore, carreScore, soleilScore, onSelect }) {
  const sections = [
    { label: 'Paire', fn: pairScore },
    { label: 'Brelan', fn: brelanScore },
    { label: 'Carré', fn: carreScore },
    { label: 'Soleil', fn: soleilScore },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h4 className="font-serif text-amber-500 text-sm uppercase tracking-wider mb-2">Suites</h4>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => onSelect(30, 'Suite basse')} className="bg-stone-950/60 hover:bg-amber-950/40 active:scale-95 rounded p-2.5 border border-stone-800 hover:border-amber-700 text-center transition-all">
            <div className="text-xs text-stone-400">Suite basse</div>
            <div className="text-amber-400 font-bold text-lg">30 pts</div>
          </button>
          <button onClick={() => onSelect(45, 'Suite haute')} className="bg-stone-950/60 hover:bg-amber-950/40 active:scale-95 rounded p-2.5 border border-stone-800 hover:border-amber-700 text-center transition-all">
            <div className="text-xs text-stone-400">Suite haute</div>
            <div className="text-amber-400 font-bold text-lg">45 pts</div>
          </button>
        </div>
      </div>
      {sections.map(s => (
        <div key={s.label}>
          <h4 className="font-serif text-amber-500 text-sm uppercase tracking-wider mb-2">{s.label}</h4>
          <div className="grid grid-cols-3 gap-2">
            {faces.map(f => (
              <button key={f.name} onClick={() => onSelect(s.fn(f), `${s.label} de ${f.name}`)}
                className="bg-stone-950/60 hover:bg-amber-950/40 active:scale-95 rounded p-2 border border-stone-800 hover:border-amber-700 text-center transition-all">
                <div className="text-xs text-stone-400">{s.label} de {f.name}</div>
                <div className="text-amber-400 font-bold">{s.fn(f)} pts</div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TwoPairsClickable({ faces, twoPairScore, onSelect }) {
  return (
    <div>
      <p className="text-stone-400 text-xs mb-3 italic">Touchez la case "Paire haute × Paire basse".</p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="bg-stone-800 p-2 text-amber-400 font-serif">Hte\Bse</th>
              {faces.map(f => <th key={f.name} className="bg-stone-800 p-2 text-amber-400 font-serif border-l border-stone-700">{f.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {faces.map((high, i) => (
              <tr key={high.name}>
                <td className="p-2 font-bold text-amber-300 font-serif border-t border-stone-800 bg-stone-900/40">{high.name}</td>
                {faces.map((low, j) => {
                  if (high.name === low.name || j >= i) {
                    return <td key={low.name} className="p-2 text-stone-700 border-t border-l border-stone-800 text-center bg-stone-950/40">—</td>;
                  }
                  const score = twoPairScore(high, low);
                  return (
                    <td key={low.name} className="border-t border-l border-stone-800 p-0">
                      <button onClick={() => onSelect(score, `2P ${high.name}/${low.name}`)}
                        className="w-full h-full px-2 py-3 text-amber-100 font-bold text-center hover:bg-amber-950/60 active:bg-amber-900/60 transition-colors">
                        {score}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FullClickable({ faces, fullScore, onSelect }) {
  return (
    <div>
      <p className="text-stone-400 text-xs mb-3 italic">Touchez la case "Brelan × Paire".</p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="bg-stone-800 p-2 text-amber-400 font-serif">Brl\Pre</th>
              {faces.map(f => <th key={f.name} className="bg-stone-800 p-2 text-amber-400 font-serif border-l border-stone-700">{f.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {faces.map((brelan) => (
              <tr key={brelan.name}>
                <td className="p-2 font-bold text-amber-300 font-serif border-t border-stone-800 bg-stone-900/40">{brelan.name}</td>
                {faces.map((paire) => {
                  if (brelan.name === paire.name) {
                    return <td key={paire.name} className="p-2 text-stone-700 border-t border-l border-stone-800 text-center bg-stone-950/40">—</td>;
                  }
                  const score = fullScore(brelan, paire);
                  return (
                    <td key={paire.name} className="border-t border-l border-stone-800 p-0">
                      <button onClick={() => onSelect(score, `Full ${brelan.name}/${paire.name}`)}
                        className="w-full h-full px-2 py-3 text-amber-100 font-bold text-center hover:bg-amber-950/60 active:bg-amber-900/60 transition-colors">
                        {score}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// === MODAL SAISIE MANUELLE ===
function ManualScoreModal({ player, onSubmit, onClose }) {
  const [value, setValue] = useState('');
  const submit = () => {
    const v = parseInt(value);
    if (!isNaN(v) && v !== 0) onSubmit(v);
  };
  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-lg p-5 max-w-sm w-full" onClick={e => e.stopPropagation()}>
        <h3 className="font-serif text-lg text-amber-200 mb-1">Saisie manuelle</h3>
        <p className="text-stone-400 text-sm mb-3">Points pour <span className="text-amber-300 font-bold">{player.name}</span></p>
        <input type="number" value={value} onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="Ex: 25 (ou -5 pour soustraire)" autoFocus
          className="w-full bg-stone-950 border border-stone-700 rounded-md px-3 py-3 text-stone-100 mb-4 focus:outline-none focus:border-amber-600 text-lg" />
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 bg-stone-800 hover:bg-stone-700 text-stone-300 py-2.5 rounded">Annuler</button>
          <button onClick={submit} disabled={!value || parseInt(value) === 0} className="flex-1 bg-amber-700 hover:bg-amber-600 disabled:bg-stone-700 text-white py-2.5 rounded">Ajouter</button>
        </div>
      </div>
    </div>
  );
}

// === MODAL COMBINAISONS (consultation) ===
function CombinationsModal({ onClose, faces, pairScore, brelanScore, carreScore, soleilScore, fullScore, twoPairScore }) {
  const [tab, setTab] = useState('simple');
  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-stone-800 bg-gradient-to-r from-red-950/80 to-stone-900 flex-shrink-0">
          <h3 className="font-serif text-xl text-amber-200 flex items-center gap-2">
            <Sparkles className="text-amber-500" size={20} /> Combinaisons & Points
          </h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-100"><X size={24} /></button>
        </div>
        <div className="flex border-b-2 border-amber-700/30 bg-stone-950/80 flex-shrink-0">
          {[{ key: 'simple', label: 'Simples' }, { key: 'pairs', label: '2 Paires' }, { key: 'full', label: 'Full' }].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex-1 py-3 text-sm font-serif font-bold transition-all ${tab === t.key ? 'text-amber-300 bg-gradient-to-b from-red-950/60 to-stone-900 border-b-4 border-amber-500 -mb-0.5' : 'text-stone-400 hover:text-amber-200 hover:bg-stone-900/40'}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="overflow-y-auto flex-1 p-4">
          {tab === 'simple' && <SimpleView faces={faces} pairScore={pairScore} brelanScore={brelanScore} carreScore={carreScore} soleilScore={soleilScore} />}
          {tab === 'pairs' && <TwoPairsView faces={faces} twoPairScore={twoPairScore} />}
          {tab === 'full' && <FullView faces={faces} fullScore={fullScore} />}
        </div>
      </div>
    </div>
  );
}

function SimpleView({ faces, pairScore, brelanScore, carreScore, soleilScore }) {
  const sections = [{ label: 'Paire', fn: pairScore }, { label: 'Brelan', fn: brelanScore }, { label: 'Carré', fn: carreScore }, { label: 'Soleil', fn: soleilScore }];
  return (
    <div className="space-y-4">
      <div>
        <h4 className="font-serif text-amber-500 text-sm uppercase tracking-wider mb-2">Suites</h4>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-stone-950/60 rounded p-2.5 border border-stone-800 text-center">
            <div className="text-xs text-stone-400">Suite basse</div>
            <div className="text-amber-400 font-bold text-lg">30 pts</div>
          </div>
          <div className="bg-stone-950/60 rounded p-2.5 border border-stone-800 text-center">
            <div className="text-xs text-stone-400">Suite haute</div>
            <div className="text-amber-400 font-bold text-lg">45 pts</div>
          </div>
        </div>
      </div>
      {sections.map(s => (
        <div key={s.label}>
          <h4 className="font-serif text-amber-500 text-sm uppercase tracking-wider mb-2">{s.label}</h4>
          <div className="grid grid-cols-3 gap-2">
            {faces.map(f => (
              <div key={f.name} className="bg-stone-950/60 rounded p-2 border border-stone-800 text-center">
                <div className="text-xs text-stone-400">{s.label} de {f.name}</div>
                <div className="text-amber-400 font-bold">{s.fn(f)} pts</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TwoPairsView({ faces, twoPairScore }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr>
            <th className="bg-stone-800 p-2 text-amber-400 font-serif">Hte\Bse</th>
            {faces.map(f => <th key={f.name} className="bg-stone-800 p-2 text-amber-400 font-serif border-l border-stone-700">{f.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {faces.map((high, i) => (
            <tr key={high.name} className={i % 2 === 0 ? 'bg-stone-950/40' : 'bg-stone-900/40'}>
              <td className="p-2 font-bold text-amber-300 font-serif border-t border-stone-800">{high.name}</td>
              {faces.map((low, j) => {
                if (high.name === low.name || j >= i) return <td key={low.name} className="p-2 text-stone-700 border-t border-l border-stone-800 text-center">—</td>;
                return <td key={low.name} className="p-2 text-amber-100 font-bold border-t border-l border-stone-800 text-center">{twoPairScore(high, low)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FullView({ faces, fullScore }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr>
            <th className="bg-stone-800 p-2 text-amber-400 font-serif">Brl\Pre</th>
            {faces.map(f => <th key={f.name} className="bg-stone-800 p-2 text-amber-400 font-serif border-l border-stone-700">{f.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {faces.map((brelan, i) => (
            <tr key={brelan.name} className={i % 2 === 0 ? 'bg-stone-950/40' : 'bg-stone-900/40'}>
              <td className="p-2 font-bold text-amber-300 font-serif border-t border-stone-800">{brelan.name}</td>
              {faces.map((paire) => {
                if (brelan.name === paire.name) return <td key={paire.name} className="p-2 text-stone-700 border-t border-l border-stone-800 text-center">—</td>;
                return <td key={paire.name} className="p-2 text-amber-100 font-bold border-t border-l border-stone-800 text-center">{fullScore(brelan, paire)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// === MODAL RÈGLES ===
function RulesModal({ onClose }) {
  const [tab, setTab] = useState('bases');
  return (
    <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-stone-800 bg-gradient-to-r from-red-950/80 to-stone-900 flex-shrink-0">
          <h3 className="font-serif text-xl text-amber-200 flex items-center gap-2">
            <BookOpen className="text-amber-500" size={20} /> Règles du jeu
          </h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-100"><X size={24} /></button>
        </div>

        {/* Onglets bien visibles */}
        <div className="flex border-b-2 border-amber-700/30 bg-stone-950/80 flex-shrink-0">
          {[
            { key: 'bases', label: 'Bases' },
            { key: 'tour', label: 'Tour' },
            { key: 'strats', label: 'Stratégies' },
            { key: 'hier', label: 'Hiérarchie' },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex-1 py-3 px-2 text-xs sm:text-sm font-serif font-bold transition-all ${tab === t.key ? 'text-amber-300 bg-gradient-to-b from-red-950/60 to-stone-900 border-b-4 border-amber-500 -mb-0.5' : 'text-stone-400 hover:text-amber-200 hover:bg-stone-900/40'}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto flex-1 p-5 text-stone-200 text-sm leading-relaxed">
          {tab === 'bases' && <RulesBases />}
          {tab === 'tour' && <RulesTour />}
          {tab === 'strats' && <RulesStrats />}
          {tab === 'hier' && <RulesHier />}
        </div>
      </div>
    </div>
  );
}

function RulesBases() {
  return (
    <div className="space-y-4">
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">🎲 Le jeu en bref</h4>
        <p>Jeu de bluff et stratégie avec 5 dés et un gobelet. Mélange de poker et de menteur. Bluffez vos adversaires ou démasquez-les !</p>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">🛠️ Matériel</h4>
        <ul className="space-y-1 ml-2">
          <li>• 5 dés à 6 faces : <span className="text-amber-300">9, 10, V, D, R, As</span></li>
          <li>• 1 gobelet ouvert sur le dessus</li>
          <li>• De 2 à 8 joueurs (idéal : 3-6)</li>
        </ul>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">🎯 But</h4>
        <p>Être le <span className="text-amber-300 font-bold">premier à 200 points</span>, via des combinaisons ou en démasquant les bluffs.</p>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">⚖️ Principe</h4>
        <p>Les joueurs jouent à tour de rôle (sens horaire). Le joueur actif lance les dés, en cache une partie dans le gobelet, puis <span className="text-amber-300">annonce une combinaison</span> (vraie ou bluffée).</p>
        <p className="mt-2">Le joueur suivant choisit :</p>
        <div className="mt-2 space-y-2">
          <div className="bg-red-950/40 border border-red-800/40 rounded p-2.5">
            <span className="font-bold text-red-300">PRENDRE</span> — Accepter et faire mieux
          </div>
          <div className="bg-amber-950/40 border border-amber-800/40 rounded p-2.5">
            <span className="font-bold text-amber-300">"TU MENS"</span> — Contester : on révèle le gobelet
          </div>
        </div>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">⚔️ Résolution d'un défi</h4>
        <ul className="space-y-1.5 ml-2">
          <li>• <span className="text-green-400 font-bold">Annonce vraie</span> → l'annonceur marque les points</li>
          <li>• <span className="text-red-400 font-bold">Annonce fausse</span> → le challenger marque les points</li>
        </ul>
        <p className="mt-2 text-stone-400 italic text-xs">Le perdant ouvre le tour suivant.</p>
      </section>
    </div>
  );
}

function RulesTour() {
  return (
    <div className="space-y-4">
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">1️⃣ Premier joueur</h4>
        <p>Lance les 5 dés <span className="text-amber-300">librement</span> : il choisit combien lancer dans le gobelet et combien lancer dehors.</p>
        <ul className="space-y-1 ml-2 mt-2">
          <li>• Minimum <span className="text-amber-300">1 dé lancé dans le gobelet</span></li>
          <li>• <span className="text-amber-300">Un seul lancer</span></li>
          <li>• Annonce une combinaison (vraie ou bluffée)</li>
        </ul>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">2️⃣ Joueurs suivants</h4>
        <p>Tu reçois le jeu dans l'état laissé (X dés cachés dans le gobelet, Y dés dehors visibles). Tu choisis : "TU MENS" ou prendre.</p>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">📜 Si tu prends</h4>
        <p>Tu acceptes l'annonce (<span className="text-amber-300">peu importe la réalité</span>). Tu peux :</p>
        <ul className="space-y-1 ml-2 mt-2">
          <li>• Regarder dans le gobelet (toi seul)</li>
          <li>• Sortir des dés du gobelet (ils deviennent visibles)</li>
          <li>• <span className="text-amber-300">Relancer (un seul lancer)</span> les dés que tu veux, dans le gobelet ou dehors</li>
        </ul>
      </section>
      <section className="bg-red-950/30 border border-red-800/40 rounded-lg p-3">
        <h4 className="font-serif text-red-300 text-base mb-2">⚠️ Règles d'or</h4>
        <ul className="space-y-1.5 ml-2 text-stone-200">
          <li>• <span className="text-amber-300">Au moins 1 dé relancé</span> obligatoire</li>
          <li>• <span className="text-amber-300">Au moins 1 dé dans le gobelet</span> au moment de l'annonce</li>
          <li>• Ne jamais <span className="text-amber-300">casser un jeu caché</span> dans le gobelet sans le sortir d'abord</li>
          <li>• Un dé ne peut entrer dans le gobelet qu'en y étant <span className="text-amber-300">lancé</span> (jamais déposé)</li>
          <li>• Annoncer une combinaison <span className="text-amber-300">strictement supérieure</span></li>
          <li>• Sinon → tu es obligé de <span className="text-amber-300">bluffer</span></li>
        </ul>
      </section>
    </div>
  );
}

function RulesStrats() {
  return (
    <div className="space-y-4">
      <p className="text-stone-400 italic">Trois façons de jouer quand tu prends :</p>
      <section className="bg-stone-950/60 border border-amber-800/30 rounded-lg p-3">
        <h4 className="font-serif text-amber-300 text-base mb-2">🎭 1. Tout cacher</h4>
        <p>Vide le gobelet, relance tout (min 1 dé dans le gobelet).</p>
        <p className="text-xs text-stone-400 italic mt-2">→ Idéal pour bluffer max.</p>
      </section>
      <section className="bg-stone-950/60 border border-amber-800/30 rounded-lg p-3">
        <h4 className="font-serif text-amber-300 text-base mb-2">🔒 2. Conserver le caché</h4>
        <p>Garde le gobelet intact, relance uniquement les dés de dehors.</p>
        <p className="text-xs text-stone-400 italic mt-2">→ Idéal si jeu caché bon.</p>
      </section>
      <section className="bg-stone-950/60 border border-amber-800/30 rounded-lg p-3">
        <h4 className="font-serif text-amber-300 text-base mb-2">🃏 3. Consolider visible</h4>
        <p>Sors certains dés du gobelet pour reconstituer un brelan visible. Relance le reste.</p>
        <p className="text-xs text-stone-400 italic mt-2">→ Idéal pour intimider.</p>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">📖 Exemples</h4>
        <div className="bg-amber-950/20 border-l-2 border-amber-700 rounded p-3 mt-2">
          <p className="text-amber-200 text-xs font-bold mb-1">EX. 1 — Conserver</p>
          <p className="text-xs">Gobelet (10,V,V), dehors (R,V). Tu conserves la paire de V cachée, sors le 10, relances 10+R+V.</p>
        </div>
        <div className="bg-amber-950/20 border-l-2 border-amber-700 rounded p-3 mt-2">
          <p className="text-amber-200 text-xs font-bold mb-1">EX. 2 — Consolider</p>
          <p className="text-xs">Gobelet (9,V,V), dehors (R,V). Tu sors les 2 V, ton brelan est exposé. Tu relances 9+R (min 1 dans le gobelet).</p>
        </div>
        <div className="bg-amber-950/20 border-l-2 border-amber-700 rounded p-3 mt-2">
          <p className="text-amber-200 text-xs font-bold mb-1">EX. 3 — Tout cacher</p>
          <p className="text-xs">Rien d'intéressant. Tu ramasses tout, relances 4 dans le gobelet et 1 dehors. Pur bluff.</p>
        </div>
      </section>
    </div>
  );
}

function RulesHier() {
  return (
    <div className="space-y-4">
      <p className="text-stone-400 italic">Du plus faible au plus fort :</p>
      <ol className="space-y-2">
        {[
          { n: 1, name: 'Paire', desc: '2 dés identiques' },
          { n: 2, name: 'Deux paires', desc: '2 paires différentes' },
          { n: 3, name: 'Brelan', desc: '3 dés identiques' },
          { n: 4, name: 'Suite basse', desc: '9,10,V,D,R' },
          { n: 5, name: 'Suite haute', desc: '10,V,D,R,As' },
          { n: 6, name: 'Full', desc: 'Brelan + Paire' },
          { n: 7, name: 'Carré', desc: '4 dés identiques' },
          { n: 8, name: 'Soleil', desc: '5 dés identiques' },
        ].map(c => (
          <li key={c.n} className="flex items-center gap-3 bg-stone-950/60 border border-stone-800 rounded p-2.5">
            <span className="w-7 h-7 rounded-full bg-red-900 border border-amber-600/50 flex items-center justify-center text-amber-200 font-bold text-sm flex-shrink-0">{c.n}</span>
            <div className="flex-1">
              <span className="font-serif text-amber-200 font-bold">{c.name}</span>
              <span className="text-stone-400 text-xs ml-2">{c.desc}</span>
            </div>
          </li>
        ))}
      </ol>
      <section className="bg-amber-950/20 border border-amber-800/30 rounded p-3 mt-4">
        <h4 className="font-serif text-amber-300 text-base mb-2">Règles d'annonce</h4>
        <ul className="space-y-1.5 text-xs">
          <li>• <span className="text-amber-300">Jamais identique</span> à la précédente</li>
          <li>• Toujours <span className="text-amber-300">strictement supérieur</span></li>
          <li>• Paire de Rois → min paire d'As</li>
          <li>• Suite basse → min suite haute</li>
          <li>• Suite haute → min full</li>
        </ul>
      </section>
      <section>
        <h4 className="font-serif text-amber-400 text-lg mb-2">💯 Points</h4>
        <p className="text-xs mb-2">Seuls les dés de la combinaison comptent. Score = points combi + valeur des faces.</p>
        <p className="text-xs"><span className="text-amber-300">Faces :</span> 9=1, 10=1, V=2, D=2, R=3, As=5</p>
      </section>
    </div>
  );
}

// === MODAUX UTILITAIRES ===
function HistoryModal({ onClose, games, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(null);

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-2xl w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-stone-800 bg-gradient-to-r from-red-950/80 to-stone-900">
          <h3 className="font-serif text-xl text-amber-200 flex items-center gap-2">
            <History className="text-amber-500" size={20} /> Historique
          </h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-100"><X size={24} /></button>
        </div>
        <div className="overflow-y-auto flex-1 p-4">
          {games.length === 0 ? (
            <p className="text-stone-500 text-center py-8">Aucune partie</p>
          ) : (
            <div className="space-y-3">
              {games.map((g) => (
                <div key={g.id} className="bg-stone-950/60 rounded-lg p-3 border border-stone-800">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Trophy className="text-amber-500" size={16} />
                        <span className="font-serif text-amber-200 font-bold">{g.winner}</span>
                      </div>
                      <p className="text-xs text-stone-500 mt-0.5">{g.dateStr}</p>
                    </div>
                    <button onClick={() => setConfirmDelete(g)} className="text-stone-600 hover:text-red-400 p-1"><X size={16} /></button>
                  </div>
                  <div className="space-y-0.5">
                    {[...g.players].sort((a, b) => b.score - a.score).map((p, i) => (
                      <div key={p.id} className="text-xs flex justify-between text-stone-400">
                        <span>{i + 1}. {p.name}</span>
                        <span className="text-stone-300">{p.score} pts</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmDelete && (
        <ConfirmModal
          title="Supprimer cette partie ?"
          message={`La partie gagnée par "${confirmDelete.winner}" (${confirmDelete.dateStr}) sera définitivement supprimée. Cette action est irréversible.`}
          onConfirm={() => {
            onDelete(confirmDelete.id);
            setConfirmDelete(null);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

function PausedModal({ onClose, games, onResume, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(null);

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-3" onClick={onClose}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-2xl w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-stone-800 bg-gradient-to-r from-amber-950/60 to-stone-900">
          <h3 className="font-serif text-xl text-amber-200 flex items-center gap-2">
            <Pause className="text-amber-500" size={20} /> Parties en pause
          </h3>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-100"><X size={24} /></button>
        </div>
        <div className="overflow-y-auto flex-1 p-4">
          {games.length === 0 ? (
            <p className="text-stone-500 text-center py-8">Aucune partie en pause</p>
          ) : (
            <div className="space-y-3">
              {games.map((g) => (
                <div key={g.id} className="bg-stone-950/60 rounded-lg p-3 border border-amber-800/30">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-serif text-amber-200 font-bold truncate">{g.name}</div>
                      <p className="text-xs text-stone-500 mt-0.5">{g.dateStr}</p>
                    </div>
                    <button onClick={() => setConfirmDelete(g)} className="text-stone-600 hover:text-red-400 p-1 ml-2"><X size={16} /></button>
                  </div>
                  <div className="space-y-0.5 mb-3">
                    {[...g.players].sort((a, b) => b.score - a.score).map((p) => (
                      <div key={p.id} className="text-xs flex justify-between text-stone-400">
                        <span>{p.name}</span>
                        <span className="text-stone-300 font-bold">{p.score} pts</span>
                      </div>
                    ))}
                  </div>
                  <button onClick={() => onResume(g)} className="w-full bg-amber-700 hover:bg-amber-600 text-white py-2 rounded text-sm font-bold flex items-center justify-center gap-2 transition-colors">
                    <Play size={14} /> Reprendre
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmDelete && (
        <ConfirmModal
          title="Supprimer cette partie ?"
          message={`La partie "${confirmDelete.name}" sera définitivement supprimée. Cette action est irréversible.`}
          onConfirm={() => {
            onDelete(confirmDelete.id);
            setConfirmDelete(null);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

function PauseDialog({ value, onChange, onConfirm, onCancel }) {
  const handleSubmit = () => {
    if (value && value.trim()) {
      onConfirm();
    }
  };
  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-lg p-5 max-w-sm w-full" onClick={e => e.stopPropagation()}>
        <h3 className="font-serif text-lg text-amber-200 mb-2 flex items-center gap-2">
          <Save size={18} /> Mettre en pause
        </h3>
        <p className="text-stone-400 text-sm mb-3">Donne un nom à cette partie pour la retrouver plus tard.</p>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          placeholder="Nom de la partie"
          maxLength={40}
          autoFocus
          className="w-full bg-stone-950 border border-stone-700 rounded-md px-3 py-2 text-stone-100 mb-4 focus:outline-none focus:border-amber-600"
        />
        <div className="flex gap-2">
          <button onClick={onCancel} className="flex-1 bg-stone-800 hover:bg-stone-700 text-stone-300 py-2.5 rounded transition-colors">Annuler</button>
          <button
            onClick={handleSubmit}
            disabled={!value || !value.trim()}
            className="flex-1 bg-amber-700 hover:bg-amber-600 disabled:bg-stone-700 disabled:cursor-not-allowed text-white py-2.5 rounded transition-colors"
          >
            Sauvegarder
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({ title, message, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-stone-900 border border-amber-700/40 rounded-lg p-5 max-w-sm w-full" onClick={e => e.stopPropagation()}>
        <h3 className="font-serif text-lg text-amber-200 mb-2">{title}</h3>
        <p className="text-stone-400 text-sm mb-5">{message}</p>
        <div className="flex gap-2">
          <button onClick={onCancel} className="flex-1 bg-stone-800 hover:bg-stone-700 text-stone-300 py-2.5 rounded transition-colors">Annuler</button>
          <button onClick={onConfirm} className="flex-1 bg-red-800 hover:bg-red-700 text-white py-2.5 rounded transition-colors">Confirmer</button>
        </div>
      </div>
    </div>
  );
}
