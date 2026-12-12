/** Local coordinates relative to the approach heading. The hook stays at the origin. */
export function feedingPose(motion: string | undefined, wait: number, contact: number) {
  const arc = Math.sin(Math.PI * wait);
  switch (motion) {
    case "circle": {
      const angle = 2 * Math.PI * wait;
      return { side: .43 * (1 - Math.cos(angle)), forward: .43 * Math.sin(angle), turn: angle };
    }
    case "glide":
      return { side: .55 * arc, forward: .25 * Math.sin(2 * Math.PI * wait), turn: Math.PI * arc };
    case "inspect":
      return { side: .47 * arc, forward: -.22 * arc, turn: -.8 * arc };
    case "drag":
      return { side: .14 * contact, forward: -.08 * contact, turn: .4 * contact };
    case "peck":
      return { side: 0, forward: -.18 * arc * (1 - contact), turn: 0 };
    case "sink":
      return { side: 0, forward: -.09 * arc * (1 - contact), turn: 0 };
    default:
      return { side: 0, forward: 0, turn: 0 };
  }
}
