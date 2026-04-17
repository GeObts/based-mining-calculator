import { useActor } from "@caffeineai/core-infrastructure";
import { useEffect, useRef, useState } from "react";
import { createActor } from "../backend";
import type {
  BtcPrice,
  LiveData,
  MinerLookupState,
  MinerStats,
  MinerWorker,
  NetworkStatus,
  PoolStatus,
} from "../types";

const REFRESH_INTERVAL = 30_000;
// Shorter retry cycle — try every 3s until actor is ready
const RETRY_INTERVAL = 3_000;

// Direct API URLs — fallback for development (will hit CORS in production)
const PRICE_URL = "https://mempool.space/api/v1/prices";

export function parsePoolStatus(raw: string): PoolStatus | null {
  if (!raw) return null;
  try {
    const json = JSON.parse(raw) as Record<string, unknown>;
    console.log("[useLiveData] pool status raw:", json);

    // Walk possible nested envelopes first
    const data =
      (json.data as Record<string, unknown>) ??
      (json.result as Record<string, unknown>) ??
      (json.pool as Record<string, unknown>) ??
      json;

    const hashrate =
      (data.hashrate_1m as number | undefined) ??
      (data.hashrate as number | undefined) ??
      (data.pool_hashrate as number | undefined) ??
      (data.hashrate1m as number | undefined) ??
      (data.hash_rate as number | undefined) ??
      (data.globalHashrate as number | undefined) ??
      (data.currentHashrate as number | undefined) ??
      0;

    const user_count =
      (data.user_count as number | undefined) ??
      (data.users as number | undefined) ??
      (data.miners as number | undefined) ??
      (data.active_miners as number | undefined) ??
      (data.online_miners as number | undefined) ??
      0;

    const worker_count =
      (data.worker_count as number | undefined) ??
      (data.workers as number | undefined) ??
      (data.workerCount as number | undefined) ??
      0;

    const block_count =
      (data.block_count as number | undefined) ??
      (data.blocks_found as number | undefined) ??
      (data.blockCount as number | undefined) ??
      (data.blocks as number | undefined) ??
      (data.totalBlocks as number | undefined) ??
      (data.solved as number | undefined) ??
      0;

    const accepted_shares =
      (data.accepted_shares as number | undefined) ??
      (data.acceptedShares as number | undefined) ??
      0;

    const rejected_shares =
      (data.rejected_shares as number | undefined) ??
      (data.rejectedShares as number | undefined) ??
      (data.rejected as number | undefined) ??
      0;

    const uptime_secs =
      (data.uptime_secs as number | undefined) ??
      (data.uptimeSecs as number | undefined) ??
      (data.uptime as number | undefined) ??
      0;

    // Direct luck field from API (percentage 0-100 or fraction 0-1)
    const luckRaw =
      (data.luck as number | undefined) ??
      (data.lucky_rate as number | undefined) ??
      (data.luck_percent as number | undefined) ??
      (data.pool_luck as number | undefined) ??
      null;

    return {
      hashrate_1m: hashrate,
      user_count,
      worker_count,
      block_count,
      accepted_shares,
      rejected_shares,
      uptime_secs,
      luck: luckRaw,
    };
  } catch (e) {
    console.error("[useLiveData] failed to parse pool status:", e, raw);
    return null;
  }
}

export function parseNetworkStatus(raw: string): NetworkStatus | null {
  if (!raw) return null;
  try {
    const json = JSON.parse(raw) as Record<string, unknown>;
    console.log("[useLiveData] network status raw:", json);

    // Walk possible nested envelopes first
    const data =
      (json.data as Record<string, unknown>) ??
      (json.result as Record<string, unknown>) ??
      (json.bitcoin as Record<string, unknown>) ??
      (json.network as Record<string, unknown>) ??
      json;

    const height =
      (data.height as number | undefined) ??
      (data.block_height as number | undefined) ??
      (data.blockHeight as number | undefined) ??
      (data.current_height as number | undefined) ??
      (data.bestHeight as number | undefined) ??
      (data.tipHeight as number | undefined) ??
      0;

    const network_difficulty =
      (data.network_difficulty as number | undefined) ??
      (data.difficulty as number | undefined) ??
      (data.networkDifficulty as number | undefined) ??
      (data.current_difficulty as number | undefined) ??
      0;

    const network_hashrate =
      (data.network_hashrate as number | undefined) ??
      (data.hashrate as number | undefined) ??
      (data.networkHashrate as number | undefined) ??
      (data.hash_rate as number | undefined) ??
      (data.network_hash_rate as number | undefined) ??
      (data.totalHashrate as number | undefined) ??
      (data.globalHashrate as number | undefined) ??
      (data.estimatedHashrate as number | undefined) ??
      0;

    const mempool_txs =
      (data.mempool_txs as number | undefined) ??
      (data.mempoolTxs as number | undefined) ??
      0;

    return { height, network_difficulty, network_hashrate, mempool_txs };
  } catch (e) {
    console.error("[useLiveData] failed to parse network status:", e, raw);
    return null;
  }
}

