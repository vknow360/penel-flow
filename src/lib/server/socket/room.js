export function setupRoomHandlers(socket, io, peers) {
    socket.on('room:join', ({ panelId, userId, name, role }, callback) => {
        try {
            socket.join(`panel:${panelId}`);
            
            peers.set(socket.id, {
                panelId,
                userId,
                name,
                role,
                transports: new Map(),
                producers: new Map(),
                consumers: new Map()
            });

            socket.to(`panel:${panelId}`).emit('room:participant-joined', {
                peerId: socket.id,
                userId,
                name,
                role
            });

            // Collect existing participants
            const participants = [];
            for (const [peerId, peer] of peers.entries()) {
                if (peer.panelId === panelId && peerId !== socket.id) {
                    participants.push({ peerId, userId: peer.userId, name: peer.name, role: peer.role });
                }
            }
            
            callback({ success: true, participants });
        } catch (err) {
            console.error('room:join error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('disconnect', () => {
        const peer = peers.get(socket.id);
        if (peer) {
            // Close all mediasoup resources for this peer
            for (const transport of peer.transports.values()) transport.close();
            
            socket.to(`panel:${peer.panelId}`).emit('room:participant-left', {
                peerId: socket.id
            });
            peers.delete(socket.id);
        }
    });
}
