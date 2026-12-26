import { Suspense } from 'react';
import { Navigate, Route, Routes, useParams, useSearchParams } from 'react-router';
import { RequireAdmin, RequireAuth, useAuth } from './auth/AuthContext';
import LandingPage from './landing/LandingPage';
import TopBar from './components/TopBar';
import BottomNav from './components/BottomNav';
import HowToPlayDialog from './howto/HowToPlayDialog';
import JoinScreen from './screens/JoinScreen';
import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import HomeScreen from './screens/HomeScreen';
import OfflineBanner from './offline/OfflineBanner';
import RequireOnline from './offline/RequireOnline';
import UpdateToast from './pwa/UpdateToast';
import { lazyScreen } from './pwa/freshness';

// Loaded on demand, so the front page doesn't download the game, sockets or admin.
// lazyScreen: if a phone on an old version can't find a screen's file, it
// switches to the new version instead of failing.
const RoomScreen = lazyScreen(() => import('./screens/RoomScreen'));
const SoloGame = lazyScreen(() => import('./screens/SoloGame'));
const DailyScreen = lazyScreen(() => import('./screens/DailyScreen'));
const ChallengeScreen = lazyScreen(() => import('./screens/ChallengeScreen'));
const LeaderboardScreen = lazyScreen(() => import('./screens/LeaderboardScreen'));
const PracticeScreen = lazyScreen(() => import('./screens/PracticeScreen'));
const PuzzlesScreen = lazyScreen(() => import('./admin/PuzzlesScreen'));
const PuzzleEditScreen = lazyScreen(() => import('./admin/PuzzleEditScreen'));
const AdminOverviewScreen = lazyScreen(() => import('./admin/AdminOverviewScreen'));
const AdminDailyScreen = lazyScreen(() => import('./admin/AdminDailyScreen'));
const AdminPlayersScreen = lazyScreen(() => import('./admin/AdminPlayersScreen'));
const AdminPlayerScreen = lazyScreen(() => import('./admin/AdminPlayerScreen'));
const AdminReportsScreen = lazyScreen(() => import('./admin/AdminReportsScreen'));
const AdminLogScreen = lazyScreen(() => import('./admin/AdminLogScreen'));
const AdminCompetitionsScreen = lazyScreen(() => import('./admin/AdminCompetitionsScreen'));
const AdminCompetitionScreen = lazyScreen(() => import('./admin/AdminCompetitionScreen'));
const AdminGroupsScreen = lazyScreen(() => import('./admin/AdminGroupsScreen'));
const AdminBrandsScreen = lazyScreen(() => import('./admin/AdminBrandsScreen'));
const AdminSponsoredGamesScreen = lazyScreen(() => import('./admin/AdminSponsoredGamesScreen'));
const AdminSponsoredScreen = lazyScreen(() => import('./admin/AdminSponsoredScreen'));
const SponsoredGamesScreen = lazyScreen(() => import('./screens/SponsoredGamesScreen'));
const SponsoredScreen = lazyScreen(() => import('./screens/SponsoredScreen'));
const CompetitionsScreen = lazyScreen(() => import('./screens/CompetitionsScreen'));
const CompetitionScreen = lazyScreen(() => import('./screens/CompetitionScreen'));
const ProfileScreen = lazyScreen(() => import('./screens/ProfileScreen'));

/** Accounts and guests get the home screen (guests without account-only stats). A guest opening /?pin=CODE gets the join form. */
function Home() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return user?.is_guest && params.has('pin') ? <JoinScreen /> : <HomeScreen />;
}

/** Signed out: the landing page, or straight to the join form when a room link brought a PIN. */
function SignedOutFront() {
  const [params] = useSearchParams();
  return params.has('pin') ? <JoinScreen /> : <LandingPage />;
}

/** The join form, for visitors and guests ("Play now as guest"); account holders join from home. */
function JoinRoute() {
  const { user } = useAuth();
  return user?.is_guest ? <JoinScreen /> : <Navigate to="/" replace />;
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
    <>
      <OfflineBanner />
      <TopBar />
      <Suspense fallback={<p className="screen-message">Loading…</p>}>
        <AppRoutes />
      </Suspense>
      <BottomNav />
      <HowToPlayDialog />
      <UpdateToast />
    </>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route path="/signup" element={<SignupScreen />} />
      <Route
        path="/solo"
        element={
          <RequireOnline what="Solo">
            <SoloGame />
          </RequireOnline>
        }
      />
      {/* Offline practice: open to everyone, works with no connection. */}
      <Route path="/practice" element={<PracticeScreen />} />
      {/* Open to everyone: only accounts earn stars and keep a streak. */}
      <Route
        path="/daily"
        element={
          <RequireOnline what="The daily puzzle">
            <DailyScreen />
          </RequireOnline>
        }
      />
      {/* Team competitions: anyone can look; playing needs an account. */}
      <Route
        path="/competitions"
        element={
          <RequireOnline what="Competitions">
            <CompetitionsScreen />
          </RequireOnline>
        }
      />
      <Route
        path="/competitions/:code"
        element={
          <RequireOnline what="A competition">
            <CompetitionScreen />
          </RequireOnline>
        }
      />
      {/* Sponsored games: anyone can look; playing needs an account. */}
      <Route
        path="/sponsored"
        element={
          <RequireOnline what="Sponsored games">
            <SponsoredGamesScreen />
          </RequireOnline>
        }
      />
      <Route
        path="/sponsored/:code"
        element={
          <RequireOnline what="A sponsored game">
            <SponsoredScreen />
          </RequireOnline>
        }
      />
      {/* Challenge links: anyone can play, signed-out friends as guests. */}
      <Route
        path="/c/:code"
        element={
          <RequireOnline what="A challenge">
            <ChallengeScreen />
          </RequireOnline>
        }
      />
      <Route
        path="/"
        element={
          <RequireAuth fallback={<SignedOutFront />}>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/join"
        element={
          <RequireAuth fallback={<JoinScreen />}>
            <JoinRoute />
          </RequireAuth>
        }
      />
      <Route
        path="/room/:code"
        element={
          <RequireOnline what="A room">
            <RoomRoute />
          </RequireOnline>
        }
      />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <ProfileScreen />
          </RequireAuth>
        }
      />
      <Route
        path="/leaderboard"
        element={
          <RequireOnline what="The leaderboard">
            <RequireAuth>
              <LeaderboardScreen />
            </RequireAuth>
          </RequireOnline>
        }
      />
      {[
        ['/admin', AdminOverviewScreen],
        ['/admin/daily', AdminDailyScreen],
        ['/admin/players', AdminPlayersScreen],
        ['/admin/players/:id', AdminPlayerScreen],
        ['/admin/reports', AdminReportsScreen],
        ['/admin/log', AdminLogScreen],
        ['/admin/competitions', AdminCompetitionsScreen],
        ['/admin/competitions/new', AdminCompetitionScreen],
        ['/admin/competitions/:id', AdminCompetitionScreen],
        ['/admin/groups', AdminGroupsScreen],
        ['/admin/brands', AdminBrandsScreen],
        ['/admin/sponsored', AdminSponsoredGamesScreen],
        ['/admin/sponsored/new', AdminSponsoredScreen],
        ['/admin/sponsored/:id', AdminSponsoredScreen],
      ].map(([path, Screen]) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireOnline what="The admin area">
              <RequireAdmin>
                <Screen />
              </RequireAdmin>
            </RequireOnline>
          }
        />
      ))}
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
