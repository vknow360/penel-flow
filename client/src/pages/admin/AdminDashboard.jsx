function AdminDashboard() {
  return (
    <div className="min-h-screen bg-bg-primary p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold mb-2">Admin Dashboard</h1>
        <p className="text-gray-400 mb-8">Manage drives, panels, users, and evaluations</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-bg-secondary border border-border-default rounded-xl p-6">
            <p className="text-gray-400 text-sm">Total Drives</p>
            <p className="text-3xl font-bold mt-1">—</p>
          </div>
          <div className="bg-bg-secondary border border-border-default rounded-xl p-6">
            <p className="text-gray-400 text-sm">Active Panels</p>
            <p className="text-3xl font-bold mt-1">—</p>
          </div>
          <div className="bg-bg-secondary border border-border-default rounded-xl p-6">
            <p className="text-gray-400 text-sm">Total Users</p>
            <p className="text-3xl font-bold mt-1">—</p>
          </div>
        </div>

        <p className="text-gray-500 text-center mt-12 text-sm">Full dashboard coming in Phase 3</p>
      </div>
    </div>
  )
}

export default AdminDashboard
