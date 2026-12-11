<script>
    import { page } from '$app/state';
    let { children } = $props();
</script>

<div class="min-h-screen bg-gray-100">
    <nav class="bg-indigo-600 border-b border-indigo-700">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="flex items-center justify-between h-16">
                <div class="flex items-center">
                    <div class="flex-shrink-0">
                        <span class="text-white font-bold text-xl">Convgo Admin</span>
                    </div>
                </div>
                <div>
                    <div class="ml-4 flex items-center md:ml-6">
                        <span class="text-white mr-4">{page.data.user?.email}</span>
                        <form method="POST" action="?/logout">
                            <button type="submit" class="bg-indigo-700 hover:bg-indigo-800 text-white px-3 py-2 rounded-md text-sm font-medium">
                                Logout
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    </nav>

    <main>
        <div class="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
            {@render children()}
        </div>
    </main>
</div>
