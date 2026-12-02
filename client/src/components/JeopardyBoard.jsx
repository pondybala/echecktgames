import React, { useState } from 'react';

export default function JeopardyBoard({
  room,
  playerId,
  isHost,
  onPickTile,
  onSubmitAnswer,
  onNextTurn,
}) {
  const [answer, setAnswer] = useState('');
  const jp = room.jeopardy;
  const player = playerId ? room.players[playerId] : null;
  const pickingTeam = room.teams[jp.pickingTeamId];
  const isMyTeamPicking = player?.teamId === jp.pickingTeamId;
  const isOwner = jp.assignedOwnerId === playerId;
  const canSteal = jp.stage === 'steal' && isMyTeamPicking && !isOwner;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!answer.trim()) return;
    onSubmitAnswer(answer.trim());
    setAnswer('');
  };

  const handleEnter = (e) => {
    if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
      e.preventDefault();
    }
  };

  if (jp.stage === 'pick') {
    const colCount = Math.max(1, jp.categories.length);
    return (
      <section className="card" aria-labelledby="jeopardy-heading">
        <h2 id="jeopardy-heading">Jeopardy Board</h2>
        <p>
          Current Turn: <strong style={{ color: pickingTeam?.color }}>{pickingTeam?.name}</strong>
          {isMyTeamPicking ? ' — Pick a tile!' : ''}
        </p>

        <div
          className="jeopardy-grid"
          style={{ gridTemplateColumns: `repeat(${colCount}, minmax(110px, 1fr))` }}
          role="grid"
          aria-label="Jeopardy categories and point tiers"
        >
          {jp.categories.map((cat) => (
            <div key={cat} className="jeopardy-col-header" role="columnheader">
              {cat}
            </div>
          ))}
          {[6, 7, 8].map((tier) =>
            jp.categories.map((cat) => {
              const tile = Object.values(jp.tiles).find(
                (t) => t.subject === cat && t.grade_tier === tier
              );
              if (!tile) {
                return <div key={`${cat}-${tier}`} className="jeopardy-tile" aria-hidden="true" />;
              }
              const canClick = !tile.used && !room.paused && (isHost || isMyTeamPicking);
              return (
                <button
                  key={tile.id}
                  type="button"
                  className="jeopardy-tile"
                  disabled={!canClick}
                  aria-label={`${cat} Grade ${tier} for ${tile.points} points${tile.used ? ' (used)' : ''}`}
                  onClick={() => onPickTile(tile.id)}
                >
                  {tile.used ? '—' : `${tile.points}`}
                </button>
              );
            })
          )}
        </div>
      </section>
    );
  }

  const q = jp.activeQuestion;
  const ownerName = jp.assignedOwnerId ? room.players[jp.assignedOwnerId]?.nickname : 'Team';

  return (
    <section className="card" aria-labelledby="jeopardy-q-heading">
      <h2 id="jeopardy-q-heading">
        {q?.subject} — {q?.points} pts (Grade {q?.grade_tier})
      </h2>
      <p className="field-hint">
        Topic: {q?.topic} · Standard: {q?.standard_ref} · Category Owner: <strong>{ownerName}</strong>
      </p>

      <p style={{ fontSize: '1.35rem', fontWeight: 700 }}>{q?.question}</p>

      {jp.stage === 'steal' && (
        <p className="banner-paused" role="status">
          Steal Window Open! A teammate on {pickingTeam?.name} can steal for{' '}
          {Math.floor((q?.points || 100) / 2)} pts!
        </p>
      )}

      {jp.stage !== 'reveal' && ((jp.stage === 'owner_answer' && isOwner) || canSteal) && (
        <form onSubmit={handleSubmit} style={{ marginTop: '1rem' }}>
          {q?.choices?.length > 0 ? (
            <div className="chip-grid" style={{ marginBottom: '0.75rem' }}>
              {q.choices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  className="btn btn-primary"
                  disabled={room.paused}
                  onClick={() => onSubmitAnswer(choice)}
                >
                  {choice}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="field-group">
                <label htmlFor="jp-answer-input">Your Answer</label>
                <input
                  id="jp-answer-input"
                  type="text"
                  required
                  disabled={room.paused}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={handleEnter}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={room.paused}>
                Submit Answer
              </button>
            </>
          )}
        </form>
      )}

      {jp.stage === 'reveal' && (
        <div style={{ marginTop: '1rem', padding: '1rem', background: '#0f172a', borderRadius: '0.5rem' }}>
          {jp.lastSubmission && (
            <p>
              <strong>{jp.lastSubmission.nickname}</strong> answered:{' '}
              <code>{jp.lastSubmission.answer}</code> —{' '}
              {jp.lastSubmission.correct ? 'Correct!' : 'Incorrect'}
            </p>
          )}
          <p>
            <strong>Official Answer:</strong> {q?.answer}
          </p>
          <p className="field-hint">{q?.explanation}</p>
          {isHost ? (
            <button type="button" className="btn btn-primary" onClick={onNextTurn}>
              Back to Board
            </button>
          ) : (
            <p className="field-hint">Waiting for the Host to return to the board...</p>
          )}
        </div>
      )}
    </section>
  );
}
