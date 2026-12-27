import { Routes, Route, Navigate } from 'react-router-dom'
import RequireAuth from './components/RequireAuth.jsx'
import Login from './pages/Login.jsx'
import SetPassword from './pages/SetPassword.jsx'
import Home from './pages/Home.jsx'
import CreateTracker from './pages/CreateTracker.jsx'
import EditTracker from './pages/EditTracker.jsx'
import Entry from './pages/Entry.jsx'
import History from './pages/History.jsx'
import Me from './pages/Me.jsx'
import Prescriptions from './pages/Prescriptions.jsx'
import PrescriptionEdit from './pages/PrescriptionEdit.jsx'
import Settings from './pages/Settings.jsx'
import Stats from './pages/Stats.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/set-password" element={<SetPassword />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/new"
        element={
          <RequireAuth>
            <CreateTracker />
          </RequireAuth>
        }
      />
      <Route
        path="/edit/:slug"
        element={
          <RequireAuth>
            <EditTracker />
          </RequireAuth>
        }
      />
      <Route
        path="/log/:slug"
        element={
          <RequireAuth>
            <Entry />
          </RequireAuth>
        }
      />
      <Route
        path="/history"
        element={
          <RequireAuth>
            <History />
          </RequireAuth>
        }
      />
      <Route
        path="/me"
        element={
          <RequireAuth>
            <Me />
          </RequireAuth>
        }
      />
      <Route
        path="/prescriptions"
        element={
          <RequireAuth>
            <Prescriptions />
          </RequireAuth>
        }
      />
      <Route
        path="/prescriptions/new"
        element={
          <RequireAuth>
            <PrescriptionEdit />
          </RequireAuth>
        }
      />
      <Route
        path="/prescriptions/:id"
        element={
          <RequireAuth>
            <PrescriptionEdit />
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <Settings />
          </RequireAuth>
        }
      />
      <Route
        path="/stats"
        element={
          <RequireAuth>
            <Stats />
          </RequireAuth>
        }
      />
      {/* Unknown paths fall back to home (which itself guards to /login). */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
