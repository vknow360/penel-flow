<script>
    import VideoTile from './VideoTile.svelte';

    let { room } = $props();
    
    let manuallyPinnedId = $state(null);

    // Active Screen Shares
    let remoteScreens = $derived(room.remoteStreams.filter(s => s.isScreenShare));
    let remoteCameras = $derived(room.remoteStreams.filter(s => !s.isScreenShare));

    let localScreen = $derived(room.screenStream ? {
        id: 'local-screen', // Screen streams might not have stable ids across reconnections, use fixed keys for local
        stream: room.screenStream,
        name: room.user.name,
        isLocal: true,
        isScreenShare: true,
        isMuted: false
    } : null);

    let screenShares = $derived([...(localScreen ? [localScreen] : []), ...remoteScreens.map(s => ({
        id: s.consumerId || s.peerId + '-screen',
        stream: s.stream,
        name: `${room.participants.find(p => p.peerId === s.peerId)?.name || 'Participant'}`,
        isLocal: false,
        isScreenShare: true,
        isMuted: false
    }))]);

    let allCameras = $derived([
        {
            id: 'local-cam',
            stream: room.localStream,
            name: room.user.name,
            isLocal: true,
            isScreenShare: false,
            isMuted: !room.isAudioEnabled
        },
        ...remoteCameras.map(s => ({
            id: s.consumerId || s.peerId + '-cam',
            stream: s.stream,
            name: room.participants.find(p => p.peerId === s.peerId)?.name || 'Participant',
            isLocal: false,
            isScreenShare: false,
            isMuted: false
        }))
    ]);

    let allStreams = $derived([...screenShares, ...allCameras]);

    // Active main stream (manually pinned OR first screen share)
    let mainStream = $derived(
        allStreams.find(s => s.id === manuallyPinnedId) || screenShares[0] || null
    );

    function togglePin(id) {
        if (manuallyPinnedId === id) {
            manuallyPinnedId = null;
        } else {
            manuallyPinnedId = id;
        }
    }

    let gridStreams = $derived(mainStream ? allStreams.filter(s => s.id !== mainStream.id) : allStreams);
    
    let totalGrid = $derived(gridStreams.length);
    let gridCols = $derived(
        totalGrid === 1 ? 'grid-cols-1' :
        totalGrid === 2 ? 'grid-cols-1 sm:grid-cols-2' :
        totalGrid <= 4 ? 'grid-cols-2 sm:grid-cols-2' :
        'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
    );
</script>

<div class="h-full w-full bg-gray-950 p-4 overflow-hidden flex flex-col lg:flex-row gap-4">
    {#if mainStream}
        <!-- Pinned / Active Speaker / Screen Share View -->
        <div class="flex-1 w-full lg:w-3/4 h-full flex flex-col justify-center">
            <div class="w-full aspect-video max-h-full bg-black rounded-xl overflow-hidden shadow-2xl {mainStream.isScreenShare ? 'border-2 border-indigo-500' : ''}">
                <VideoTile 
                    stream={mainStream.stream} 
                    name={mainStream.name} 
                    isLocal={mainStream.isLocal} 
                    isScreenShare={mainStream.isScreenShare} 
                    isMuted={mainStream.isMuted}
                    isPinned={manuallyPinnedId === mainStream.id}
                    onPin={() => togglePin(mainStream.id)}
                />
            </div>
        </div>
        
        <!-- Sidebar for remaining participants -->
        <div class="w-full lg:w-1/4 h-32 lg:h-full overflow-y-auto flex lg:flex-col gap-4 bg-gray-900/50 p-4 rounded-xl items-center lg:items-stretch overflow-x-auto lg:overflow-x-hidden flex-shrink-0">
            {#each gridStreams as participant (participant.id)}
                <div class="w-48 lg:w-full flex-shrink-0 aspect-video rounded-lg overflow-hidden shadow-md">
                    <VideoTile 
                        stream={participant.stream} 
                        name={participant.name} 
                        isLocal={participant.isLocal} 
                        isScreenShare={participant.isScreenShare}
                        isMuted={participant.isMuted}
                        onPin={() => togglePin(participant.id)}
                    />
                </div>
            {/each}
        </div>
    {:else}
        <!-- Equal Grid Layout -->
        <div class="grid {gridCols} gap-4 max-w-7xl mx-auto w-full h-full content-center overflow-y-auto">
            {#each gridStreams as participant (participant.id)}
                <div class="w-full aspect-video rounded-xl overflow-hidden shadow-md">
                    <VideoTile 
                        stream={participant.stream} 
                        name={participant.name} 
                        isLocal={participant.isLocal} 
                        isScreenShare={participant.isScreenShare}
                        isMuted={participant.isMuted}
                        onPin={() => togglePin(participant.id)}
                    />
                </div>
            {/each}
        </div>
    {/if}
</div>
