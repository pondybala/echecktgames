import React, { useState } from 'react';

export default function JoinScreen({
  initialRoomCode,
  initialMode = 'player',
  onJoinPlayer,
  onCreateHostRoom,
  error,
}) {
  const mode = initialRoomCode ? 'player' : initialMode;
  const [roomCode, setRoomCode] = useState(initialRoomCode || '');
  const [nickname, setNickname] = useState('');
  const [teamCount, setTeamCount] = useState(4);
  const [untimed, setUntimed] = useState(false);

  const handlePlayerSubmit = (e) => {
    e.preventDefault();
    onJoinPlayer({ roomCode: roomCode.trim().toUpperCase(), nickname: nickname.trim() });
  };

  const handleEnterKey = (e) => {
    if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    }
  };

  if (mode === 'host') {
    return (
      <div className="layout-grid">
        <section className="card" aria-labelledby="host-heading">
          <h2 id="host-heading">Host a Live Event (Projector)</h2>
          <p>Create a room for 20–25 players across 4–5 teams.</p>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <div className="field-group">
            <label htmlFor="host-team-count">Number of Teams</label>
            <select
              id="host-team-count"
              value={teamCount}
              onChange={(e) => setTeamCount(Number(e.target.value))}
            >
              <option value={4}>4 Teams</option>
              <option value={5}>5 Teams</option>
            </select>
          </div>

          <div className="field-group">
            <label>
              <input
                type="checkbox"
                checked={untimed}
                onChange={(e) => setUntimed(e.target.checked)}
              />{' '}
              Start in Untimed Mode (Accessibility)
            </label>
          </div>

          <button
            type="button"
            className="btn btn-success"
            onClick={() => onCreateHostRoom({ teamCount, untimed })}
          >
            Create Host Room
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="layout-grid">
      <section className="card" aria-labelledby="join-heading">
        <h2 id="join-heading">Join a Trivia Room</h2>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <form onSubmit={handlePlayerSubmit}>
          <div className="field-group">
            <label htmlFor="join-room-code">Room Code</label>
            <span id="join-room-hint" className="field-hint">
              4-letter code shown on the host projector screen.
            </span>
            <input
              id="join-room-code"
              type="text"
              required
              maxLength={6}
              value={roomCode}
              aria-describedby="join-room-hint"
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              onKeyDown={handleEnterKey}
            />
          </div>

          <div className="field-group">
            <label htmlFor="join-nickname">Your Nickname</label>
            <span id="join-nickname-hint" className="field-hint">
              Visible to your team and on the scoreboard.
            </span>
            <input
              id="join-nickname"
              type="text"
              required
              maxLength={24}
              autoComplete="nickname"
              value={nickname}
              aria-describedby="join-nickname-hint"
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={handleEnterKey}
            />
          </div>

          <button type="submit" className="btn btn-primary">
            Join Game
          </button>
        </form>
      </section>
    </div>
  );
}
