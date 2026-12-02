import React, { useEffect, useState } from 'react';
import { clearSession, getSavedSession, saveSession, socket } from './socket.js';
import JoinScreen from './components/JoinScreen.jsx';
import LobbyView from './components/LobbyView.jsx';
import JeopardyBoard from './components/JeopardyBoard.jsx';
import EighthGraderView from './components/EighthGraderView.jsx';
import MiniGameView from './components/MiniGameView.jsx';
import HostAdminPanel from './components/HostAdminPanel.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import InstructionsPage from './components/InstructionsPage.jsx';

const LARGE_TEXT_KEY = 'echecktgames_large_text';

export default function App() {
  const [room, setRoom] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [showInstructions, setShowInstructions] = useState(false);
  const [largeText, setLargeText] = useState(() => localStorage.getItem(LARGE_TEXT_KEY) === 'true');

  const urlParams = new URLSearchParams(window.location.search);
  const initialRoomCode = urlParams.get('room') || '';
  const initialMode = window.location.pathname.startsWith('/host') ? 'host' : 'player';

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
    localStorage.setItem(LARGE_TEXT_KEY, String(largeText));
  }, [largeText]);

  useEffect(() => {
    const onRoomState = (nextState) => {
      setRoom(nextState);
      if (nextState.eventLog?.[0]?.message) {
        setAnnouncement(nextState.eventLog[0].message);
      }
    };

    const onConnect = () => {
      const saved = getSavedSession();
      if (!saved) return;
      if (saved.isHost && saved.roomCode) {
        socket.emit('host:reconnect_room', { roomCode: saved.roomCode }, (res) => {
          if (res?.ok) {
            setIsHost(true);
            setRoom(res.state);
          }
        });
      } else if (saved.playerId && saved.roomCode) {
        socket.emit(
          'player:join',
          {
            roomCode: saved.roomCode,
            nickname: saved.nickname,
            playerId: saved.playerId,
          },
          (res) => {
            if (res?.ok) {
              setPlayerId(res.playerId);
              setIsHost(false);
            }
          }
        );
      }
    };

    socket.on('room:state', onRoomState);
    socket.on('connect', onConnect);
    if (socket.connected) onConnect();

    return () => {
      socket.off('room:state', onRoomState);
      socket.off('connect', onConnect);
    };
  }, []);

  const handleJoinPlayer = ({ roomCode, nickname }) => {
    setError('');
    const saved = getSavedSession();
    const reuseId = saved && !saved.isHost && saved.roomCode === roomCode ? saved.playerId : undefined;
    socket.emit('player:join', { roomCode, nickname, playerId: reuseId }, (res) => {
      if (!res?.ok) {
        setError(res?.error || 'Could not join room');
        return;
      }
      setPlayerId(res.playerId);
      setIsHost(false);
      saveSession({ isHost: false, roomCode: res.roomCode, playerId: res.playerId, nickname });
    });
  };

  const handleCreateHostRoom = ({ teamCount, untimed }) => {
    setError('');
    socket.emit('host:create_room', { teamCount, untimed }, (res) => {
      if (!res?.ok) {
        setError(res?.error || 'Could not create room');
        return;
      }
      setIsHost(true);
      setPlayerId(null);
      setRoom(res.state);
      saveSession({ isHost: true, roomCode: res.roomCode });
    });
  };

  const handleLeave = () => {
    clearSession(isHost);
    setRoom(null);
    setPlayerId(null);
    setIsHost(false);
    setError('');
  };

  const emitWithAck = (event, payload) => {
    setError('');
    socket.emit(event, payload, (res) => {
      if (res && res.ok === false && res.error) {
        setError(res.error);
      }
    });
  };

  const handleStartPhase = (phase, extra = {}) => {
    if (phase === 'jeopardy') emitWithAck('jeopardy:start', {});
    if (phase === 'eighth_grader') emitWithAck('eighth:start', { index: extra.index || 0 });
    if (phase === 'minigame') emitWithAck('minigame:start', { type: extra.type });
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="app-header">
        <h1 id="page-title" tabIndex={-1}>
          Team Trivia Live {room ? `· Room ${room.roomCode}` : ''}
        </h1>
        <div className="header-controls">
          <button
            type="button"
            className="btn"
            aria-pressed={showInstructions}
            onClick={() => setShowInstructions((v) => !v)}
          >
            {showInstructions ? 'Back to Game' : 'Instructions'}
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={largeText}
            onClick={() => setLargeText((v) => !v)}
          >
            Large Text: {largeText ? 'On' : 'Off'}
          </button>
          {room && (
            <button type="button" className="btn btn-danger" onClick={handleLeave}>
              Leave Room
            </button>
          )}
        </div>
      </header>

      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {showInstructions ? (
        <InstructionsPage
          defaultTab={isHost || initialMode === 'host' ? 'host' : 'player'}
          allowHostGuide={isHost || initialMode === 'host'}
          onClose={() => setShowInstructions(false)}
        />
      ) : !room ? (
        <main id="main-content">
          <JoinScreen
            initialRoomCode={initialRoomCode}
            initialMode={initialMode}
            onJoinPlayer={handleJoinPlayer}
            onCreateHostRoom={handleCreateHostRoom}
            error={error}
          />
        </main>
      ) : (
        <div className="layout-grid with-sidebar">
          <main id="main-content">
            {room.paused && (
              <div className="banner-paused" role="status">
                Game is paused by the Host. Submissions are locked.
              </div>
            )}
            {room.untimed && (
              <p className="field-hint" style={{ marginTop: 0 }}>
                Untimed Accessibility Mode is active.
              </p>
            )}
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}

            {room.phase === 'lobby' && (
              <LobbyView
                room={room}
                playerId={playerId}
                isHost={isHost}
                onSwitchTeam={(teamId) => emitWithAck('player:switch_team', { teamId })}
                onClaimCategories={(categories) => emitWithAck('player:claim_categories', { categories })}
              />
            )}

            {room.phase === 'jeopardy' && (
              <JeopardyBoard
                room={room}
                playerId={playerId}
                isHost={isHost}
                onPickTile={(tileId) => emitWithAck('jeopardy:pick_tile', { tileId })}
                onSubmitAnswer={(answer) => emitWithAck('jeopardy:submit_answer', { answer })}
                onNextTurn={() => emitWithAck('jeopardy:next_turn', {})}
              />
            )}

            {room.phase === 'eighth_grader' && (
              <EighthGraderView
                room={room}
                playerId={playerId}
                isHost={isHost}
                onPrivateAnswer={(answer) => emitWithAck('eighth:private_answer', { answer })}
                onPeek={(teammateId) => emitWithAck('eighth:peek', { teammateId })}
                onCopy={(teammateId) => emitWithAck('eighth:copy', { teammateId })}
                onFinalAnswer={(answer) => emitWithAck('eighth:final_answer', { answer })}
                onNextQuestion={(index) => emitWithAck('eighth:start', { index })}
              />
            )}

            {room.phase === 'minigame' && (
              <MiniGameView
                room={room}
                playerId={playerId}
                isHost={isHost}
                onSubmitMiniGame={(payload, cb) =>
                  socket.emit('minigame:answer', payload, (res) => {
                    if (res && res.ok === false && res.error) setError(res.error);
                    cb?.(res);
                  })
                }
                onEndMiniGame={() => emitWithAck('minigame:end', {})}
              />
            )}

            {room.phase === 'finished' && (
              <section className="card" aria-labelledby="finished-heading">
                <h2 id="finished-heading">Event Complete!</h2>
                <p>Thanks for playing! Check the final standings on the scoreboard.</p>
              </section>
            )}

            {isHost && (
              <HostAdminPanel
                room={room}
                onAdminAction={(action, payload) => emitWithAck('host:admin', { action, payload })}
                onStartPhase={handleStartPhase}
              />
            )}
          </main>

          <Scoreboard room={room} playerId={playerId} />
        </div>
      )}
    </div>
  );
}
