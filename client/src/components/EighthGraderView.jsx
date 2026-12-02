import React, { useState } from 'react';

export default function EighthGraderView({
  room,
  playerId,
  isHost,
  onPrivateAnswer,
  onPeek,
  onCopy,
  onFinalAnswer,
  onNextQuestion,
}) {
  const [answer, setAnswer] = useState('');
  const eg = room.eighthGrader;
  const q = eg.activeQuestion;
  const player = playerId ? room.players[playerId] : null;
  const activeTeam = room.teams[eg.activeTeamId];
  const isHotSeat = eg.activePlayerId === playerId;
  const isTeammate = player?.teamId === eg.activeTeamId && !isHotSeat;
  const teammates = Object.values(room.players).filter(
    (p) => p.teamId === eg.activeTeamId && p.id !== eg.activePlayerId
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!answer.trim()) return;
    if (isHotSeat) {
      onFinalAnswer(answer.trim());
    } else if (isTeammate) {
      onPrivateAnswer(answer.trim());
    }
    setAnswer('');
  };

  return (
    <section className="card" aria-labelledby="eg-heading">
      <h2 id="eg-heading">
        Are You Smarter Than an 8th Grader? (Q{eg.currentIndex + 1}/{eg.totalQuestions})
      </h2>
      <p>
        Active Team: <strong style={{ color: activeTeam?.color }}>{activeTeam?.name}</strong> · Hot Seat:{' '}
        <strong>{eg.activePlayerId ? room.players[eg.activePlayerId]?.nickname : 'TBD'}</strong>
      </p>

      {q && (
        <>
          <p style={{ fontSize: '1.35rem', fontWeight: 700 }}>{q.question}</p>

          {eg.stage === 'answering' && (isHotSeat || isTeammate) && (
            <form onSubmit={handleSubmit}>
              {q.choices?.length > 0 ? (
                <div className="chip-grid" style={{ marginBottom: '0.75rem' }}>
                  {q.choices.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="btn btn-primary"
                      disabled={room.paused}
                      onClick={() => (isHotSeat ? onFinalAnswer(c) : onPrivateAnswer(c))}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <div className="field-group">
                    <label htmlFor="eg-answer-input">
                      {isHotSeat ? 'Final Answer (Hot Seat)' : 'Private Teammate Answer'}
                    </label>
                    <input
                      id="eg-answer-input"
                      type="text"
                      required
                      disabled={room.paused}
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={room.paused}>
                    {isHotSeat ? 'Lock In Final Answer' : 'Submit Private Answer'}
                  </button>
                </>
              )}
            </form>
          )}

          {eg.stage === 'answering' && isHotSeat && (
            <div style={{ marginTop: '1.25rem' }}>
              <h3>Lifelines</h3>
              <p className="field-hint">
                <strong>Peek</strong> reveals one teammate&apos;s private answer. <strong>Copy</strong> locks it in.{' '}
                <strong>Save</strong> rescues your team once automatically if you miss and a teammate was right!
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {teammates.map((tm) => {
                  const sub = eg.privateAnswers[tm.id];
                  const isPeeked = eg.peekedTeammateId === tm.id;
                  return (
                    <div
                      key={tm.id}
                      style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}
                    >
                      <span>
                        {tm.nickname}: {sub?.submitted ? 'Submitted' : 'Waiting...'}
                        {isPeeked && sub?.answer ? ` — "${sub.answer}"` : ''}
                      </span>
                      {sub?.submitted && !isPeeked && (
                        <button type="button" className="btn" onClick={() => onPeek(tm.id)}>
                          Peek
                        </button>
                      )}
                      {sub?.submitted && (
                        <button type="button" className="btn btn-warning" onClick={() => onCopy(tm.id)}>
                          Copy
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {eg.stage === 'reveal' && (
            <div style={{ marginTop: '1rem', padding: '1rem', background: '#0f172a', borderRadius: '0.5rem' }}>
              {eg.activeSubmission && (
                <p>
                  <strong>{eg.activeSubmission.nickname}</strong> answered:{' '}
                  <code>{eg.activeSubmission.answer}</code> —{' '}
                  {eg.activeSubmission.correct ? 'Correct! (+300 pts)' : 'Incorrect'}
                </p>
              )}
              {eg.savedByTeammateId && (
                <p style={{ color: 'var(--success)', fontWeight: 700 }}>
                  SAVE LIFELINE ACTIVATED! Rescued by {room.players[eg.savedByTeammateId]?.nickname} (+300 pts)!
                </p>
              )}
              <p>
                <strong>Official Answer:</strong> {q.answer}
              </p>
              <p className="field-hint">{q.explanation}</p>
              {isHost && eg.currentIndex + 1 < eg.totalQuestions && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onNextQuestion(eg.currentIndex + 1)}
                >
                  Next 8th Grader Question
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
