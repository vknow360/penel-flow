import prisma from '../prisma.js';

export function setupChatHandlers(socket, io, peers) {
    socket.on('chat:history', async ({ panelId, since }, callback) => {
        try {
            const messages = await prisma.chatMessage.findMany({
                where: {
                    panelId,
                    sentAt: {
                        gte: new Date(since)
                    }
                },
                include: {
                    sender: {
                        select: { name: true }
                    }
                },
                orderBy: { sentAt: 'asc' }
            });
            
            const formattedMessages = messages.map(m => ({
                id: m.id,
                senderId: m.senderId,
                senderName: m.sender.name,
                content: m.content,
                sentAt: m.sentAt.toISOString()
            }));

            if (callback) callback({ success: true, messages: formattedMessages });
        } catch (err) {
            console.error('chat:history error', err);
            if (callback) callback({ error: err.message });
        }
    });

    socket.on('chat:send', async ({ panelId, userId, content }, callback) => {
        try {
            const message = await prisma.chatMessage.create({
                data: {
                    panelId,
                    senderId: userId,
                    content,
                    sentAt: new Date(),
                },
                include: {
                    sender: { select: { name: true } }
                }
            });

            const formattedMessage = {
                id: message.id,
                senderId: message.senderId,
                senderName: message.sender.name,
                content: message.content,
                sentAt: message.sentAt.toISOString()
            };

            // Broadcast to room
            io.to(`panel:${panelId}`).emit('chat:receive', formattedMessage);

            if (callback) callback({ success: true });
        } catch (err) {
            console.error('chat:send error', err);
            if (callback) callback({ error: err.message });
        }
    });
}
