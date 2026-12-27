import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import api from "@/lib/api";

export interface RazorpayConfig {
  key_id: string;
  currency: string;
  is_configured: boolean;
  mode: string;
}

export interface RazorpayPrefill {
  name?: string;
  email?: string;
  contact?: string;
}

export interface RazorpayOrderResponse {
  id: string;
  order_id: string;
  amount: number;
  amount_inr: number;
  currency: string;
  receipt: string;
  status: string;
  key_id: string;
  invoice_id: string;
  invoice_number: string;
  business_name: string;
  prefill?: RazorpayPrefill;
  notes?: Record<string, string>;
  is_simulated: boolean;
}

export interface RazorpayVerifyRequest {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  invoice_id?: string;
}

export interface RazorpayVerifyResponse {
  success: boolean;
  status: string;
  invoice_id: string;
  payment_id?: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  amount?: number;
  currency?: string;
  method?: string;
  message: string;
}

export interface StripeConfig {
  publishable_key: string;
  currency: string;
  is_configured: boolean;
}

export interface CheckoutSessionResponse {
  session_id: string;
  url: string;
  publishable_key?: string;
}

export interface VerifyPaymentRequest {
  session_id?: string;
  payment_intent_id?: string;
  invoice_id?: string;
}

export interface VerifyPaymentResponse {
  success: boolean;
  status: string;
  invoice_id: string;
  payment_id?: string;
  amount?: number;
  currency?: string;
  payment_intent_id?: string;
  message: string;
}

const RAZORPAY_CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let razorpayScriptPromise: Promise<boolean> | null = null;

