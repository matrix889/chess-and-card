import { Navigate, Route, Routes } from "react-router-dom";
import { AuthPage } from "@/features/auth/auth-page";
import { LobbyPage } from "@/features/lobby/lobby-page";
import { RoomPage } from "@/features/game-room/room-page";
import { GameSessionPage } from "@/features/match/game-session-page";
import { ProfilePage } from "@/features/profile/profile-page";
import { ResponsiveShell } from "@/shared/components/responsive-shell";
import { getStoredToken } from "@/lib/session";

export function AppRouter(): React.JSX.Element {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/" element={<Protected><ResponsiveShell><LobbyPage /></ResponsiveShell></Protected>} />
      <Route path="/room/:code" element={<Protected><ResponsiveShell><RoomPage /></ResponsiveShell></Protected>} />
      <Route path="/match/:id" element={<Protected><ResponsiveShell><GameSessionPage /></ResponsiveShell></Protected>} />
      <Route path="/profile" element={<Protected><ResponsiveShell><ProfilePage /></ResponsiveShell></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Protected({ children }: { children: React.ReactNode }): React.JSX.Element {
  return getStoredToken() ? <>{children}</> : <Navigate to="/login" replace />;
}
