import OutCall "mo:caffeineai-http-outcalls/outcall";

actor {
  public query func transform(input : OutCall.TransformationInput) : async OutCall.TransformationOutput {
    OutCall.transform(input);
  };

  public func getPoolStatus() : async Text {
    try {
      await OutCall.httpGetRequest("https://api.basedmining.xyz/api/pool/status", [], transform);
    } catch (_) {
      "";
    };
  };

  public func getNetworkStatus() : async Text {
    try {
      await OutCall.httpGetRequest("https://api.basedmining.xyz/api/bitcoin/status", [], transform);
    } catch (_) {
      "";
    };
  };

  public func getBtcPrice() : async Text {
    try {
      await OutCall.httpGetRequest("https://mempool.space/api/v1/prices", [], transform);
    } catch (_) {
      "";
    };
  };

  public func getMinerStats(address : Text) : async Text {
    try {
      await OutCall.httpGetRequest("https://api.basedmining.xyz/api/pool/miner/" # address, [], transform);
    } catch (_) {
      "{}";
    };
  };
};
