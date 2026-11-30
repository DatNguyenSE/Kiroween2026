import { cornerWeb } from "../landing/cobweb";

/** A still cobweb in the top-right corner of the Dread creator. Decorative. */
export function CornerWeb() {
  const size = 260;
  const web = cornerWeb(size, 5);
  return (
    <svg className="cr-web" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      {web.spokes.map((d, i) => (
        <path key={`s${i}`} d={d} className="cr-spoke" />
      ))}
      {web.rings.flat().map((d, i) => (
        <path key={`r${i}`} d={d} />
      ))}
    </svg>
  );
}
