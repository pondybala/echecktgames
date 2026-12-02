import React, { useState } from 'react';

export default function MiniGameView({ room, playerId, isHost, onSubmitMiniGame, onEndMiniGame }) {
  const [inputs, setInputs] = useState({});
  const [feedback, setFeedback] = useState({});
  const { activeType, state } = room.minigame;

  if (!state) return null;

  const items = state.prompts || state.puzzles || [];

  const handleSubmit = (e, itemId) => {
    e.preventDefault();
    const val = (inputs[itemId] || '').trim();
    if (!val) return;
    const payload =
      activeType === 'math_sprint'
        ? { promptId: itemId, answer: val }
        : { puzzleId: itemId, answer: val };

    onSubmitMiniGame(payload, (res) => {
      if (!res?.ok) return;
      if (res.correct) {
        setFeedback((prev) => ({
          ...prev,
          [itemId]: { ok: true, text: activeType === 'math_sprint' ? 'Correct! (+40 pts)' : 'Solved! (+75 pts)' },
        }));
      } else {
        setFeedback((prev) => ({
          ...prev,
          [itemId]: {
            ok: false,
            text: activeType === 'math_sprint' ? 'Incorrect' : 'Not quite — try again!',
          },
        }));
      }
    });
    setInputs((prev) => ({ ...prev, [itemId]: '' }));
  };

  return (
    <section className="card" aria-labelledby="mg-heading">
      <h2 id="mg-heading">
        Mini-Game:{' '}
        {activeType === 'math_sprint'
          ? 'Math Sprint'
          : activeType === 'anagram'
          ? 'Anagram Round'
          : 'Emoji Guess'}
      </h2>

      {state.stage === 'playing' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {items.map((item) => {
            const mathEntry = playerId ? state.answersByPlayer?.[playerId]?.[item.id] : null;
            const isSolved = playerId ? Boolean(state.solvedByPlayer?.[playerId]?.[item.id]) : false;
            const isLocked = Boolean(mathEntry) || isSolved;
            const itemFeedback = feedback[item.id];

            return (
              <form
                key={item.id}
                onSubmit={(e) => handleSubmit(e, item.id)}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  alignItems: 'center',
                  padding: '0.65rem',
                  background: '#0f172a',
                  borderRadius: '0.5rem',
                }}
              >
                <label htmlFor={`mg-${item.id}`} style={{ minWidth: '180px', fontWeight: 700 }}>
                  {item.prompt || item.scrambled || item.emojis}
                  {item.hint ? ` (${item.hint})` : ''}
                </label>
                {!isHost && !isLocked && (
                  <>
                    <input
                      id={`mg-${item.id}`}
                      type="text"
                      style={{ flex: 1, minWidth: '140px' }}
                      disabled={room.paused}
                      value={inputs[item.id] || ''}
                      onChange={(e) => setInputs((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    />
                    <button type="submit" className="btn btn-primary" disabled={room.paused}>
                      Submit
                    </button>
                  </>
                )}
                {!isHost && isLocked && (
                  <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                    {mathEntry
                      ? `Submitted: ${mathEntry.answer} (${mathEntry.correct ? 'Correct! +40 pts' : 'Incorrect'})`
                      : 'Solved! (+75 pts)'}
                  </span>
                )}
                {!isHost && !isLocked && itemFeedback && (
                  <span
                    role="status"
                    style={{
                      color: itemFeedback.ok ? 'var(--success)' : '#fca5a5',
                      fontWeight: 600,
                      width: '100%',
                    }}
                  >
                    {itemFeedback.text}
                  </span>
                )}
              </form>
            );
          })}
          {isHost && (
            <button type="button" className="btn btn-danger" onClick={onEndMiniGame}>
              End Mini-Game &amp; Reveal Solutions
            </button>
          )}
        </div>
      )}

      {state.stage === 'ended' && state.solutions && (
        <div>
          <h3>Solutions</h3>
          <ul>
            {state.solutions.map((s) => (
              <li key={s.id}>
                <strong>{s.prompt || s.scrambled || s.emojis}</strong> → {s.answer}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
