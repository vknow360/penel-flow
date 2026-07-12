function CandidateDashboard() {
  return (
    <div className="min-h-screen bg-bg-primary p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-2">Candidate Dashboard</h1>
        <p className="text-gray-400 mb-8">Your interview schedule and queue status</p>

        <div className="bg-bg-secondary border border-border-default rounded-xl p-6">
          <p className="text-gray-500 text-center text-sm">No interviews scheduled yet. Coming in Phase 3.</p>
        </div>
      </div>
    </div>
  )
}

export default CandidateDashboard
