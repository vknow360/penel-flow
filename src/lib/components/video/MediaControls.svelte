<script>
    import Button from '../Button.svelte';
    
    let { room, onLeave } = $props();

    let someoneElseSharing = $derived(room.remoteStreams.some(s => s.isScreenShare));

    function handleToggleAudio() {
        room.toggleAudio();
    }

    function handleToggleVideo() {
        room.toggleVideo();
    }

    function handleToggleScreen() {
        if (someoneElseSharing) return;
        
        if (room.screenStream) {
            room.stopScreenShare();
        } else {
            room.startScreenShare();
        }
    }
</script>

<div class="bg-gray-900 border-t border-gray-800 p-4 flex items-center justify-center gap-4">
    <button 
        onclick={handleToggleAudio}
        class="flex items-center justify-center w-12 h-12 rounded-full transition-colors {room.isAudioEnabled ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-red-600 hover:bg-red-700 text-white'}"
        title={room.isAudioEnabled ? 'Mute' : 'Unmute'}
    >
        {room.isAudioEnabled ? '🎤' : '🔇'}
    </button>

    <button 
        onclick={handleToggleVideo}
        class="flex items-center justify-center w-12 h-12 rounded-full transition-colors {room.isVideoEnabled ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-red-600 hover:bg-red-700 text-white'}"
        title={room.isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
    >
        {room.isVideoEnabled ? '📷' : '🚫'}
    </button>

    <button 
        onclick={handleToggleScreen}
        disabled={someoneElseSharing}
        title={someoneElseSharing ? 'Someone else is already sharing their screen' : (room.screenStream ? 'Stop Sharing' : 'Share Screen')}
        class="flex items-center gap-2 px-4 h-12 rounded-full font-medium transition-colors {someoneElseSharing ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : room.screenStream ? 'bg-indigo-600 hover:bg-indigo-700 text-white' : 'bg-gray-700 hover:bg-gray-600 text-white'}"
    >
        🖥️ {room.screenStream ? 'Stop Sharing' : 'Share Screen'}
    </button>

    <div class="w-px h-8 bg-gray-700 mx-2"></div>

    <button 
        onclick={onLeave}
        class="flex items-center gap-2 px-6 h-12 rounded-full font-medium bg-red-600 hover:bg-red-700 text-white transition-colors"
    >
        🚪 Leave Room
    </button>
</div>
