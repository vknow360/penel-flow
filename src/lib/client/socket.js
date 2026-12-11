import { io } from 'socket.io-client';

// Use current origin in production, or localhost in dev
export const socket = io();
