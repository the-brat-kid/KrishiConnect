import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const contentType = req.headers.get("content-type") || "application/json";

    const rawBackendUrl =
      process.env.BACKEND_INTERNAL_URL ||
      process.env.BACKEND_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://127.0.0.1:8000";
    const backendUrl = rawBackendUrl.replace(/\/+$/, "");
    const reqOrigin = req.nextUrl?.origin || "";

    if (backendUrl && backendUrl !== reqOrigin) {
      try {
        const response = await fetch(`${backendUrl}/api/v1/payments/upi/webhook`, {
          method: "POST",
          headers: {
            "Content-Type": contentType,
          },
          body: rawBody,
        });
        const data = await response.json();
        return NextResponse.json(data, { status: response.status });
      } catch (proxyError: any) {
        console.error("Failed to forward webhook to backend:", proxyError);
      }
    }

    let parsed: any = null;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = { raw: rawBody };
    }

    return NextResponse.json({
      status: "received",
      message: "Webhook delivered to KrishiConnect edge router.",
      payload: parsed,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: "error", message: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: "active",
    message: "KrishiConnect UPI Webhook endpoint is live.",
    endpoints: {
      post_webhook: "/api/v1/payments/upi/webhook",
      post_direct: "/webhook/payment",
    },
  });
}
