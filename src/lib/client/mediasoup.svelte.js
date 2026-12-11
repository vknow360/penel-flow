import { Device } from 'mediasoup-client';
import { socket } from './socket.js';

export class MediasoupRoom {
    localStream = $state(null);
    remoteStreams = $state([]);
    screenStream = $state(null);
    isAudioEnabled = $state(true);
    isVideoEnabled = $state(true);
    participants = $state([]); // from room:join

    device = null;
    sendTransport = null;
    recvTransport = null;
    producers = new Map();
    consumers = new Map();

    constructor(panelId, user) {
        this.panelId = panelId;
        this.user = user;
    }

    async emitWithAck(event, data) {
        return new Promise((resolve, reject) => {
            socket.emit(event, data, (response) => {
                if (response?.error) reject(new Error(response.error));
                else resolve(response);
            });
        });
    }

    async joinRoom(options = {}) {
        // 1. Join Socket.IO room
        const joinData = await this.emitWithAck('room:join', { 
            panelId: this.panelId, 
            userId: this.user.userId || this.user.id,
            name: this.user.name,
            role: this.user.role
        });
        
        this.participants = joinData.participants;

        // 2. Get router capabilities
        const { rtpCapabilities } = await this.emitWithAck('ms:getRouterCapabilities', { panelId: this.panelId });

        // 3. Create and load Device
        this.device = new Device();
        await this.device.load({ routerRtpCapabilities: rtpCapabilities });

        // 4. Create send transport
        const sendParams = await this.emitWithAck('ms:createTransport', { panelId: this.panelId, direction: 'send' });
        this.sendTransport = this.device.createSendTransport(sendParams);

        this.sendTransport.on('connect', ({ dtlsParameters }, callback, errback) => {
            this.emitWithAck('ms:connectTransport', { transportId: this.sendTransport.id, dtlsParameters })
                .then(callback)
                .catch(errback);
        });

        this.sendTransport.on('produce', ({ kind, rtpParameters, appData }, callback, errback) => {
            this.emitWithAck('ms:produce', {
                transportId: this.sendTransport.id,
                kind,
                rtpParameters,
                appData
            })
            .then(res => callback({ id: res.producerId }))
            .catch(errback);
        });

        // 5. Create receive transport
        const recvParams = await this.emitWithAck('ms:createTransport', { panelId: this.panelId, direction: 'recv' });
        this.recvTransport = this.device.createRecvTransport(recvParams);

        this.recvTransport.on('connect', ({ dtlsParameters }, callback, errback) => {
            this.emitWithAck('ms:connectTransport', { transportId: this.recvTransport.id, dtlsParameters })
                .then(callback)
                .catch(errback);
        });

        // 6. Get local media
        const videoConstraint = options.cameraId 
            ? { deviceId: { ideal: options.cameraId } } 
            : { facingMode: 'user' };

        const audioConstraint = options.micId 
            ? { deviceId: { ideal: options.micId } } 
            : true;

        this.localStream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraint,
            video: videoConstraint
        });

        // 7. Produce tracks
        const audioTrack = this.localStream.getAudioTracks()[0];
        const videoTrack = this.localStream.getVideoTracks()[0];

        if (audioTrack) {
            const producer = await this.sendTransport.produce({ track: audioTrack });
            this.producers.set(producer.id, producer);
        }

        if (videoTrack) {
            const producer = await this.sendTransport.produce({ track: videoTrack });
            this.producers.set(producer.id, producer);
        }

        // 8. Consume EXISTING producers in the room
        const { producers } = await this.emitWithAck('ms:getProducers', { panelId: this.panelId });
        for (const p of producers) {
            await this.consumeStream(p.producerId, p.peerId, p.appData);
        }

        // 9. Listen for NEW producers
        socket.on('ms:newProducer', async ({ producerId, peerId, kind, appData }) => {
            await this.consumeStream(producerId, peerId, appData);
        });
        
        socket.on('room:participant-joined', (participant) => {
            this.participants = [...this.participants, participant];
        });
        
        socket.on('room:participant-left', ({ peerId }) => {
            this.participants = this.participants.filter(p => p.peerId !== peerId);
            this.remoteStreams = this.remoteStreams.filter(s => s.peerId !== peerId);
        });

        socket.on('ms:producerClosed', ({ consumerId }) => {
            this.remoteStreams = this.remoteStreams.filter(s => s.consumerId !== consumerId);
        });
    }

    async consumeStream(producerId, peerId, appData = {}) {
        if (this.consumers.has(producerId)) return; // Already consuming

        const { consumerId, kind, rtpParameters } = await this.emitWithAck('ms:consume', {
            producerId,
            rtpCapabilities: this.device.rtpCapabilities
        });

        const consumer = await this.recvTransport.consume({
            id: consumerId,
            producerId,
            kind,
            rtpParameters
        });

        this.consumers.set(consumerId, consumer);

        const isScreenShare = appData?.source === 'screen';

        if (isScreenShare) {
            const screenStream = new MediaStream([consumer.track]);
            this.remoteStreams = [...this.remoteStreams, { peerId, stream: screenStream, consumerId, isScreenShare: true }];
        } else {
            const existingIndex = this.remoteStreams.findIndex(s => s.peerId === peerId && !s.isScreenShare);
            if (existingIndex !== -1) {
                const updatedStream = this.remoteStreams[existingIndex].stream;
                updatedStream.addTrack(consumer.track);
                this.remoteStreams = [
                    ...this.remoteStreams.slice(0, existingIndex),
                    { ...this.remoteStreams[existingIndex], stream: new MediaStream(updatedStream.getTracks()) },
                    ...this.remoteStreams.slice(existingIndex + 1)
                ];
            } else {
                const newStream = new MediaStream([consumer.track]);
                this.remoteStreams = [...this.remoteStreams, { peerId, stream: newStream, consumerId, isScreenShare: false }];
            }
        }

        await this.emitWithAck('ms:resumeConsumer', { consumerId });
    }

    async toggleAudio() {
        const audioProducer = Array.from(this.producers.values()).find(p => p.kind === 'audio');
        if (audioProducer) {
            if (audioProducer.paused) {
                audioProducer.resume();
            } else {
                audioProducer.pause();
            }
            this.isAudioEnabled = !audioProducer.paused;
        }
    }

    async toggleVideo() {
        const videoProducer = Array.from(this.producers.values()).find(p => p.kind === 'video' && p.appData?.source !== 'screen');
        if (videoProducer) {
            if (videoProducer.paused) {
                videoProducer.resume();
            } else {
                videoProducer.pause();
            }
            this.isVideoEnabled = !videoProducer.paused;
        }
    }

    async startScreenShare() {
        try {
            this.screenStream = await navigator.mediaDevices.getDisplayMedia({
                video: { cursor: 'always' },
                audio: false
            });

            const screenTrack = this.screenStream.getVideoTracks()[0];
            const producer = await this.sendTransport.produce({
                track: screenTrack,
                appData: { source: 'screen' }
            });

            this.producers.set(producer.id, producer);

            screenTrack.onended = () => this.stopScreenShare();
        } catch (err) {
            console.error('Failed to share screen:', err);
        }
    }

    async stopScreenShare() {
        const screenProducer = Array.from(this.producers.values()).find(p => p.appData?.source === 'screen');
        if (screenProducer) {
            screenProducer.close();
            this.producers.delete(screenProducer.id);
            this.emitWithAck('ms:closeProducer', { producerId: screenProducer.id });
        }
        
        if (this.screenStream) {
            this.screenStream.getTracks().forEach(t => t.stop());
            this.screenStream = null;
        }
    }

    leaveRoom() {
        if (this.localStream) this.localStream.getTracks().forEach(t => t.stop());
        if (this.screenStream) this.screenStream.getTracks().forEach(t => t.stop());
        
        socket.off('ms:newProducer');
        socket.off('room:participant-joined');
        socket.off('room:participant-left');
        socket.off('ms:producerClosed');
        
        this.sendTransport?.close();
        this.recvTransport?.close();
        socket.disconnect();
        socket.connect();
    }
}
