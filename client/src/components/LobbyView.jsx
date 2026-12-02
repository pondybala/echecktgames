import React, { useEffect, useState } from 'react';

export default function LobbyView({ room, playerId, isHost, onSwitchTeam, onClaimCategories }) {
  const player = playerId ? room.players[playerId] : null;
  const [selectedCats, setSelectedCats] = useState(player?.categories || []);
  const [qrData, setQrData] = useState(null);

  useEffect(() => {
    if (player?.categories) {
      setSelectedCats(player.categories);
    }
  }, [player?.categories?.join(',')]);

  useEffect(() => {
    if (!isHost) return;
    fetch(`/api/qr/${encodeURIComponent(room.roomCode)}?baseUrl=${encodeURIComponent(window.location.origin)}`)
      .then((r) => r.json())
      .then((data) => setQrData(data))
      .catch(() => {});
  }, [isHost, room.roomCode]);

  const toggleCategory = (cat) => {
    setSelectedCats((prev) => {
      if (prev.includes(cat)) {
        return prev.filter((c) => c !== cat);
      }
      if (prev.length >= 2) {
        return [prev[1], cat];
      }
      return [...prev, cat];
    });
  };

  return (
    <section className="card" aria-labelledby="lobby-heading">
      <h2 id="lobby-heading">Lobby — Room {room.roomCode}</h2>

      {isHost && qrData && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center', marginBottom: '1rem' }}>
          <div className="qr-box">
            <img src={qrData.dataUrl} alt={`QR code to join room ${room.roomCode}`} width={200} height={200} />
            <strong>Scan to Join</strong>
            <span>Code: {room.roomCode}</span>
          </div>
          <div>
            <p>
              Players can scan the QR code or visit <code>{qrData.joinUrl}</code>.
            </p>
            <p>
              Connected players: <strong>{Object.keys(room.players).length}</strong>
            </p>
          </div>
        </div>
      )}

      {!isHost && player && (
        <>
          <div style={{ marginBottom: '1.25rem' }}>
            <h3>1. Your Team ({room.teams[player.teamId]?.name})</h3>
            <p className="field-hint">You were auto-balanced, or pick another team below:</p>
            <div className="chip-grid" role="group" aria-label="Choose team">
              {room.teamOrder.map((tid) => {
                const t = room.teams[tid];
                const count = Object.values(room.players).filter((p) => p.teamId === tid).length;
                return (
                  <button
                    key={tid}
                    type="button"
                    className="chip-btn"
                    aria-pressed={player.teamId === tid}
                    onClick={() => onSwitchTeam(tid)}
                  >
                    {t.name} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3>2. Claim 1–2 Categories</h3>
            <p className="field-hint">
              When your team picks a Jeopardy tile in your claimed category, you answer first!
            </p>
            <div className="chip-grid" role="group" aria-label="Claim categories">
              {room.categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="chip-btn"
                  aria-pressed={selectedCats.includes(cat)}
                  onClick={() => toggleCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div style={{ marginTop: '0.85rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedCats.length < 1}
                onClick={() => onClaimCategories(selectedCats)}
              >
                Save Categories ({selectedCats.length}/2)
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
