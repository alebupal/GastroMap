import { NextRequest } from "next/server";
import { GET as getLandingAsset } from "../landing/[asset]/route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return getLandingAsset(request, {
    params: Promise.resolve({ asset: "privacy" }),
  });
}
