import { BrowserRouter, Routes, Route } from 'react-router-dom'
import LoginPage from './pages/LoginPage.jsx'
import ChangePasswordPage from './pages/ChangePasswordPage.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import InterviewerDashboard from './pages/interviewer/InterviewerDashboard.jsx'
import CandidateDashboard from './pages/candidate/CandidateDashboard.jsx'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />

        {/* Admin routes */}
        <Route path="/admin" element={<AdminDashboard />} />

        {/* Interviewer routes */}
        <Route path="/interviewer" element={<InterviewerDashboard />} />

        {/* Candidate routes */}
        <Route path="/candidate" element={<CandidateDashboard />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
