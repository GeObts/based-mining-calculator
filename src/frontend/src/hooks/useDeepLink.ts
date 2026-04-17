import { useMemo } from "react";
import type { HashUnit } from "../types";

const VALID_UNITS: HashUnit[] = ["MH/s", "GH/s", "TH/s", "PH/s", "EH/s"];

export interface DeepLinkParams {
  hash: number | null;
  unit: HashUnit | null;
}

export function useDeepLink(): DeepLinkParams {
  return useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const hashStr = params.get("hash");
    const unitStr = params.get("unit");

    const hash = hashStr ? Number.parseFloat(hashStr) : null;
    const unit =
      unitStr && VALID_UNITS.includes(unitStr as HashUnit)
        ? (unitStr as HashUnit)
        : null;

    return {
      hash: hash && Number.isFinite(hash) && hash > 0 ? hash : null,
      unit,
    };
  }, []);
}
