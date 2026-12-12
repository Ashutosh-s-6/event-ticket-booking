import { Link } from "react-router-dom";

export function Brand() {
  return <Link className="brand" to="/" aria-label="Weekend home"><span className="brand-mark" aria-hidden="true">w</span> weekend<span className="brand-dot" aria-hidden="true">.</span></Link>;
}
