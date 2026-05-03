import { io, type Socket } from "socket.io-client";
import { SOCKET_URL } from "@/lib/config";
import { getStoredToken } from "@/lib/session";

let socket: Socket | null = null;

export function getSocketClient(): Socket {
  const token = getStoredToken();
  if (socket) {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
    return socket;
  }
  socket = io(SOCKET_URL, { transports: ["websocket"], autoConnect: true, auth: { token } });
  return socket;
}

export function resetSocketClient(): void {
  if (socket) socket.disconnect();
  socket = null;
}
