import os from 'os';

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

const localIp = getLocalIp();
console.log(`[mediasoup] Announced WebRTC IP: ${localIp}`);

export const config = {
  // Create one worker per CPU core
  numWorkers: os.cpus().length,

  worker: {
    logLevel: 'warn',        // 'debug' for troubleshooting
    logTags: ['info', 'ice', 'dtls', 'rtp', 'srtp', 'rtcp'],
    rtcMinPort: 40000,       // UDP port range for media
    rtcMaxPort: 49999,       // Must be open in firewall
  },

  // Codecs the router will support
  router: {
    mediaCodecs: [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
      {
        kind: 'video',
        mimeType: 'video/VP8',
        clockRate: 90000,
        parameters: {
          'x-google-start-bitrate': 1000, // kbps
        },
      }
    ],
  },

  // WebRtcTransport settings
  webRtcTransport: {
    listenInfos: [
      {
        protocol: 'udp',
        ip: '0.0.0.0',             // Listen on all interfaces
        announcedAddress: localIp,   // Local network IP for mobile & local WebRTC connection
      },
      {
        protocol: 'tcp',
        ip: '0.0.0.0',
        announcedAddress: localIp,
      },
    ],
    initialAvailableOutgoingBitrate: 1000000, // 1 Mbps
    maxIncomingBitrate: 1500000,              // 1.5 Mbps
  }
};
