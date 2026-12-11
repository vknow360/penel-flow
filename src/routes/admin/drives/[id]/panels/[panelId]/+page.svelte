<script>
    import { enhance } from '$app/forms';
    import { base } from '$app/paths';
    import Modal from '$lib/components/Modal.svelte';
    import Badge from '$lib/components/Badge.svelte';
    import Button from '$lib/components/Button.svelte';

    let { data, form } = $props();

    let showInterviewersModal = $state(false);
    let showCandidatesModal = $state(false);
    let isSubmitting = $state(false);

    let selectedInterviewers = $state([]);
    let selectedCandidates = $state([]);

    function openInterviewersModal() {
        selectedInterviewers = data.panel.interviewers.map(i => i.interviewer.id);
        showInterviewersModal = true;
    }

    function openCandidatesModal() {
        selectedCandidates = data.panel.candidates.map(c => c.candidate.id);
        showCandidatesModal = true;
    }

    function toggleInterviewer(id) {
        if (selectedInterviewers.includes(id)) {
            selectedInterviewers = selectedInterviewers.filter(i => i !== id);
        } else {
            selectedInterviewers = [...selectedInterviewers, id];
        }
    }

    function toggleCandidate(id) {
        if (selectedCandidates.includes(id)) {
            selectedCandidates = selectedCandidates.filter(c => c !== id);
        } else {
            selectedCandidates = [...selectedCandidates, id];
        }
    }

    function moveCandidate(index, direction) {
        if (direction === -1 && index === 0) return;
        if (direction === 1 && index === data.panel.candidates.length - 1) return;

        let newOrder = data.panel.candidates.map(c => c.candidate.id);
        let temp = newOrder[index];
        newOrder[index] = newOrder[index + direction];
        newOrder[index + direction] = temp;

        const formData = new FormData();
        formData.append('candidateIds', JSON.stringify(newOrder));
        fetch(`?\/reorderCandidates`, {
            method: 'POST',
            body: formData,
            headers: { 'x-sveltekit-action': 'true' }
        }).then(() => {
            window.location.reload();
        });
    }
</script>

<svelte:head>
    <title>{data.panel.name} - Admin</title>
</svelte:head>

<div class="mb-8">
    <div class="sm:flex sm:items-center sm:justify-between">
        <div>
            <div class="flex items-center gap-3">
                <a href="{base}/admin/drives/{data.panel.driveId}" class="text-sm text-indigo-600 hover:text-indigo-900">&larr; Back to Drive</a>
            </div>
            <h1 class="mt-2 text-2xl font-bold text-gray-900 flex items-center gap-3">
                {data.panel.name}
                <Badge variant={data.panel.status} />
            </h1>
            <p class="mt-1 text-sm text-gray-700">Part of {data.panel.drive.name}</p>
        </div>
        <div class="mt-4 sm:mt-0 flex gap-3">
            <a href="{base}/panel/{data.panel.id}" target="_blank" class="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700">
                Join Room (New Tab)
            </a>
        </div>
    </div>
</div>

