import { Navigate, Route, Routes, useParams } from 'react-router';
import { RequireAdmin, RequireAuth, useAuth } from './auth/AuthContext';
import PuzzlesScreen from './admin/PuzzlesScreen';
import PuzzleEditScreen from './admin/PuzzleEditScreen';
import JoinScreen from './screens/JoinScreen';
import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import HomeScreen from './screens/HomeScreen';
import RoomScreen from './screens/RoomScreen';
import SoloGame from './screens/SoloGame';
import LeaderboardScreen from './screens/LeaderboardScreen';

/** Account holders get the home screen; guests join (another) game with a PIN. */
function Home() {
  const { user } = useAuth();
  return user?.is_guest ? <JoinScreen /> : <HomeScreen />;
}

/** Signed out, a room link (e.g. the host's QR code) opens the join screen with the PIN filled in. */
function RoomRoute() {
  const { code } = useParams();
  return (
    <RequireAuth redirectTo={`/?pin=${encodeURIComponent(code)}`}>
      <RoomScreen />
    </RequireAuth>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route path="/signup" element={<SignupScreen />} />
      <Route path="/solo" element={<SoloGame />} />
      <Route
        path="/"
        element={
          <RequireAuth fallback={<JoinScreen />}>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/room/:code"
        element={<RoomRoute />}
      />
      <Route
        path="/leaderboard"
        element={
          <RequireAuth>
            <LeaderboardScreen />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/puzzles"
        element={
          <RequireAdmin>
            <PuzzlesScreen />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/puzzles/new"
        element={
          <RequireAdmin>
            <PuzzleEditScreen />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/puzzles/:id"
        element={
          <RequireAdmin>
            <PuzzleEditScreen />
          </RequireAdmin>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
