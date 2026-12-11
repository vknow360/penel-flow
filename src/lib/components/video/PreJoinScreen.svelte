<script>
    import { onMount, onDestroy } from 'svelte';
    import { browser } from '$app/environment';
    import Button from '../Button.svelte';

    let { onJoin } = $props();

    let videoRef = $state();
    let stream = $state();
    let devices = $state([]);
    let cameras = $derived(devices.filter(d => d.kind === 'videoinput'));
    let mics = $derived(devices.filter(d => d.kind === 'audioinput'));

    let selectedCamera = $state('');
    let selectedMic = $state('');

    let isAudioEnabled = $state(true);
    let isVideoEnabled = $state(true);

    async function initMedia() {
        if (!browser) return;
        try {
            // Single getUserMedia call to prompt permission & start stream
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

            // Enumerate devices after permission is granted
            const allDevices = await navigator.mediaDevices.enumerateDevices();
            devices = allDevices;

            const videoTracks = stream.getVideoTracks();
            const audioTracks = stream.getAudioTracks();

            const cams = allDevices.filter(d => d.kind === 'videoinput');
            const audioInputs = allDevices.filter(d => d.kind === 'audioinput');

            if (cams.length > 0 && !selectedCamera) {
                const activeCam = cams.find(d => videoTracks[0] && d.label === videoTracks[0].label) || cams[0];
                selectedCamera = activeCam.deviceId;
            }

            if (audioInputs.length > 0 && !selectedMic) {
                const activeMic = audioInputs.find(d => audioTracks[0] && d.label === audioTracks[0].label) || audioInputs[0];
                selectedMic = activeMic.deviceId;
            }

            if (videoRef) {
                videoRef.srcObject = stream;
                videoRef.play().catch(() => {});
            }
        } catch (err) {
            console.error('Failed to initialize camera/microphone:', err);
        }
    }

    async function changeDevice() {
        if (!browser) return;
        if (stream) {
            stream.getTracks().forEach(t => t.stop());
        }

        try {
            const constraints = {
                video: selectedCamera ? { deviceId: { exact: selectedCamera } } : true,
                audio: selectedMic ? { deviceId: { exact: selectedMic } } : true
            };

            stream = await navigator.mediaDevices.getUserMedia(constraints);

            if (videoRef) {
                videoRef.srcObject = stream;
                videoRef.play().catch(() => {});
            }

            stream.getAudioTracks().forEach(t => t.enabled = isAudioEnabled);
            stream.getVideoTracks().forEach(t => t.enabled = isVideoEnabled);
        } catch (err) {
            console.error('Failed to switch device:', err);
        }
    }

    $effect(() => {
        if (videoRef && stream && videoRef.srcObject !== stream) {
            videoRef.srcObject = stream;
            videoRef.play().catch(() => {});
        }
    });

    onMount(() => {
        initMedia();
    });

    onDestroy(() => {
        if (stream) {
            stream.getTracks().forEach(t => t.stop());
        }
    });

    function toggleAudio() {
        isAudioEnabled = !isAudioEnabled;
        if (stream) {
            stream.getAudioTracks().forEach(t => t.enabled = isAudioEnabled);
        }
    }

    function toggleVideo() {
        isVideoEnabled = !isVideoEnabled;
        if (stream) {
            stream.getVideoTracks().forEach(t => t.enabled = isVideoEnabled);
        }
    }

    function handleJoin() {
        onJoin({
            cameraId: selectedCamera,
            micId: selectedMic,
            initialAudio: isAudioEnabled,
            initialVideo: isVideoEnabled
        });
    }
</script>

<div class="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
    <div class="sm:mx-auto sm:w-full sm:max-w-3xl">
        <h2 class="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Ready to join?
        </h2>
    </div>

    <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-3xl">
        <div class="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 grid grid-cols-1 md:grid-cols-2 gap-8">
            
            <!-- Video Preview -->
            <div class="relative bg-gray-900 rounded-lg overflow-hidden aspect-video flex items-center justify-center">
                <video
                    bind:this={videoRef}
                    autoplay
                    playsinline
                    muted
                    class="w-full h-full object-cover transform scale-x-[-1] {isVideoEnabled ? '' : 'hidden'}"
                ></video>

                {#if !isVideoEnabled}
                    <div class="text-white text-lg">Camera is off</div>
                {/if}
                
                <div class="absolute bottom-4 left-0 right-0 flex justify-center gap-4">
                    <button 
                        onclick={toggleAudio}
                        class="p-3 rounded-full {isAudioEnabled ? 'bg-gray-800/80 text-white hover:bg-gray-700' : 'bg-red-600 text-white hover:bg-red-700'}"
                    >
                        {isAudioEnabled ? '🎤' : '🔇'}
                    </button>
                    <button 
                        onclick={toggleVideo}
                        class="p-3 rounded-full {isVideoEnabled ? 'bg-gray-800/80 text-white hover:bg-gray-700' : 'bg-red-600 text-white hover:bg-red-700'}"
                    >
                        {isVideoEnabled ? '📷' : '🚫'}
                    </button>
                </div>
            </div>

            <!-- Settings -->
            <div class="flex flex-col gap-6">
                <div>
                    <label for="camera-select" class="block text-sm font-medium text-gray-700 mb-2">Camera</label>
                    <select id="camera-select" bind:value={selectedCamera} onchange={changeDevice} class="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md">
                        {#each cameras as camera}
                            <option value={camera.deviceId}>{camera.label || `Camera ${camera.deviceId.substring(0,5)}`}</option>
                        {/each}
                    </select>
                </div>

                <div>
                    <label for="mic-select" class="block text-sm font-medium text-gray-700 mb-2">Microphone</label>
                    <select id="mic-select" bind:value={selectedMic} onchange={changeDevice} class="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md">
                        {#each mics as mic}
                            <option value={mic.deviceId}>{mic.label || `Microphone ${mic.deviceId.substring(0,5)}`}</option>
                        {/each}
                    </select>
                </div>

                <div class="mt-auto pt-6">
                    <Button variant="primary" class="w-full text-lg py-3" onclick={handleJoin}>
                        Join Room
                    </Button>
                </div>
            </div>

        </div>
    </div>
</div>
