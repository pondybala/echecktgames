import React, { useState } from 'react';

export default function InstructionsPage({ defaultTab = 'player', allowHostGuide = false, onClose }) {
  const [tab, setTab] = useState(allowHostGuide ? defaultTab : 'player');

  return (
    <main id="main-content" className="layout-grid">
      <section className="card" aria-labelledby="instructions-heading">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <h2 id="instructions-heading" style={{ margin: 0 }}>
            Game Instructions
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {allowHostGuide && (
              <>
                <button
                  type="button"
                  className="btn"
                  aria-pressed={tab === 'player'}
                  onClick={() => setTab('player')}
                >
                  Player Guide
                </button>
                <button
                  type="button"
                  className="btn"
                  aria-pressed={tab === 'host'}
                  onClick={() => setTab('host')}
                >
                  Host Guide
                </button>
              </>
            )}
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Back to Game
            </button>
          </div>
        </div>

        {tab === 'player' ? (
          <div>
            <h3>How to Play (Players)</h3>
            <ol>
              <li>
                <strong>Join the Room:</strong> Scan the QR code on the projector or enter the 4-letter{' '}
                <strong>Room Code</strong> and your <strong>Nickname</strong>. If your phone disconnects or
                refreshes, your session is automatically restored.
              </li>
              <li>
                <strong>Team &amp; Category Sign-Up (Lobby):</strong> You are auto-balanced onto a team, or you
                can switch teams in the lobby. Claim <strong>1–2 categories</strong> (such as <code>math</code>{' '}
                or <code>science</code>).
              </li>
              <li>
                <strong>Jeopardy Board:</strong> Teams take turns picking a tile (Grade 6 = 100 pts, Grade 7 =
                200 pts, Grade 8 = 300 pts).
                <ul>
                  <li>
                    The team&apos;s <strong>Category Owner</strong> answers first for full points.
                  </li>
                  <li>
                    If the owner misses, a <strong>teammate</strong> can <strong>Steal</strong> for half
                    points!
                  </li>
                </ul>
              </li>
              <li>
                <strong>Are You Smarter Than an 8th Grader?:</strong> One player is in the hot seat while
                teammates submit private answers. The hot-seat player has 3 lifelines:
                <ul>
                  <li>
                    <strong>Peek:</strong> Reveal one teammate&apos;s private answer.
                  </li>
                  <li>
                    <strong>Copy:</strong> Lock in a teammate&apos;s answer as your final answer.
                  </li>
                  <li>
                    <strong>Save:</strong> One automatic rescue per team if you miss and a teammate got it
                    right.
                  </li>
                </ul>
              </li>
              <li>
                <strong>Specialist Mini-Games:</strong> Everyone plays together in rapid-fire{' '}
                <strong>Math Sprint</strong>, <strong>Anagram</strong>, and <strong>Emoji Guess</strong>{' '}
                rounds.
              </li>
              <li>
                <strong>Scoring &amp; Bonuses:</strong> Each player has a per-player point cap (600 pts
                default) so everyone gets a chance to contribute. When <em>every</em> member of a team answers
                at least once, the team earns a <strong>Participation Bonus</strong> (+200 pts)!
              </li>
              <li>
                <strong>Accessibility:</strong> Use the <strong>Large Text</strong> button in the top bar at
                any time. All inputs work with keyboard navigation and <kbd>Enter</kbd> / <kbd>Tab</kbd>.
              </li>
            </ol>
          </div>
        ) : (
          <div>
            <h3>How to Run the Event (Host)</h3>
            <ol>
              <li>
                <strong>Create the Room:</strong> On the projector laptop, choose <strong>4 or 5 Teams</strong>{' '}
                and optionally enable <strong>Untimed Mode</strong>, then click{' '}
                <strong>Create Host Room</strong>.
              </li>
              <li>
                <strong>Display the QR Code:</strong> Keep the Lobby screen on the projector so players can
                scan the QR code or type the 4-letter Room Code. Watch the Scoreboard sidebar to confirm
                everyone has joined and claimed categories.
              </li>
              <li>
                <strong>Run the Rounds:</strong> Use the <strong>Host Admin Panel</strong> below the board to
                start or switch between:
                <ul>
                  <li>
                    <strong>Jeopardy Board:</strong> Alternating team tile picks, owner answer, teammate steal,
                    then click <strong>Back to Board</strong> after reveal.
                  </li>
                  <li>
                    <strong>8th Grader Round:</strong> Click <strong>Next 8th Grader Question</strong> after
                    each reveal to rotate through teams.
                  </li>
                  <li>
                    <strong>Mini-Games:</strong> Launch <strong>Math Sprint</strong>, <strong>Anagram</strong>,
                    or <strong>Emoji Guess</strong>, then click <strong>End Mini-Game &amp; Reveal Solutions</strong>{' '}
                    when ready.
                  </li>
                </ul>
              </li>
              <li>
                <strong>Live Moderation Controls:</strong>
                <ul>
                  <li>
                    <strong>Pause / Resume:</strong> Freezes submissions during announcements or breaks.
                  </li>
                  <li>
                    <strong>Switch to Untimed / Timed:</strong> Toggle timers on the fly.
                  </li>
                  <li>
                    <strong>Reveal Answer / Skip Turn:</strong> Move past stalled questions cleanly.
                  </li>
                  <li>
                    <strong>Manual Point Adjustment &amp; Undo:</strong> Award or deduct points with a reason,
                    or click <strong>Undo Last</strong> to roll back the most recent state change.
                  </li>
                </ul>
              </li>
            </ol>
          </div>
        )}
      </section>
    </main>
  );
}
