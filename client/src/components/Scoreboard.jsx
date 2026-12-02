import React from 'react';

export default function Scoreboard({ room, playerId }) {
  const playersList = Object.values(room.players);

  return (
    <aside className="card" aria-labelledby="scoreboard-heading">
      <h2 id="scoreboard-heading">Scoreboard</h2>
      <ul className="team-list">
        {room.teamOrder.map((tid) => {
          const team = room.teams[tid];
          const members = playersList.filter((p) => p.teamId === tid);
          return (
            <li key={tid} className="team-card" style={{ borderLeftColor: team.color }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{team.name}</strong>
                <span style={{ fontSize: '1.25rem', fontWeight: 800 }}>{team.score} pts</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.35rem' }}>
                {team.participationBonusAwarded && (
                  <span className="badge">Participation +{room.participationBonus}</span>
                )}
                {team.saveUsed && <span className="badge">Save Used</span>}
              </div>
              {members.length > 0 && (
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', fontSize: '0.88rem' }}>
                  {members.map((m) => (
                    <li key={m.id}>
                      {m.nickname}
                      {m.id === playerId ? ' (You)' : ''} — {m.pointsEarned}/{room.maxPointsPerPlayer} pts
                      {!m.connected ? ' [offline]' : ''}
                      {m.categories.length > 0 ? ` · ${m.categories.join(', ')}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      {room.eventLog.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <h3>Recent Activity</h3>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {room.eventLog.slice(0, 6).map((item) => (
              <li key={item.id}>{item.message}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
