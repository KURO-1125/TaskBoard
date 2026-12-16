import { io } from 'socket.io-client';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';

let socket = null;

/**
 * Lazily creates (and returns) the shared socket connection.
 * The connection is authenticated with the JWT from localStorage,
 * so the server can place this client in a personal `user:<id>` room.
 */
export const getSocket = () => {
  if (!socket) {
    socket = io(SOCKET_URL, {
      auth: { token: localStorage.getItem('token') },
      reconnectionDelay: 2000
    });
    socket.on('connect', () => {
      const token = localStorage.getItem('token');
      if (token) socket.auth = { token };
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
