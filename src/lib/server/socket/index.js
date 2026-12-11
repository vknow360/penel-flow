import { Server } from 'socket.io';
import { setupSignalingHandlers } from './signaling.js';
import { setupRoomHandlers } from './room.js';
import { createWorkers } from '../mediasoup/service.js';
import { setupQueueHandlers } from './queue.js';
import { setupChatHandlers } from './chat.js';

let io;
const peers = new Map(); // socket.id -> Peer Data

export async function setupSocketIo(server) {
    if (io) return io; // Already initialized

    console.log('Initializing Socket.IO and mediasoup workers...');
    await createWorkers();

    io = new Server(server, {
        cors: { origin: '*' }
    });

    io.on('connection', (socket) => {
        console.log(`Socket connected: ${socket.id}`);
        
        setupRoomHandlers(socket, io, peers);
        setupSignalingHandlers(socket, io, peers);
        setupQueueHandlers(socket, io, peers);
        setupChatHandlers(socket, io, peers);
    });

    return io;
}