export function getPublicApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return `${process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "")}/api/v1`;
  }
  if (typeof window !== "undefined") {
    return "/api/v1";
  }
  return "http://127.0.0.1:8000/api/v1";
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SRC}"]`
    );
    if (existing) {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      existing.addEventListener("load", () => resolve(Boolean((window as any).Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => {
        razorpayScriptPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_CHECKOUT_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export interface ExecuteRazorpayCheckoutParams {
  invoiceId: string;
  invoiceNumber?: string;
  amount?: number;
  isPublic?: boolean;
  preferredMethod?: "card" | "all";
  onStageChange?: (stage: "idle" | "creating" | "checkout" | "verifying") => void;
  onSuccess?: (result: RazorpayVerifyResponse) => void | Promise<void>;
  onError?: (message: string) => void;
  onDismiss?: () => void;
}

/**
 * Shared Razorpay Standard Checkout orchestrator:
 * 1. Creates an official Razorpay order via backend
 * 2. Loads https://checkout.razorpay.com/v1/checkout.js
 * 3. Opens the Razorpay Checkout modal (direct Card entry by default) and verifies the returned HMAC signature
 */
export async function executeRazorpayCheckout({
  invoiceId,
  invoiceNumber,
  amount,
  isPublic = false,
  preferredMethod = "card",
  onStageChange,
  onSuccess,
  onError,
  onDismiss,
}: ExecuteRazorpayCheckoutParams): Promise<void> {
  const reportStage = (s: "idle" | "creating" | "checkout" | "verifying") => onStageChange?.(s);
  const reportError = (msg: string) => {
    reportStage("idle");
    onError?.(msg);
  };

  try {
    reportStage("creating");
    const order: RazorpayOrderResponse = isPublic
      ? (
          await axios.post(`${getPublicApiBaseUrl()}/payments/public/razorpay/create-order`, {
            invoice_id: invoiceId,
            currency: "INR",
          })
        ).data
      : (
          await api.post("/payments/razorpay/create-order", {
            invoice_id: invoiceId,
            amount,
            currency: "INR",
          })
        ).data;

    const verifyPayment = async (payload: RazorpayVerifyRequest): Promise<RazorpayVerifyResponse> => {
      if (isPublic) {
        const { data } = await axios.post(
          `${getPublicApiBaseUrl()}/payments/public/razorpay/verify`,
          payload
        );
        return data;
      }
      const { data } = await api.post("/payments/razorpay/verify", payload);
      return data;
    };

    if (order.is_simulated) {
      reportStage("verifying");
      const verifyRes = await verifyPayment({
        razorpay_order_id: order.order_id,
        razorpay_payment_id: `pay_mock_${Date.now()}`,
        razorpay_signature: "mock_signature",
        invoice_id: order.invoice_id,
      });
      reportStage("idle");
      await onSuccess?.(verifyRes);
      return;
    }

    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !(window as any).Razorpay) {
      reportError(
        "Could not load Razorpay Checkout (https://checkout.razorpay.com/v1/checkout.js). Check your network or content blocker."
      );
      return;
    }

    const resolvedKeyId =
      (order.key_id && order.key_id !== "rzp_test_simulated"
        ? order.key_id
        : process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) || order.key_id;

    reportStage("checkout");
    let settled = false;

    const checkoutConfig =
      preferredMethod === "card"
        ? {
            display: {
              blocks: {
                card_block: {
                  name: "Pay with Credit / Debit Card",
                  instruments: [{ method: "card" }],
                },
              },
              sequence: ["block.card_block"],
              preferences: {
                show_default_blocks: false,
              },
            },
          }
        : undefined;

    const rzp = new (window as any).Razorpay({
      key: resolvedKeyId,
      amount: order.amount,
      currency: order.currency || "INR",
      name: order.business_name || "KrishiConnect",
      description: `Invoice #${order.invoice_number || invoiceNumber || ""}`.trim(),
      order_id: order.order_id,
      prefill: {
        name: order.prefill?.name || undefined,
        email: order.prefill?.email || undefined,
        contact: order.prefill?.contact || undefined,
        ...(preferredMethod === "card" ? { method: "card" } : {}),
      },
      ...(checkoutConfig ? { config: checkoutConfig } : {}),
      notes: order.notes || {
        invoice_id: order.invoice_id,
        invoice_number: order.invoice_number,
      },
      theme: {
        color: "#147a4d",
      },
      modal: {
        ondismiss: () => {
          if (!settled) {
            reportStage("idle");
            onDismiss?.();
          }
        },
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        settled = true;
        try {
          reportStage("verifying");
          const verifyRes = await verifyPayment({
            razorpay_order_id: response.razorpay_order_id || order.order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            invoice_id: order.invoice_id,
          });
          reportStage("idle");
          await onSuccess?.(verifyRes);
        } catch (verifyErr: any) {
          const msg =
            verifyErr?.response?.data?.detail ||
            verifyErr?.message ||
            "Signature verification failed.";
          reportError(msg);
        }
      },
    });

    rzp.on("payment.failed", (failureResp: any) => {
      settled = true;
      const desc =
        failureResp?.error?.description ||
        failureResp?.error?.reason ||
        "Payment failed at Razorpay gateway.";
      reportError(desc);
    });

    rzp.open();
  } catch (err: any) {
    const msg =
      err?.response?.data?.detail ||
      err?.message ||
      "Could not initiate Razorpay order.";
    reportError(msg);
  }
}

export function useRazorpayConfig() {
  return useQuery<RazorpayConfig>({
    queryKey: ["razorpay-config"],
    queryFn: async () => {
      const { data } = await api.get("/payments/razorpay/config");
      return data;
    },
    staleTime: 1000 * 60 * 30,
  });
}

export function useCreateRazorpayOrder() {
  return useMutation<
    RazorpayOrderResponse,
    Error,
    { invoice_id: string; amount?: number; currency?: string; is_public?: boolean }
  >({
    mutationFn: async ({ invoice_id, amount, currency = "INR", is_public }) => {
      if (is_public) {
        const { data } = await axios.post(
          `${getPublicApiBaseUrl()}/payments/public/razorpay/create-order`,
          { invoice_id, currency }
        );
        return data;
      }
      const { data } = await api.post("/payments/razorpay/create-order", {
        invoice_id,
        amount,
        currency,
      });
      return data;
    },
  });
}

export function useVerifyRazorpayPayment() {
  const queryClient = useQueryClient();
  return useMutation<
    RazorpayVerifyResponse,
    Error,
    RazorpayVerifyRequest & { is_public?: boolean }
  >({
    mutationFn: async ({ is_public, ...payload }) => {
      if (is_public) {
        const { data } = await axios.post(
          `${getPublicApiBaseUrl()}/payments/public/razorpay/verify`,
          payload
        );
        return data;
      }
      const { data } = await api.post("/payments/razorpay/verify", payload);
      return data;
    },
    onSuccess: (data) => {
      if (data.invoice_id) {
        queryClient.invalidateQueries({ queryKey: ["invoices"] });
        queryClient.invalidateQueries({ queryKey: ["invoices", data.invoice_id] });
      }
    },
  });
}

export function useStripeConfig() {
  return useQuery<StripeConfig>({
    queryKey: ["stripe-config"],
    queryFn: async () => {
      const { data } = await api.get("/payments/stripe/config");
      return data;
    },
    staleTime: 1000 * 60 * 30, // 30 minutes
  });
}

export function useCreateStripeCheckout() {
  return useMutation<
    CheckoutSessionResponse,
    Error,
    { invoice_id: string; success_url?: string; cancel_url?: string; is_public?: boolean }
  >({
    mutationFn: async ({ invoice_id, success_url, cancel_url, is_public }) => {
      const endpoint = is_public
        ? "/payments/public/stripe/checkout-session"
        : "/payments/stripe/checkout-session";
      const { data } = await api.post(endpoint, {
        invoice_id,
        success_url,
        cancel_url,
      });
      return data;
    },
  });
}

export function useVerifyStripePayment() {
  const queryClient = useQueryClient();
  return useMutation<VerifyPaymentResponse, Error, VerifyPaymentRequest>({
    mutationFn: async (payload) => {
      const { data } = await api.post("/payments/stripe/verify", payload);
      return data;
    },
    onSuccess: (data) => {
      if (data.invoice_id) {
        queryClient.invalidateQueries({ queryKey: ["invoices"] });
        queryClient.invalidateQueries({ queryKey: ["invoices", data.invoice_id] });
      }
    },
  });
}
