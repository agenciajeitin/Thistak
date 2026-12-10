import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

interface CachedInfo {
  checkedAt: number;
  httpsUrl: string | null;
  serveActive: boolean;
  dnsName: string | null;
  tailscaleIp: string | null;
}

let cache: CachedInfo | null = null;

async function readTailscaleInfo(): Promise<CachedInfo> {
  if (cache && Date.now() - cache.checkedAt < 15_000) {
    return cache;
  }
  let dnsName: string | null = null;
  let tailscaleIp: string | null = null;
  let serveActive = false;

  try {
    const { stdout } = await execFileAsync("tailscale", ["status", "--json"], { timeout: 2500 });
    const parsed = JSON.parse(stdout) as {
      Self?: { DNSName?: string; TailscaleIPs?: string[] };
    };
    dnsName = parsed.Self?.DNSName?.replace(/\.$/, "") || null;
    tailscaleIp = parsed.Self?.TailscaleIPs?.[0] || null;
  } catch {
    // segue sem DNS
  }

  try {
    const { stdout } = await execFileAsync("tailscale", ["serve", "status"], { timeout: 2500 });
    serveActive = Boolean(stdout && stdout.includes("https://") && stdout.includes("4000"));
  } catch {
    serveActive = false;
  }

  cache = {
    checkedAt: Date.now(),
    httpsUrl: serveActive && dnsName ? `https://${dnsName}` : null,
    serveActive,
    dnsName,
    tailscaleIp
  };
  return cache;
}

export async function GET() {
  const info = await readTailscaleInfo();
  return NextResponse.json({
    ok: true,
    httpsUrl: info.httpsUrl,
    serveActive: info.serveActive,
    dnsName: info.dnsName,
    tailscaleIp: info.tailscaleIp
  });
}
