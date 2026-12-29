import { file } from "./store";
import type { NetworkId } from "../../../agent/src/treasury/crosschain";

/** Each network's own logo, as it publishes it: never recoloured or redrawn. Sources in public/networks/SOURCES.md. */
export const NetworkLogo = ({ id, size }: { id: NetworkId; size: number }) => (
  <img className="ub-net" src={file(`networks/${id}.svg`)} alt="" width={size} height={size} />
);
