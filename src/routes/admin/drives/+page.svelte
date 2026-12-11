<script>
    import { enhance } from '$app/forms';
    import { base } from '$app/paths';
    import Modal from '$lib/components/Modal.svelte';
    import Badge from '$lib/components/Badge.svelte';
    import Button from '$lib/components/Button.svelte';

    let { data, form } = $props();

    let showCreateModal = $state(false);
    let isSubmitting = $state(false);
    let criteriaList = $state(['Communication', 'Technical Skills']);

    function addCriteria() {
        criteriaList = [...criteriaList, ''];
    }

    function removeCriteria(index) {
        criteriaList = criteriaList.filter((_, i) => i !== index);
    }
</script>

<svelte:head>
    <title>Drives - Admin</title>
</svelte:head>

<div class="sm:flex sm:items-center sm:justify-between mb-8">
    <div>
        <h1 class="text-2xl font-bold text-gray-900">Interview Drives</h1>
        <p class="mt-2 text-sm text-gray-700">Manage all interview drives and their panels.</p>
    </div>
    <div class="mt-4 sm:mt-0">
        <Button variant="primary" onclick={() => showCreateModal = true}>
            Create Drive
        </Button>
    </div>
</div>

<div class="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200">
    {#if data.drives.length === 0}
        <div class="text-center py-12">
            <h3 class="mt-2 text-sm font-medium text-gray-900">No drives</h3>
            <p class="mt-1 text-sm text-gray-500">Get started by creating a new interview drive.</p>
            <div class="mt-6">
                <Button variant="primary" onclick={() => showCreateModal = true}>
                    Create your first drive
                </Button>
            </div>
        </div>
    {:else}
        <ul class="divide-y divide-gray-200">
            {#each data.drives as drive (drive.id)}
                <li>
                    <a href="{base}/admin/drives/{drive.id}" class="block hover:bg-gray-50">
                        <div class="px-4 py-4 sm:px-6">
                            <div class="flex items-center justify-between">
                                <p class="text-sm font-medium text-indigo-600 truncate">{drive.name}</p>
                                <div class="ml-2 flex-shrink-0 flex">
                                    <Badge variant={drive.status} />
                                </div>
                            </div>
                            <div class="mt-2 sm:flex sm:justify-between">
                                <div class="sm:flex">
                                    <p class="flex items-center text-sm text-gray-500">
                                        Created by {drive.createdBy.name}
                                    </p>
                                </div>
                                <div class="mt-2 flex items-center text-sm text-gray-500 sm:mt-0">
                                    <p>
                                        {drive._count.panels} Panels &bull; Created {new Date(drive.createdAt).toLocaleDateString()}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </a>
                </li>
            {/each}
        </ul>
    {/if}
</div>

<Modal show={showCreateModal} title="Create New Drive" onClose={() => showCreateModal = false}>
    <form method="POST" action="?/create" use:enhance={() => {
        isSubmitting = true;
        return async ({ update, result }) => {
            await update();
            isSubmitting = false;
            if (result.type === 'success') {
                showCreateModal = false;
                criteriaList = ['Communication', 'Technical Skills'];
            }
        };
    }}>
        {#if form?.error}
            <div class="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{form.error}</div>
        {/if}
        
        <input type="hidden" name="evaluationCriteria" value={JSON.stringify(criteriaList.filter(c => c.trim() !== ''))} />
        
        <div class="space-y-4">
            <div>
                <label for="name" class="block text-sm font-medium text-gray-700">Drive Name</label>
                <input type="text" name="name" id="name" required placeholder="e.g. Summer Interns 2026" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
            </div>
            
            <div>
                <label for="description" class="block text-sm font-medium text-gray-700">Description</label>
                <textarea name="description" id="description" rows="3" class="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"></textarea>
            </div>
            
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">Evaluation Criteria</label>
                {#each criteriaList as criteria, index}
                    <div class="flex items-center mb-2">
                        <input type="text" bind:value={criteriaList[index]} class="flex-grow border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm" />
                        <button type="button" onclick={() => removeCriteria(index)} class="ml-2 text-gray-400 hover:text-red-500">
                            &times;
                        </button>
                    </div>
                {/each}
                <button type="button" onclick={addCriteria} class="mt-2 text-sm text-indigo-600 hover:text-indigo-900 font-medium">
                    + Add Criterion
                </button>
            </div>
            
            <div class="pt-4 flex justify-end gap-3">
                <Button variant="secondary" onclick={() => showCreateModal = false}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={isSubmitting}>Create Drive</Button>
            </div>
        </div>
    </form>
</Modal>
