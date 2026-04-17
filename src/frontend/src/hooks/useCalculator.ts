import { useMemo } from "react";
import type { HashUnit, OddsResult } from "../types";

const UNIT_MULTIPLIERS: Record<HashUnit, number> = {
  "MH/s": 1e6,
  "GH/s": 1e9,
  "TH/s": 1e12,
  "PH/s": 1e15,
  "EH/s": 1e18,
};

const BLOCKS_PER_DAY = 144;

export function useCalculator(
  hashrate: number,
  unit: HashUnit,
  networkHashrate: number | null,
  blockHeight: number | null,
): OddsResult | null {
  return useMemo(() => {
    if (!networkHashrate || networkHashrate <= 0 || hashrate <= 0) return null;

    const userHashrateHs = hashrate * UNIT_MULTIPLIERS[unit];
    const p_you = userHashrateHs / networkHashrate;

    if (p_you <= 0) return null;

    const soloOdds = 1 / p_you;
    const oddsPerDay = soloOdds / BLOCKS_PER_DAY;
    const oddsPerYear = soloOdds / (BLOCKS_PER_DAY * 365);
    const soloExpectedDays = 1 / (p_you * BLOCKS_PER_DAY);
    const soloProbPerDay = 1 - (1 - p_you) ** BLOCKS_PER_DAY;

    const halvings = blockHeight ? Math.floor(blockHeight / 210_000) : 3;
    const blockReward = 50 / 2 ** halvings;

    return {
      p_you,
      soloOdds,
      oddsPerDay,
      oddsPerYear,
      soloExpectedDays,
      soloProbPerDay,
      blockReward,
      userHashrateHs,
    };
  }, [hashrate, unit, networkHashrate, blockHeight]);
}

export function getUnitMultiplier(unit: HashUnit): number {
  return UNIT_MULTIPLIERS[unit];
}

export function bestFitUnit(hashHs: number): { value: number; unit: HashUnit } {
  const units: HashUnit[] = ["EH/s", "PH/s", "TH/s", "GH/s", "MH/s"];
  for (const u of units) {
    const val = hashHs / UNIT_MULTIPLIERS[u];
    if (val >= 1) return { value: val, unit: u };
  }
  return { value: hashHs / UNIT_MULTIPLIERS["MH/s"], unit: "MH/s" };
}

export function formatOdds(n: number): string {
  return Math.round(n).toLocaleString();
}

export function formatExpectedTime(days: number): string {
  if (days < 1 / 24) return `${Math.round(days * 24 * 60)} min`;
  if (days < 1) return `${(days * 24).toFixed(1)}h`;
  if (days < 365) return `${Math.round(days)}d`;
  const years = days / 365;
  if (years >= 1000) return `${(years / 1000).toFixed(1)}k yrs`;
  return `${years.toFixed(1)} yrs`;
}

export function formatHashrate(hs: number): string {
  const { value, unit } = bestFitUnit(hs);
  return `${value.toFixed(2)} ${unit}`;
}