<div class="grid grid-cols-1 md:grid-cols-2 gap-8">
    <!-- Interviewers Section -->
    <div>
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-xl font-bold text-gray-900">Interviewers</h2>
            <Button variant="secondary" size="sm" onclick={openInterviewersModal}>Assign</Button>
        </div>
        
        <div class="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200">
            {#if data.panel.interviewers.length === 0}
                <div class="p-6 text-center text-sm text-gray-500">No interviewers assigned.</div>
            {:else}
                <ul class="divide-y divide-gray-200">
                    {#each data.panel.interviewers as item (item.interviewer.id)}
                        <li class="px-4 py-4 sm:px-6 flex justify-between items-center">
                            <div>
                                <p class="text-sm font-medium text-gray-900">{item.interviewer.name}</p>
                                <p class="text-xs text-gray-500">{item.interviewer.email}</p>
                            </div>
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    </div>

    <!-- Candidates Section -->
    <div>
        <div class="flex justify-between items-center mb-4">
            <h2 class="text-xl font-bold text-gray-900">Candidate Queue</h2>
            <Button variant="secondary" size="sm" onclick={openCandidatesModal}>Assign</Button>
        </div>
        
        <div class="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200">
            {#if data.panel.candidates.length === 0}
                <div class="p-6 text-center text-sm text-gray-500">No candidates assigned.</div>
            {:else}
                <ul class="divide-y divide-gray-200">
                    {#each data.panel.candidates as item, i (item.candidate.id)}
                        <li class="px-4 py-4 sm:px-6 flex justify-between items-center">
                            <div class="flex items-center gap-4">
                                <span class="text-gray-400 font-medium text-lg w-6">{item.queueOrder}.</span>
                                <div>
                                    <p class="text-sm font-medium text-gray-900">{item.candidate.name}</p>
                                    <p class="text-xs text-gray-500">{item.candidate.email}</p>
                                </div>
                            </div>
                            <div class="flex items-center gap-2">
                                <Badge variant={item.status} />
                                <div class="flex flex-col ml-2 gap-1">
                                    <button disabled={i === 0} onclick={() => moveCandidate(i, -1)} class="text-gray-400 hover:text-indigo-600 disabled:opacity-30 disabled:cursor-not-allowed">
                                        &#9650;
                                    </button>
                                    <button disabled={i === data.panel.candidates.length - 1} onclick={() => moveCandidate(i, 1)} class="text-gray-400 hover:text-indigo-600 disabled:opacity-30 disabled:cursor-not-allowed">
                                        &#9660;
                                    </button>
                                </div>
                            </div>
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    </div>
</div>

<!-- Assign Interviewers Modal -->
<Modal show={showInterviewersModal} title="Assign Interviewers" onClose={() => showInterviewersModal = false}>
    <form method="POST" action="?/assignInterviewers" use:enhance={() => {
        isSubmitting = true;
        return async ({ update, result }) => {
            await update();
            isSubmitting = false;
            if (result.type === 'success') showInterviewersModal = false;
        };
    }}>
        <input type="hidden" name="interviewerIds" value={JSON.stringify(selectedInterviewers)} />
        <div class="max-h-64 overflow-y-auto border border-gray-200 rounded-md p-2">
            {#each data.allInterviewers as user (user.id)}
                <label class="flex items-center p-2 hover:bg-gray-50 cursor-pointer rounded">
                    <input type="checkbox" checked={selectedInterviewers.includes(user.id)} onchange={() => toggleInterviewer(user.id)} class="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded" />
                    <span class="ml-3 text-sm text-gray-900">{user.name} ({user.email})</span>
                </label>
            {/each}
        </div>
        <div class="pt-4 flex justify-end gap-3">
            <Button variant="secondary" onclick={() => showInterviewersModal = false}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>Save</Button>
        </div>
    </form>
</Modal>

<!-- Assign Candidates Modal -->
<Modal show={showCandidatesModal} title="Assign Candidates" onClose={() => showCandidatesModal = false}>
    <form method="POST" action="?/assignCandidates" use:enhance={() => {
        isSubmitting = true;
        return async ({ update, result }) => {
            await update();
            isSubmitting = false;
            if (result.type === 'success') showCandidatesModal = false;
        };
    }}>
        <input type="hidden" name="candidateIds" value={JSON.stringify(selectedCandidates)} />
        <div class="max-h-64 overflow-y-auto border border-gray-200 rounded-md p-2">
            {#each data.allCandidates as user (user.id)}
                <label class="flex items-center p-2 hover:bg-gray-50 cursor-pointer rounded">
                    <input type="checkbox" checked={selectedCandidates.includes(user.id)} onchange={() => toggleCandidate(user.id)} class="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded" />
                    <span class="ml-3 text-sm text-gray-900">{user.name} ({user.email})</span>
                </label>
            {/each}
        </div>
        <p class="text-xs text-gray-500 mt-2">The order they are selected will be their initial queue order.</p>
        <div class="pt-4 flex justify-end gap-3">
            <Button variant="secondary" onclick={() => showCandidatesModal = false}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>Save</Button>
        </div>
    </form>
</Modal>
