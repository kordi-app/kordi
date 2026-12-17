export const LIGHTS = ["studio", "dusk", "night"] as const;
export type Light = (typeof LIGHTS)[number];
export const RIG = {
  studio: { environment: 0.24, backdrop: "#303943", floor: "#424c56", sky: "#ffffff", ground: "#afafbd", hemi: 1.65, key: "#fff2dd", strength: 2.25, rim: "#cce6ff", glow: 0 },
  dusk: { environment: 0.18, backdrop: "#45323d", floor: "#5c454d", sky: "#ffcaab", ground: "#6e4255", hemi: 0.95, key: "#ffab6c", strength: 2, rim: "#bcb0ff", glow: 0.35 },
  night: { environment: 0.13, backdrop: "#161c30", floor: "#242c45", sky: "#9ab1ff", ground: "#41345c", hemi: 0.55, key: "#a9c4ff", strength: 0.68, rim: "#9b9fff", glow: 1 },
};
