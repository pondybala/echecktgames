import React, { useEffect, useState } from 'react';

export default function HostAdminPanel({ room, onAdminAction, onStartPhase }) {
  const [adjustTeamId, setAdjustTeamId] = useState(room.teamOrder[0] || 'team-1');
  const [adjustDelta, setAdjustDelta] = useState(100);
  const [adjustReason, setAdjustReason] = useState('');
  const [qrData, setQrData] = useState(null);

  useEffect(() => {
    fetch(`/api/qr/${encodeURIComponent(room.roomCode)}?baseUrl=${encodeURIComponent(window.location.origin)}`)
      .then((r) => r.json())
      .then((data) => setQrData(data))
      .catch(() => {});
  }, [room.roomCode]);

  const handleAdjust = (e) => {
    e.preventDefault();
    onAdminAction('adjust_points', {
      teamId: adjustTeamId,
      delta: Number(adjustDelta),
      reason: adjustReason.trim(),
    });
    setAdjustReason('');
  };

  return (
    <section className="card" aria-labelledby="admin-heading" style={{ marginTop: '1rem' }}>
      <h2 id="admin-heading">Host Admin Panel</h2>

      {room.phase !== 'lobby' && qrData && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '1rem',
            alignItems: 'center',
            marginBottom: '1rem',
            padding: '0.75rem',
            background: '#0f172a',
            borderRadius: '0.5rem',
          }}
        >
          <div className="qr-box" style={{ maxWidth: '150px', padding: '0.5rem' }}>
            <img src={qrData.dataUrl} alt={`QR code to join room ${room.roomCode}`} width={120} height={120} />
            <strong style={{ fontSize: '0.85rem' }}>Code: {room.roomCode}</strong>
          </div>
          <div>
            <strong>Late Joiners: Scan QR Code</strong>
            <p className="field-hint" style={{ margin: '0.25rem 0 0' }}>
              Room Code: <strong>{room.roomCode}</strong> · <code>{qrData.joinUrl}</code>
            </p>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        <button type="button" className="btn btn-warning" onClick={() => onAdminAction('toggle_pause')}>
          {room.paused ? 'Resume Game' : 'Pause Game'}
        </button>
        <button type="button" className="btn" onClick={() => onAdminAction('toggle_untimed')}>
          {room.untimed ? 'Switch to Timed' : 'Switch to Untimed'}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onAdminAction('reveal')}>
          Reveal Answer
        </button>
        <button type="button" className="btn" onClick={() => onAdminAction('skip')}>
          Skip Turn
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={!room.canUndo}
          onClick={() => onAdminAction('undo')}
        >
          Undo Last
        </button>
      </div>

      <h3>Round Controls</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        <button type="button" className="btn btn-primary" onClick={() => onStartPhase('jeopardy')}>
          Jeopardy Board
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onStartPhase('eighth_grader', { index: 0 })}>
          8th Grader Round
        </button>
        <button type="button" className="btn btn-success" onClick={() => onStartPhase('minigame', { type: 'math_sprint' })}>
          Math Sprint
        </button>
        <button type="button" className="btn btn-success" onClick={() => onStartPhase('minigame', { type: 'anagram' })}>
          Anagram
        </button>
        <button type="button" className="btn btn-success" onClick={() => onStartPhase('minigame', { type: 'emoji_guess' })}>
          Emoji Guess
        </button>
        <button type="button" className="btn btn-danger" onClick={() => onAdminAction('finish_game')}>
          End Event
        </button>
      </div>

      <h3>Manual Point Adjustment</h3>
      <form onSubmit={handleAdjust} style={{ display: 'grid', gap: '0.5rem' }}>
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label htmlFor="admin-team">Team</label>
          <select id="admin-team" value={adjustTeamId} onChange={(e) => setAdjustTeamId(e.target.value)}>
            {room.teamOrder.map((tid) => (
              <option key={tid} value={tid}>
                {room.teams[tid].name}
              </option>
            ))}
          </select>
        </div>
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label htmlFor="admin-delta">Points (+/-)</label>
          <input
            id="admin-delta"
            type="number"
            value={adjustDelta}
            onChange={(e) => setAdjustDelta(Number(e.target.value))}
          />
        </div>
        <div className="field-group" style={{ marginBottom: 0 }}>
          <label htmlFor="admin-reason">Reason (optional)</label>
          <input
            id="admin-reason"
            type="text"
            value={adjustReason}
            onChange={(e) => setAdjustReason(e.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Apply Point Adjustment
        </button>
      </form>
    </section>
  );
}
