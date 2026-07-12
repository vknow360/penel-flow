function InterviewerDashboard() {
  return (
    <div className="min-h-screen bg-bg-primary p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-2">Interviewer Dashboard</h1>
        <p className="text-gray-400 mb-8">Your assigned panels and interviews</p>

        <div className="bg-bg-secondary border border-border-default rounded-xl p-6">
          <p className="text-gray-500 text-center text-sm">No panels assigned yet. Coming in Phase 3.</p>
        </div>
      </div>
    </div>
  )
}

export default InterviewerDashboard
