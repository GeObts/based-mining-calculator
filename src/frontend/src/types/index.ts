export interface PoolStatus {
  hashrate_1m: number;
  user_count: number;
  worker_count: number;
  block_count: number;
  accepted_shares: number;
  rejected_shares: number;
  uptime_secs: number;
  luck: number | null;
}

export interface NetworkStatus {
  height: number;
  network_difficulty: number;
  network_hashrate: number;
  mempool_txs: number;
}

export interface BtcPrice {
  USD: number;
}

export interface LiveData {
  poolStatus: PoolStatus | null;
  networkStatus: NetworkStatus | null;
  btcPrice: BtcPrice | null;
  lastUpdated: Date | null;
}

export type HashUnit = "MH/s" | "GH/s" | "TH/s" | "PH/s" | "EH/s";

export interface CalculatorState {
  hashrate: number;
  unit: HashUnit;
  btcAddress: string;
  hasCalculated: boolean;
}

export interface OddsResult {
  p_you: number;
  soloOdds: number;
  oddsPerDay: number;
  oddsPerYear: number;
  soloExpectedDays: number;
  soloProbPerDay: number;
  blockReward: number;
  userHashrateHs: number;
}

/** Stats returned by getMinerStats for a specific BTC address on the pool */
export interface MinerStats {
  /** Raw hashrate in H/s (pulled from multiple possible field names) */
  hashrate: number;
  /** Number of workers / rigs connected */
  workerCount: number;
  /** Worker details if available */
  workers: MinerWorker[];
  /** Last share time (unix timestamp seconds) */
  lastShareTime: number | null;
  /** Total shares accepted */
  acceptedShares: number;
  /** Total shares rejected */
  rejectedShares: number;
  /** Pending balance in BTC */
  pendingBalance: number | null;
}

export interface MinerWorker {
  name: string;
  hashrate: number;
  lastSeen: number | null;
}

export type MinerLookupState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "found"; stats: MinerStats }
  | { status: "not_found"; message: string }
  | { status: "error"; message: string };
