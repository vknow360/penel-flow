<script>
    import { enhance } from '$app/forms';

    let { form } = $props();
    let isLoading = $state(false);
</script>

<svelte:head>
    <title>Change Password - Convgo</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
    <div class="sm:mx-auto sm:w-full sm:max-w-md">
        <h2 class="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Change Your Password
        </h2>
        <p class="mt-2 text-center text-sm text-gray-600">
            Please update your password to continue.
        </p>
    </div>

    <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div class="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
            <form class="space-y-6" method="POST" use:enhance={() => {
                isLoading = true;
                return async ({ update }) => {
                    await update();
                    isLoading = false;
                };
            }}>
                {#if form?.error}
                    <div class="bg-red-50 p-4 rounded-md">
                        <p class="text-sm text-red-700">{form.error}</p>
                    </div>
                {/if}

                <div>
                    <label for="currentPassword" class="block text-sm font-medium text-gray-700">Current Password</label>
                    <div class="mt-1">
                        <input id="currentPassword" name="currentPassword" type="password" required
                               class="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm">
                    </div>
                    {#if form?.errors?.currentPassword}
                        <p class="mt-1 text-sm text-red-600">{form.errors.currentPassword[0]}</p>
                    {/if}
                </div>

                <div>
                    <label for="newPassword" class="block text-sm font-medium text-gray-700">New Password</label>
                    <div class="mt-1">
                        <input id="newPassword" name="newPassword" type="password" required
                               class="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm">
                    </div>
                    {#if form?.errors?.newPassword}
                        <p class="mt-1 text-sm text-red-600">{form.errors.newPassword[0]}</p>
                    {/if}
                </div>

                <div>
                    <button type="submit" disabled={isLoading}
                            class="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50">
                        {isLoading ? 'Updating...' : 'Update Password'}
                    </button>
                </div>
            </form>
        </div>
    </div>
</div>
