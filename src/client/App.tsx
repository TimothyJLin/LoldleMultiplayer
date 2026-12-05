import { useEffect, useRef } from 'react';
import { DraftView } from './components/DraftView.js';
import { LandingView } from './components/LandingView.js';
import { LobbyView } from './components/LobbyView.js';
import { PartyBar } from './components/PartyBar.js';
import { PodiumView } from './components/PodiumView.js';
import { RevealView } from './components/RevealView.js';
import { TournamentView } from './components/TournamentView.js';
import { useGameSession } from './hooks/useGameSession.js';
import { useSound } from './hooks/useSound.js';

export function App() {
  const session = useGameSession();
  const sound = useSound();
  const prevPhaseRef = useRef<string | undefined>(undefined);
  const prevEmoteCountRef = useRef<number>(0);

  const { state, mode } = session;

  // Trigger audio cues on key state transitions
  useEffect(() => {
    if (!state) return;
    if (prevPhaseRef.current !== state.phase) {
      if (state.phase === 'draft') sound.playTurnStart();
      if (state.phase === 'reveal') sound.playLockIn();
      if (state.phase === 'podium') sound.playVictory();
      prevPhaseRef.current = state.phase;
    }
  }, [state, sound]);

  useEffect(() => {
    if (session.emotes.length > prevEmoteCountRef.current) {
      sound.playEmote();
    }
    prevEmoteCountRef.current = session.emotes.length;
  }, [session.emotes.length, sound]);

  if (!state || mode === 'none') {
    return (
      <LandingView
        error={session.error}
        onCreateRoom={session.createRoom}
        onJoinRoom={session.joinRoom}
        onStartHotseat={session.startHotseat}
      />
    );
  }

  const isHotseat = mode === 'hotseat';

  return (
    <div className="min-h-screen flex flex-col">
      <PartyBar
        state={state}
        myPlayerId={session.myPlayerId}
        muted={sound.muted}
        emotes={session.emotes}
        onToggleMute={sound.toggleMute}
        onSendEmote={session.sendEmote}
        onSendChat={session.sendChat}
        onLeave={session.leaveRoom}
      />

      <main className="flex-1 pb-10">
        {state.phase === 'lobby' && (
          <LobbyView
            state={state}
            myPlayerId={session.myPlayerId}
            isHotseat={isHotseat}
            error={session.error}
            onAddBot={session.addBot}
            onRemovePlayer={session.removePlayer}
            onRenameSelf={session.renameSelf}
            onUpdateSettings={session.updateSettings}
            onStartGame={session.startGame}
          />
        )}

        {state.phase === 'draft' && (
          <DraftView
            state={state}
            myPlayerId={session.myPlayerId}
            passBannerPlayer={session.passBannerPlayer}
            onDismissPassBanner={session.dismissPassBanner}
            onPickPlayer={(teamId, role) => {
              sound.playLockIn();
              session.pickPlayer(teamId, role);
            }}
            onReroll={() => {
              sound.playReroll();
              session.rerollOffer();
            }}
          />
        )}

        {state.phase === 'reveal' && (
          <RevealView
            state={state}
            myPlayerId={session.myPlayerId}
            isHotseat={isHotseat}
            onContinue={session.continueToTournament}
          />
        )}

        {state.phase === 'tournament' && (
          <TournamentView
            state={state}
            myPlayerId={session.myPlayerId}
            isHotseat={isHotseat}
            onAdvance={(action) => {
              sound.playGameWin();
              session.advanceTournament(action);
            }}
          />
        )}

        {state.phase === 'podium' && (
          <PodiumView
            state={state}
            myPlayerId={session.myPlayerId}
            isHotseat={isHotseat}
            onRematch={session.rematch}
          />
        )}
      </main>
    </div>
  );
}

export default App;
