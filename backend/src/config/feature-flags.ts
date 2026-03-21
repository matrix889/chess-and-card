export interface FeatureFlags {
  gamePhases: Record<string, "P1" | "P2" | "P3">;
  modes: {
    ai: boolean;
    local: boolean;
    online: boolean;
  };
}

export const featureFlags: FeatureFlags = {
  gamePhases: {
    landlord: "P1",
    "chinese-chess": "P1",
    gomoku: "P1",
    chess: "P2",
    shogi: "P2",
    guandan: "P3"
  },
  modes: {
    ai: true,
    local: true,
    online: true
  }
};