export function parseBtcPrice(raw: string): BtcPrice | null {
  if (!raw) return null;
  try {
    const json = JSON.parse(raw) as Record<string, unknown>;
    const usd =
      (json.USD as number | undefined) ??
      (json.usd as number | undefined) ??
      (json.price as number | undefined) ??
      0;
    return { USD: usd };
  } catch (e) {
    console.error("[useLiveData] failed to parse btc price:", e, raw);
    return null;
  }
}

/**
 * Parse the miner stats response from getMinerStats(address).
 * The basedmining.xyz API at /api/pool/miner/{address} may return a variety
 * of field names — we handle all known variants defensively.
 */
export function parseMinerStats(raw: string): MinerStats | null {
  if (!raw || raw === "{}" || raw === "null") return null;
  try {
    const json = JSON.parse(raw) as Record<string, unknown>;
    console.log("[useLiveData] miner stats raw:", json);

    // Walk possible nested envelopes
    const data =
      (json.data as Record<string, unknown>) ??
      (json.result as Record<string, unknown>) ??
      (json.miner as Record<string, unknown>) ??
      (json.user as Record<string, unknown>) ??
      (json.worker as Record<string, unknown>) ??
      json;

    // Hashrate: prefer 1-minute window, fall back to any rate field
    const hashrate =
      (data.hashrate_1m as number | undefined) ??
      (data.hashrate_5m as number | undefined) ??
      (data.hashrate as number | undefined) ??
      (data.hash_rate as number | undefined) ??
      (data.currentHashrate as number | undefined) ??
      (data.current_hashrate as number | undefined) ??
      (data.workerHashrate as number | undefined) ??
      0;

    // Worker count
    const workerCountRaw =
      data.worker_count ?? data.workerCount ?? data.workers;
    let workerCount = 0;
    if (typeof workerCountRaw === "number") {
      workerCount = workerCountRaw;
    } else if (Array.isArray(workerCountRaw)) {
      workerCount = (workerCountRaw as unknown[]).length;
    }

    // Parse individual workers if present
    const workersRaw = data.workers ?? data.worker_list ?? data.workerList;
    const workers: MinerWorker[] = [];
    if (Array.isArray(workersRaw)) {
      for (const w of workersRaw as Record<string, unknown>[]) {
        workers.push({
          name:
            (w.name as string | undefined) ??
            (w.worker_name as string | undefined) ??
            (w.id as string | undefined) ??
            "unknown",
          hashrate:
            (w.hashrate as number | undefined) ??
            (w.hash_rate as number | undefined) ??
            0,
          lastSeen:
            (w.last_seen as number | undefined) ??
            (w.lastSeen as number | undefined) ??
            (w.last_share as number | undefined) ??
            null,
        });
      }
      // Sync worker count if we have the array but not a count field
      if (workerCount === 0 && workers.length > 0) {
        workerCount = workers.length;
      }
    }

    const lastShareTime =
      (data.last_share_time as number | undefined) ??
      (data.lastShareTime as number | undefined) ??
      (data.last_seen as number | undefined) ??
      (data.lastSeen as number | undefined) ??
      null;

    const acceptedShares =
      (data.accepted_shares as number | undefined) ??
      (data.acceptedShares as number | undefined) ??
      0;

    const rejectedShares =
      (data.rejected_shares as number | undefined) ??
      (data.rejectedShares as number | undefined) ??
      0;

    const pendingBalance =
      (data.pending_balance as number | undefined) ??
      (data.pendingBalance as number | undefined) ??
      (data.balance as number | undefined) ??
      null;

    return {
      hashrate,
      workerCount,
      workers,
      lastShareTime,
      acceptedShares,
      rejectedShares,
      pendingBalance,
    };
  } catch (e) {
    console.error("[useLiveData] failed to parse miner stats:", e, raw);
    return null;
  }
}

/** Fetch BTC price directly from mempool.space (different domain — usually not CORS blocked) */
async function fetchPriceDirect(): Promise<BtcPrice | null> {
  try {
    const r = await fetch(PRICE_URL);
    const text = await r.text();
    return parseBtcPrice(text);
  } catch {
    return null;
  }
}

