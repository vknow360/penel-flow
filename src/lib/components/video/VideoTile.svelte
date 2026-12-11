<script>
    let { stream, name, isLocal = false, isMuted = false, isScreenShare = false, isPinned = false, onPin = null } = $props();

    let videoRef = $state();
    let containerRef = $state();
    let isFullscreen = $state(false);

    $effect(() => {
        if (videoRef && stream) {
            videoRef.srcObject = stream;
            videoRef.play().catch(() => {});
        }
    });

    // Handle fullscreen changes to update UI state
    $effect(() => {
        const handleFullscreenChange = () => {
            isFullscreen = !!document.fullscreenElement && document.fullscreenElement === containerRef;
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    });

    async function toggleFullscreen() {
        if (!containerRef) return;
        
        try {
            if (!document.fullscreenElement) {
                await containerRef.requestFullscreen();
            } else if (document.fullscreenElement === containerRef) {
                await document.exitFullscreen();
            }
        } catch (err) {
            console.error('Error attempting to toggle fullscreen:', err);
        }
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_mouse_events_have_key_events -->
<div 
    bind:this={containerRef}
    class="group relative bg-gray-900 rounded-xl overflow-hidden shadow-sm flex items-center justify-center w-full h-full aspect-video transition-all {isPinned ? 'ring-4 ring-indigo-500' : ''}"
>
    <video
        bind:this={videoRef}
        autoplay
        playsinline
        muted={isLocal}
        class="w-full h-full {isScreenShare ? 'object-contain bg-black' : 'object-cover'}"
    ></video>

    {#if !stream || (isMuted && isLocal === false && !isScreenShare)}
        <div class="absolute inset-0 flex items-center justify-center bg-gray-900/80 backdrop-blur-sm">
            <div class="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center text-white text-xl font-bold shadow-lg">
                {name.charAt(0).toUpperCase()}
            </div>
        </div>
    {/if}

    <div class="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs font-medium flex items-center gap-2 z-10">
        {#if isMuted && !isScreenShare}
            <span class="text-red-400">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"></line><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"></path><path d="M5 10v2a7 7 0 0 0 12 5l-1.5-1.5a5 5 0 0 1-9-3.5v-2"></path><path d="M9 9v-2a3 3 0 0 1 5.12-2.12l-2.12-2.12"></path></svg>
            </span>
        {/if}
        {name} {isLocal ? '(You)' : ''} {isScreenShare ? ' - Screen' : ''}
    </div>

    <!-- Hover Controls (Pin and Fullscreen) -->
    <div class="absolute top-3 right-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
        {#if onPin}
            <button 
                onclick={onPin}
                class="bg-black/60 hover:bg-black/80 backdrop-blur-md p-2 rounded-lg text-white transition-colors"
                title={isPinned ? 'Unpin video' : 'Pin video'}
            >
                {#if isPinned}
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"></line><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 .93-.64"></path><path d="M13.9 13.9l-3.32-3.32A2 2 0 0 0 9 9V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v.88"></path></svg>
                {:else}
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>
                {/if}
            </button>
        {/if}
        <button 
            onclick={toggleFullscreen}
            class="bg-black/60 hover:bg-black/80 backdrop-blur-md p-2 rounded-lg text-white transition-colors"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
            {#if isFullscreen}
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"></path><path d="M21 8h-3a2 2 0 0 1-2-2V3"></path><path d="M3 16h3a2 2 0 0 1 2 2v3"></path><path d="M16 21v-3a2 2 0 0 1 2-2h3"></path></svg>
            {:else}
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"></path><path d="M21 8V5a2 2 0 0 0-2-2h-3"></path><path d="M3 16v3a2 2 0 0 0 2 2h3"></path><path d="M16 21h3a2 2 0 0 0 2-2v-3"></path></svg>
            {/if}
        </button>
    </div>
</div>
