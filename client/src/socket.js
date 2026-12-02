import { io } from 'socket.io-client';

const PLAYER_SESSION_KEY = 'echecktgames_player_session_v1';
const HOST_SESSION_KEY = 'echecktgames_host_session_v1';

export function getSavedSession() {
  try {
    const hostRaw = sessionStorage.getItem(HOST_SESSION_KEY);
    if (hostRaw) return JSON.parse(hostRaw);
    const playerRaw = localStorage.getItem(PLAYER_SESSION_KEY);
    return playerRaw ? JSON.parse(playerRaw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  try {
    if (session?.isHost) {
      sessionStorage.setItem(HOST_SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSession(isHost = false) {
  try {
    if (isHost) {
      sessionStorage.removeItem(HOST_SESSION_KEY);
    } else {
      localStorage.removeItem(PLAYER_SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export const socket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});
