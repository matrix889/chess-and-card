import { Navigate, Route, Routes } from "react-router-dom";
import { ResponsiveShell } from "@/shared/components/responsive-shell";
import { LobbyPage } from "@/features/lobby/lobby-page";
import { RoomPage } from "@/features/game-room/room-page";
import { GameSessionPage } from "@/features/match/game-session-page";
import { ProfilePage } from "@/features/profile/profile-page";

export function AppRouter(): React.JSX.Element {
  return (
    <ResponsiveShell>
      <Routes>
        <Route path="/" element={<LobbyPage />} />
        <Route path="/room" element={<RoomPage />} />
        <Route path="/session" element={<GameSessionPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ResponsiveShell>
  );
}