export function useLiveData(): LiveData {
  const { actor, isFetching } = useActor(createActor);

  const [data, setData] = useState<LiveData>({
    poolStatus: null,
    networkStatus: null,
    btcPrice: null,
    lastUpdated: null,
  });

  // Keep stable refs so interval callbacks always have the latest values
  const dataRef = useRef(data);
  dataRef.current = data;

  const actorRef = useRef(actor);
  actorRef.current = actor;

  const isFetchingRef = useRef(isFetching);
  isFetchingRef.current = isFetching;

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let retryTimer: ReturnType<typeof setInterval> | null = null;

    function stopAll() {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (retryTimer) clearInterval(retryTimer);
    }

    async function fetchViaActor() {
      const currentActor = actorRef.current;
      if (!currentActor) return false;

      const prev = dataRef.current;
      const [poolResult, networkResult, priceResult] = await Promise.allSettled(
        [
          currentActor.getPoolStatus(),
          currentActor.getNetworkStatus(),
          currentActor.getBtcPrice(),
        ],
      );

      if (cancelled) return true;

      console.log("[useLiveData] actor results:", {
        pool: poolResult.status,
        network: networkResult.status,
        price: priceResult.status,
      });

      const poolStatus =
        poolResult.status === "fulfilled"
          ? (parsePoolStatus(poolResult.value) ?? prev.poolStatus)
          : prev.poolStatus;

      const networkStatus =
        networkResult.status === "fulfilled"
          ? (parseNetworkStatus(networkResult.value) ?? prev.networkStatus)
          : prev.networkStatus;

      let btcPrice =
        priceResult.status === "fulfilled"
          ? (parseBtcPrice(priceResult.value) ?? prev.btcPrice)
          : prev.btcPrice;

      // If actor didn't return price, try direct mempool.space fetch as supplement
      if (!btcPrice) {
        btcPrice = (await fetchPriceDirect()) ?? prev.btcPrice;
      }

      if (!cancelled) {
        setData({
          poolStatus,
          networkStatus,
          btcPrice,
          lastUpdated: new Date(),
        });
      }
      return true;
    }

    function startPolling() {
      if (cancelled) return;
      // Clear any pending retry timer
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = null;
      }
      // Fetch immediately, then poll
      void fetchViaActor();
      pollTimer = setInterval(() => void fetchViaActor(), REFRESH_INTERVAL);
    }

    if (actor && !isFetching) {
      // Actor is ready — start polling immediately
      startPolling();
    } else {
      // Actor not yet ready — retry every 3s checking for actor
      retryTimer = setInterval(() => {
        if (actorRef.current && !isFetchingRef.current) {
          startPolling();
        }
      }, RETRY_INTERVAL);

      // Also try direct BTC price fetch immediately (mempool.space usually allows CORS)
      void fetchPriceDirect().then((price) => {
        if (!cancelled && price) {
          setData((prev) => ({
            ...prev,
            btcPrice: price,
            lastUpdated: new Date(),
          }));
        }
      });
    }

    return stopAll;
  }, [actor, isFetching]);

  return data;
}

/**
 * Hook to look up a miner's stats from the Based Mining pool by BTC address.
 * Uses the same actor instance lifecycle but performs a one-shot lookup when
 * `lookup(address)` is called, rather than polling.
 */
export function useMinerLookup() {
  const { actor, isFetching } = useActor(createActor);
  const actorRef = useRef(actor);
  actorRef.current = actor;
  const isFetchingRef = useRef(isFetching);
  isFetchingRef.current = isFetching;

  const [state, setState] = useState<MinerLookupState>({ status: "idle" });

  async function lookup(address: string): Promise<MinerStats | null> {
    const trimmed = address.trim();
    if (!trimmed) return null;

    setState({ status: "loading" });

    // Wait up to 8s for actor to be ready
    let waited = 0;
    while ((!actorRef.current || isFetchingRef.current) && waited < 8000) {
      await new Promise((r) => setTimeout(r, 200));
      waited += 200;
    }

    const currentActor = actorRef.current;
    if (!currentActor) {
      setState({
        status: "error",
        message: "Backend not ready — please try again in a moment",
      });
      return null;
    }

    try {
      const raw = await currentActor.getMinerStats(trimmed);
      console.log("[useMinerLookup] raw response:", raw);

      if (!raw || raw === "{}" || raw === "null" || raw === "") {
        setState({
          status: "not_found",
          message: "Address not found on Based Mining pool",
        });
        return null;
      }

      const stats = parseMinerStats(raw);
      if (!stats) {
        setState({
          status: "not_found",
          message: "Address not found on Based Mining pool",
        });
        return null;
      }

      if (stats.hashrate === 0 && stats.workerCount === 0) {
        setState({
          status: "not_found",
          message: "No active hashrate for this address on Based Mining pool",
        });
        return null;
      }

      setState({ status: "found", stats });
      return stats;
    } catch (e) {
      console.error("[useMinerLookup] error:", e);
      setState({
        status: "error",
        message: "Failed to fetch miner stats — please try again",
      });
      return null;
    }
  }

  function reset() {
    setState({ status: "idle" });
  }

  return { state, lookup, reset };
}
