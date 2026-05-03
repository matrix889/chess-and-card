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
    gomoku: "P1",
    renju: "P2",
    draughts: "P2"
  },
  modes: {
    ai: true,
    local: true,
    online: true
  }
};
