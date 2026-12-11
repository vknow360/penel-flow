import { createRouter, createWebRtcTransport } from '../mediasoup/service.js';

export function setupSignalingHandlers(socket, io, peers) {
    socket.on('ms:getRouterCapabilities', async ({ panelId }, callback) => {
        try {
            const router = await createRouter(panelId);
            callback({ success: true, rtpCapabilities: router.rtpCapabilities });
        } catch (err) {
            console.error('ms:getRouterCapabilities error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:getProducers', ({ panelId }, callback) => {
        try {
            const producersList = [];
            for (const [peerId, peer] of peers.entries()) {
                if (peer.panelId === panelId && peerId !== socket.id) {
                    for (const producer of peer.producers.values()) {
                        producersList.push({
                            producerId: producer.id,
                            peerId,
                            kind: producer.kind,
                            appData: producer.appData
                        });
                    }
                }
            }
            callback({ success: true, producers: producersList });
        } catch (err) {
            console.error('ms:getProducers error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:createTransport', async ({ panelId, direction }, callback) => {
        try {
            const router = await createRouter(panelId);
            const { transport, params } = await createWebRtcTransport(router, { direction });
            
            const peer = peers.get(socket.id);
            if (peer) {
                peer.transports.set(transport.id, transport);
            }
            
            callback({ success: true, ...params });
        } catch (err) {
            console.error('ms:createTransport error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:connectTransport', async ({ transportId, dtlsParameters }, callback) => {
        try {
            const peer = peers.get(socket.id);
            if (!peer) throw new Error('Peer not found');
            
            const transport = peer.transports.get(transportId);
            if (!transport) throw new Error(`Transport ${transportId} not found`);
            
            await transport.connect({ dtlsParameters });
            callback({ success: true });
        } catch (err) {
            console.error('ms:connectTransport error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:produce', async ({ transportId, kind, rtpParameters, appData }, callback) => {
        try {
            const peer = peers.get(socket.id);
            if (!peer) throw new Error('Peer not found');
            
            const transport = peer.transports.get(transportId);
            if (!transport) throw new Error(`Transport ${transportId} not found`);
            
            const producer = await transport.produce({ kind, rtpParameters, appData });
            peer.producers.set(producer.id, producer);
            
            producer.on('transportclose', () => {
                peer.producers.delete(producer.id);
                producer.close();
            });

            // Notify others
            socket.to(`panel:${peer.panelId}`).emit('ms:newProducer', {
                producerId: producer.id,
                peerId: socket.id,
                kind,
                appData
            });

            callback({ success: true, producerId: producer.id });
        } catch (err) {
            console.error('ms:produce error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:consume', async ({ producerId, rtpCapabilities }, callback) => {
        try {
            const peer = peers.get(socket.id);
            if (!peer) throw new Error('Peer not found');
            
            const router = await createRouter(peer.panelId);
            if (!router.canConsume({ producerId, rtpCapabilities })) {
                throw new Error('Cannot consume');
            }

            // Find receive transport
            const recvTransport = Array.from(peer.transports.values()).find(t => t.appData.direction === 'recv');
            if (!recvTransport) throw new Error('Receive transport not found');

            const consumer = await recvTransport.consume({
                producerId,
                rtpCapabilities,
                paused: true, // MUST start paused
            });

            peer.consumers.set(consumer.id, consumer);

            consumer.on('transportclose', () => {
                peer.consumers.delete(consumer.id);
                consumer.close();
            });

            consumer.on('producerclose', () => {
                peer.consumers.delete(consumer.id);
                consumer.close();
                socket.emit('ms:producerClosed', { consumerId: consumer.id });
            });

            callback({
                success: true,
                consumerId: consumer.id,
                producerId,
                kind: consumer.kind,
                rtpParameters: consumer.rtpParameters,
            });
        } catch (err) {
            console.error('ms:consume error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:resumeConsumer', async ({ consumerId }, callback) => {
        try {
            const peer = peers.get(socket.id);
            if (!peer) throw new Error('Peer not found');
            const consumer = peer.consumers.get(consumerId);
            if (!consumer) throw new Error('Consumer not found');
            
            await consumer.resume();
            callback({ success: true });
        } catch (err) {
            console.error('ms:resumeConsumer error:', err);
            callback({ error: err.message });
        }
    });

    socket.on('ms:closeProducer', async ({ producerId }, callback) => {
        try {
            const peer = peers.get(socket.id);
            if (!peer) throw new Error('Peer not found');
            const producer = peer.producers.get(producerId);
            if (producer) {
                producer.close();
                peer.producers.delete(producerId);
            }
            callback({ success: true });
        } catch (err) {
            callback({ error: err.message });
        }
    });
}
