/**
 * Privacy-conscious local IP intelligence classifier.
 * Never calls paid external APIs or leaks user data externally.
 * Clearly distinguishes RFC 5737 documentation/test IPs and Tor/exit simulation ranges.
 */

export interface IpIntelligence {
  ipAddress: string;
  reputation: "CLEAN" | "SUSPICIOUS" | "MALICIOUS" | "TOR_EXIT" | "INTERNAL_TEST";
  country: string;
  city: string;
  isp: string;
  isCampusSubnet: boolean;
  isAnomalous: boolean;
  note: string;
}

const KNOWN_SUSPICIOUS_PREFIXES: Array<{
  prefix: string;
  reputation: IpIntelligence["reputation"];
  country: string;
  city: string;
  isp: string;
  note: string;
}> = [
  {
    prefix: "185.220.",
    reputation: "TOR_EXIT",
    country: "Anonymous Overlay (Sim)",
    city: "Tor Exit Node",
    isp: "Simulated Anonymizer Network",
    note: "Simulated Tor exit relay range commonly linked to credential stuffing",
  },
  {
    prefix: "198.51.100.",
    reputation: "SUSPICIOUS",
    country: "External / Unrecognized (RFC 5737)",
    city: "TEST-NET-2",
    isp: "Simulated Remote Host",
    note: "Documentation test range used for external threat simulation",
  },
  {
    prefix: "203.0.113.",
    reputation: "MALICIOUS",
    country: "High-Risk External (RFC 5737)",
    city: "TEST-NET-3",
    isp: "Simulated Botnet Proxy",
    note: "High-risk simulated attack source IP range",
  },
  {
    prefix: "45.155.",
    reputation: "MALICIOUS",
    country: "Bulletproof Hosting (Sim)",
    city: "External Proxy",
    isp: "Simulated Cloud Scanner",
    note: "Flagged simulated scanner/brute-force prefix",
  },
  {
    prefix: "192.0.2.",
    reputation: "SUSPICIOUS",
    country: "External / Unrecognized (RFC 5737)",
    city: "TEST-NET-1",
    isp: "Simulated VPN Gateway",
    note: "Unrecognized external VPN gateway (RFC 5737 test range)",
  },
  {
    prefix: "91.240.",
    reputation: "MALICIOUS",
    country: "External Threat Feed (Sim)",
    city: "Eastern Hub",
    isp: "Simulated Hosting ASN",
    note: "Simulated threat-intel flagged source address",
  },
];

export function classifyIp(ipAddress: string): IpIntelligence {
  const ip = (ipAddress || "").trim();

  if (ip === "127.0.0.1" || ip === "::1" || ip === "localhost") {
    return {
      ipAddress: ip,
      reputation: "INTERNAL_TEST",
      country: "Localhost",
      city: "Loopback",
      isp: "Institution Local Host",
      isCampusSubnet: true,
      isAnomalous: false,
      note: "Local loopback development address",
    };
  }

  if (ip.startsWith("10.") || ip.startsWith("172.16.") || ip.startsWith("192.168.")) {
    return {
      ipAddress: ip,
      reputation: "CLEAN",
      country: "Campus LAN",
      city: "Institutional Subnet",
      isp: "University Campus Network",
      isCampusSubnet: true,
      isAnomalous: false,
      note: "Authorized internal institutional subnet",
    };
  }

  for (const entry of KNOWN_SUSPICIOUS_PREFIXES) {
    if (ip.startsWith(entry.prefix)) {
      return {
        ipAddress: ip,
        reputation: entry.reputation,
        country: entry.country,
        city: entry.city,
        isp: entry.isp,
        isCampusSubnet: false,
        isAnomalous: true,
        note: entry.note,
      };
    }
  }

  return {
    ipAddress: ip,
    reputation: "SUSPICIOUS",
    country: "External / Unclassified",
    city: "Unknown Location",
    isp: "Unverified ISP (Offline Mode)",
    isCampusSubnet: false,
    isAnomalous: false,
    note: "External address not on campus subnet (offline privacy-preserving lookup)",
  };
}
