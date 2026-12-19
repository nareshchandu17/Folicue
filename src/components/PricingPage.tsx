import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Minus,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ShieldCheck,
  Lock,
  X,
  Receipt,
  CreditCard,
  Smartphone,
  Building2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSubscription } from '../hooks/useSubscription';
import { useNotifications } from '../hooks/useNotifications';
import {
  loadRazorpayScript,
  createBackendOrder,
  launchRazorpayCheckout,
  verifyBackendPayment,
  fetchSubscriptionStatus,
  saveSubscriptionReceipt,
  type RazorpayPaymentSuccessResponse,
} from '../services/razorpay';
import { fireConfetti } from '../utils/confetti';
import type { BillingCycle } from '../types/payment';

// ============================================================================
// DESIGN TOKENS & MOTION CONSTANTS
// ============================================================================
const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface PlanSpec {
  id: 'seed' | 'grower' | 'nursery';
  name: string;
  badge: string;
  audience?: string;
  tagline: string;
  monthlyPrice: number;
  yearlyMonthlyEquivalent: number;
  yearlyTotal: number;
  ctaLabel: string;
  featured: boolean;
  footnote: string;
  includedHeading: string;
  highlights: string[];
}

// ============================================================================
// SINGLE SOURCE OF TRUTH: TIERS, COMPARISON MATRIX & FAQ
// ============================================================================
const PLANS: PlanSpec[] = [
  {
    id: 'seed',
    name: 'Seed',
    badge: 'For casual plant owners',
    tagline: 'Everything you need to keep your first few houseplants thriving.',
    monthlyPrice: 0,
    yearlyMonthlyEquivalent: 0,
    yearlyTotal: 0,
    ctaLabel: 'Current Plan',
    featured: false,
    footnote: 'Free forever · No card required',
    includedHeading: 'What’s included',
    highlights: [
      '5 leaf & disease scans per month',
      'Track up to 5 plants in My Plants',
      'Standard Ask Sage botanical chat',
      'Basic watering & misting reminders',
      'Local weather summary in workspace',
    ],
  },
  {
    id: 'grower',
    name: 'Grower',
    badge: 'Most Popular',
    audience: 'For dedicated plant parents',
    tagline: 'Complete diagnostics, structured recovery plans, and automated care sync.',
    monthlyPrice: 199,
    yearlyMonthlyEquivalent: 159,
    yearlyTotal: 1908,
    ctaLabel: 'Upgrade to Grower',
    featured: true,
    footnote: 'Cancel anytime · Instant UPI & card checkout',
    includedHeading: 'Everything in Seed, plus:',
    highlights: [
      '30 leaf & disease scans per month',
      'Unlimited plant profiles & progress photos',
      'Full disease recovery & propagation timelines',
      '1-click Google Calendar care schedule sync',
      'Proactive heat-wave & humidity alerts',
    ],
  },
  {
    id: 'nursery',
    name: 'Nursery',
    badge: 'For plant shops & landscapers',
    tagline: 'Built for nurseries, garden centers, and commercial plant caretakers.',
    monthlyPrice: 1299,
    yearlyMonthlyEquivalent: 974,
    yearlyTotal: 11688,
    ctaLabel: 'Start Nursery Plan',
    featured: false,
    footnote: 'Includes GST invoice · Up to 5 staff seats',
    includedHeading: 'Everything in Grower, plus:',
    highlights: [
      '30 leaf & disease scans per month',
      'Up to 5 staff seats with shared greenhouse',
      'Zone & inventory health batch tracking',
      'Printable QR care sheets for customer pots',
      'GST-compliant tax invoices & priority support',
    ],
  },
];

const COMPARISON_CATEGORIES: {
  category: string;
  rows: {
    label: string;
    hint?: string;
    seed: string | boolean;
    grower: string | boolean;
    nursery: string | boolean;
  }[];
}[] = [
  {
    category: 'Diagnostics & Identification',
    rows: [
      {
        label: 'Monthly species & disease scans',
        hint: 'Resets on the 1st of each billing cycle',
        seed: '5 / month',
        grower: '30 / month',
        nursery: '30 / month',
      },
      {
        label: 'Live Specimen diagnostic reticles',
        hint: 'Pinpoints leaf lesions, nodes, and root stress',
        seed: true,
        grower: true,
        nursery: true,
      },
      {
        label: 'Step-by-step recovery & propagation timelines',
        hint: 'Week-by-week treatment plans synced to Care Planner',
        seed: false,
        grower: true,
        nursery: true,
      },
      {
        label: 'Bulk batch scanning mode',
        hint: 'Scan multiple nursery pots in one session',
        seed: false,
        grower: false,
        nursery: true,
      },
    ],
  },
  {
    category: 'Garden Management & Automation',
    rows: [
      {
        label: 'Saved plants in My Plants',
        seed: 'Up to 5 plants',
        grower: 'Unlimited',
        nursery: 'Unlimited + Zones',
      },
      {
        label: 'Multi-photo foliar progress gallery',
        seed: '1 photo / plant',
        grower: 'Unlimited',
        nursery: 'Unlimited',
      },
      {
        label: 'Google Calendar 2-way care sync',
        seed: false,
        grower: true,
        nursery: true,
      },
      {
        label: 'Hyper-local heat, rain & humidity alerts',
        seed: false,
        grower: true,
        nursery: true,
      },
    ],
  },
  {
    category: 'Nursery & Team Operations',
    rows: [
      {
        label: 'Staff seats & shared workspace',
        seed: '1 user',
        grower: '1 user',
        nursery: 'Up to 5 staff',
      },
      {
        label: 'Customer QR care cards (PDF export)',
        hint: 'Attach branded care instructions to sold plants',
        seed: false,
        grower: false,
        nursery: true,
      },
      {
        label: 'Greenhouse zone health overview',
        seed: false,
        grower: false,
        nursery: true,
      },
    ],
  },
  {
    category: 'Billing & Support',
    rows: [
      {
        label: 'UPI Autopay, Cards & NetBanking',
        seed: '—',
        grower: true,
        nursery: true,
      },
      {
        label: 'Itemized GST tax invoices',
        seed: false,
        grower: 'Receipt only',
        nursery: 'Full GSTIN invoice',
      },
      {
        label: 'Support response time',
        seed: 'Community',
        grower: 'Within 24 hrs',
        nursery: 'Priority (< 4 hrs)',
      },
    ],
  },
];

const BILLING_FAQS = [
  {
    q: 'Do you support UPI, RuPay, and Indian debit/credit cards?',
    a: 'Yes. All payments are processed securely via Razorpay with support for UPI (GPay, PhonePe, Paytm), UPI Autopay, domestic & international cards, and NetBanking.',
  },
  {
    q: 'Can I cancel or switch plans mid-cycle?',
    a: 'You can cancel anytime in one click from your billing settings—no support ticket required. Your paid features remain active until the end of your current billing period.',
  },
  {
    q: 'Do nurseries and plant shops receive GST-compliant invoices?',
    a: 'Yes. On the Nursery plan, you can enter your business name and GSTIN at checkout or in Billing Settings to automatically download GST-compliant PDF invoices every cycle.',
  },
  {
    q: 'What happens to my saved plants if I downgrade to Seed?',
    a: 'We never delete your plant history or past Ask Sage sessions. If you have more than 5 plants saved, your archive stays read-only until you upgrade again or prune the list.',
  },
];

function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN').format(amount);
}

function AnimatedPrice({ amount, isFeatured }: { amount: number; isFeatured: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5 overflow-hidden h-[52px]">
      <span
        className={`font-display text-[48px] leading-none tracking-[-0.02em] ${
          isFeatured ? 'text-[#FAF9F6]' : 'text-[#18261B]'
        }`}
      >
        ₹
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={amount}
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -18, opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
          className={`font-display text-[50px] leading-none tracking-[-0.025em] tabular-nums ${
            isFeatured ? 'text-[#FAF9F6]' : 'text-[#18261B]'
          }`}
        >
          {formatINR(amount)}
        </motion.span>
      </AnimatePresence>
      <span
        className={`text-[13.5px] font-medium ml-0.5 ${
          isFeatured ? 'text-[#FAF9F6]/65' : 'text-[#5C695F]'
        }`}
      >
        / month
      </span>
    </div>
  );
}

function MatrixCell({ value, highlight = false }: { value: string | boolean; highlight?: boolean }) {
  if (value === true) {
    return (
      <span
        className={`inline-flex items-center justify-center w-5 h-5 rounded-full ${
          highlight ? 'bg-[#2D5A3C] text-[#FAF9F6]' : 'bg-[#E8EFE9] text-[#2D5A3C]'
        }`}
        aria-label="Included"
      >
        <Check className="w-3 h-3 stroke-[2.6]" />
      </span>
    );
  }
  if (value === false || value === '—') {
    return (
      <span className="inline-flex items-center justify-center text-[#5C695F]/40" aria-label="Not included">
        <Minus className="w-4 h-4" />
      </span>
    );
  }
  return (
    <span
      className={`text-[13px] ${
        highlight ? 'font-semibold text-[#18261B]' : 'font-medium text-[#5C695F]'
      }`}
    >
      {value}
    </span>
  );
}

interface CheckoutSheetProps {
  plan: PlanSpec;
  billing: BillingCycle;
  onBillingChange: (cycle: BillingCycle) => void;
  onClose: () => void;
  onPaymentSuccess: (receipt: RazorpayPaymentSuccessResponse, plan: PlanSpec) => void;
  onOpenAuthModal?: () => void;
}

function CheckoutSheet({
  plan,
  billing,
  onBillingChange,
  onClose,
  onPaymentSuccess,
  onOpenAuthModal,
}: CheckoutSheetProps) {
  const { user } = useAuth();
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [gstin, setGstin] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const isYearly = billing === 'yearly';
  const subtotal = isYearly ? plan.yearlyTotal : plan.monthlyPrice;
  const savings = isYearly ? plan.monthlyPrice * 12 - plan.yearlyTotal : 0;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!user) {
      setCheckoutError('Please sign in to complete your subscription.');
      onOpenAuthModal?.();
      return;
    }

    try {
      setIsProcessing(true);
      setStatusLabel('Creating secure Razorpay order...');
      const token = await user.getIdToken();

      const targetPlanId = plan.id === 'nursery' ? 'nursery' : 'pro';

      // 1. Authoritative order creation on backend (/api/razorpay/create-order)
      const order = await createBackendOrder({
        planId: targetPlanId,
        billingCycle: billing,
        token,
      });

      setStatusLabel('Opening Razorpay Checkout...');

      // 2. Launch official Razorpay Checkout SDK
      await launchRazorpayCheckout({
        order,
        userEmail: user.email || undefined,
        userName: user.displayName || undefined,
        onSuccess: async (response) => {
          setStatusLabel('Verifying payment signature...');
          try {
            // 3. Server-side HMAC verification (/api/razorpay/verify)
            const verifyRes = await verifyBackendPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              token,
            });

            if (verifyRes.success) {
              setStatusLabel('Refreshing subscription status...');
              // 7. Fetch server-authoritative subscription before unlocking paid features
              const authoritativeSub = await fetchSubscriptionStatus(token);
              if (!authoritativeSub.isPro) {
                throw new Error(
                  'Payment verified, but subscription activation is still syncing. Please refresh in a moment.'
                );
              }

              const receipt: RazorpayPaymentSuccessResponse = {
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                planId: targetPlanId,
                planName: authoritativeSub.planName || `Folicue ${plan.name}`,
                amount: subtotal,
                currency: 'INR',
                billingCycle: authoritativeSub.billingCycle || billing,
                timestamp: new Date().toISOString(),
                userEmail: user.email || 'botanist@folicue.ai',
                method: paymentMethod.toUpperCase(),
              };

              await saveSubscriptionReceipt(receipt);
              window.dispatchEvent(
                new CustomEvent('floravia_subscription_changed', {
                  detail: authoritativeSub,
                })
              );

              setIsProcessing(false);
              setStatusLabel(null);
              onPaymentSuccess(receipt, plan);
            }
          } catch (vErr: any) {
            console.error('Payment verification failed:', vErr);
            setCheckoutError(
              vErr?.message || 'Payment verification failed on server. Please contact support.'
            );
            setIsProcessing(false);
            setStatusLabel(null);
          }
        },
        onDismiss: () => {
          setIsProcessing(false);
          setStatusLabel(null);
          setCheckoutError('Checkout closed — no charge was made.');
        },
        onError: (err) => {
          console.error('Razorpay checkout error:', err);
          setCheckoutError(err?.message || 'Payment failed. Please try another method.');
          setIsProcessing(false);
          setStatusLabel(null);
        },
      });
    } catch (err: any) {
      console.error('Checkout initiation error:', err);
      setCheckoutError(err?.message || 'Could not initiate checkout right now.');
      setIsProcessing(false);
      setStatusLabel(null);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-end sm:justify-end">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#18261B]/30 backdrop-blur-[3px]"
        />

        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ duration: 0.34, ease: EASE_EDITORIAL }}
          className="relative z-10 w-full sm:w-[440px] h-[90dvh] sm:h-full bg-[#FAF9F6] border-l border-[rgba(24,38,27,0.08)] flex flex-col rounded-t-2xl sm:rounded-none overflow-hidden"
        >
          {/* Header */}
          <div className="h-[60px] shrink-0 px-6 flex items-center justify-between border-b border-[rgba(24,38,27,0.08)]">
            <div className="flex items-center gap-2">
              <span className="text-[14.5px] font-semibold text-[#18261B]">Complete Subscription</span>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E8EFE9] text-[#2D5A3C]">
                {plan.name}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5C695F] hover:text-[#18261B] hover:bg-[#F4F2EC] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handlePay} className="flex-1 min-h-0 overflow-y-auto px-6 py-6 flex flex-col gap-6">
            {/* Billing Cycle Switcher */}
            <div className="flex flex-col gap-2">
              <label className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5C695F]">
                Billing Cycle
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'monthly' as const, label: 'Monthly', price: `₹${formatINR(plan.monthlyPrice)}/mo` },
                  { id: 'yearly' as const, label: 'Yearly (Save 20%)', price: `₹${formatINR(plan.yearlyTotal)}/yr` },
                ]).map((opt) => {
                  const active = billing === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onBillingChange(opt.id)}
                      className={`py-2.5 px-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E8EFE9] border-[#2D5A3C] text-[#18261B]'
                          : 'bg-[#FAF9F6] border-[rgba(24,38,27,0.08)] text-[#5C695F] hover:bg-[#F4F2EC]'
                      }`}
                    >
                      <div className="text-[12.5px] font-semibold text-[#18261B]">{opt.label}</div>
                      <div className="font-mono text-[11px] text-[#5C695F] mt-0.5 tabular-nums">{opt.price}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Summary Card */}
            <div className="rounded-2xl bg-[#F4F2EC] border border-[rgba(24,38,27,0.08)] p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[15px] font-semibold text-[#18261B]">
                    Folicue {plan.name} Plan
                  </div>
                  <div className="text-[12.5px] text-[#5C695F] mt-0.5">
                    {isYearly ? 'Billed annually · Renews yearly' : 'Billed monthly · Cancel anytime'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[17px] font-semibold text-[#18261B] tabular-nums">
                    ₹{formatINR(subtotal)}
                  </div>
                  <div className="font-mono text-[10px] text-[#5C695F]">
                    {isYearly ? 'per year' : 'per month'}
                  </div>
                </div>
              </div>

              {savings > 0 && (
                <div className="pt-2.5 border-t border-[rgba(24,38,27,0.08)] flex items-center justify-between text-[12px]">
                  <span className="text-[#2D5A3C] font-medium">Annual billing savings</span>
                  <span className="font-mono text-[#2D5A3C] font-medium">
                    −₹{formatINR(savings)}
                  </span>
                </div>
              )}
            </div>

            {checkoutError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{checkoutError}</span>
              </div>
            )}

            {/* Payment Method Selector */}
            <div className="flex flex-col gap-2.5">
              <label className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#5C695F]">
                Preferred Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'upi' as const, label: 'UPI', icon: Smartphone },
                  { id: 'card' as const, label: 'Card', icon: CreditCard },
                  { id: 'netbanking' as const, label: 'NetBanking', icon: Building2 },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`py-2.5 px-3 rounded-xl border text-[12.5px] font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E8EFE9] border-[#2D5A3C] text-[#18261B]'
                          : 'bg-[#FAF9F6] border-[rgba(24,38,27,0.08)] text-[#5C695F] hover:bg-[#F4F2EC]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? 'text-[#2D5A3C]' : 'text-[#5C695F]'}`} />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional GST Details for Nursery Tier */}
            {plan.id === 'nursery' && (
              <div className="flex flex-col gap-3 rounded-2xl bg-[#FAF9F6] border border-[rgba(24,38,27,0.08)] p-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#18261B]">
                  <Receipt className="w-4 h-4 text-[#2D5A3C]" />
                  <span>GST Tax Invoice Details (Optional)</span>
                </div>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Nursery or business legal name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F2EC]/60 border border-[rgba(24,38,27,0.08)] text-[13.5px] text-[#18261B] placeholder:text-[#5C695F]/70 outline-none focus:border-[#2D5A3C]"
                />
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="15-digit GSTIN (e.g., 37AAAAA0000A1Z5)"
                  maxLength={15}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F2EC]/60 border border-[rgba(24,38,27,0.08)] font-mono text-[12.5px] text-[#18261B] placeholder:text-[#5C695F]/70 outline-none focus:border-[#2D5A3C]"
                />
              </div>
            )}

            {/* Total Breakdown */}
            <div className="mt-auto pt-4 border-t border-[rgba(24,38,27,0.08)] flex flex-col gap-2 text-[13px]">
              <div className="flex justify-between text-[#5C695F]">
                <span>Plan subtotal (incl. 18% GST)</span>
                <span className="tabular-nums text-[#18261B]">₹{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[15px] text-[#18261B] pt-1">
                <span>Due today</span>
                <span className="tabular-nums">₹{formatINR(subtotal)}</span>
              </div>
              <p className="text-[11.5px] text-[#5C695F] leading-relaxed pt-1">
                {isYearly
                  ? `Billed ₹${formatINR(subtotal)}/year (recurring). Cancel anytime in 1 click from Profile → Billing.`
                  : `Billed ₹${formatINR(subtotal)}/month (recurring). Cancel anytime in 1 click from Profile → Billing.`}{' '}
                See{' '}
                <a href="/terms" className="underline text-[#2D5A3C] hover:opacity-80">Terms</a>
                {' '}and{' '}
                <a href="/refund-policy" className="underline text-[#2D5A3C] hover:opacity-80">Refund Policy</a>.
              </p>
            </div>

            {/* Submit CTA */}
            <div className="flex flex-col gap-3">
              <motion.button
                type="submit"
                disabled={isProcessing}
                whileTap={{ scale: 0.985 }}
                className="w-full py-3.5 px-5 rounded-full bg-[#18261B] hover:bg-[#2D5A3C] text-[#FAF9F6] text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#74B487] animate-pulse" />
                    <span>{statusLabel || 'Opening Razorpay Checkout...'}</span>
                  </>
                ) : (
                  <>
                    <span>Continue to Razorpay · ₹{formatINR(subtotal)}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </motion.button>

              <div className="flex items-center justify-center gap-1.5 text-[11.5px] text-[#5C695F]">
                <Lock className="w-3.5 h-3.5 text-[#2D5A3C]" />
                <span>256-bit encrypted · Verified via Razorpay webhooks</span>
              </div>
            </div>
          </form>
        </motion.aside>
      </div>
    </AnimatePresence>
  );
}

export interface PricingPageProps {
  onOpenAuthModal?: () => void;
  onNavigateToProfile?: () => void;
  onBack?: () => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({
  onOpenAuthModal,
  onNavigateToProfile,
  onBack,
}) => {
  const { user } = useAuth();
  const { subscription, isPro, refetch: refreshSubscription } = useSubscription();
  const { notify, setToast } = useNotifications();

  const [billing, setBilling] = useState<BillingCycle>('monthly');
  const [checkoutPlan, setCheckoutPlan] = useState<PlanSpec | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [verifiedReceipt, setVerifiedReceipt] = useState<RazorpayPaymentSuccessResponse | null>(null);

  useEffect(() => {
    void loadRazorpayScript();
  }, []);

  const activePlanId: PlanSpec['id'] = isPro
    ? subscription?.planName?.toLowerCase().includes('nursery')
      ? 'nursery'
      : 'grower'
    : 'seed';

  const handleSelectPlan = useCallback(
    (plan: PlanSpec) => {
      if (plan.id === activePlanId) {
        setToast({
          title: 'Current Plan',
          body: `You are already on the ${plan.name} plan.`,
          type: 'info',
        });
        return;
      }
      if (!user) {
        setToast({
          title: 'Sign In Required',
          body: 'Please sign in to manage or upgrade your subscription.',
          type: 'warning',
        });
        onOpenAuthModal?.();
        return;
      }
      if (plan.id === 'seed') {
        setToast({
          title: 'Manage Subscription',
          body: 'Paid plans remain active until the end of the current billing cycle.',
          type: 'info',
        });
        onNavigateToProfile?.();
        return;
      }
      setCheckoutPlan(plan);
    },
    [activePlanId, user, setToast, onOpenAuthModal, onNavigateToProfile]
  );

  const handlePaymentSuccess = useCallback(
    (receipt: RazorpayPaymentSuccessResponse, plan: PlanSpec) => {
      setCheckoutPlan(null);
      setVerifiedReceipt(receipt);
      void refreshSubscription();
      fireConfetti();
      void notify(
        `Folicue ${plan.name} Activated`,
        `Payment ${receipt.razorpay_payment_id} verified (₹${formatINR(receipt.amount)}). Your upgraded limits are now active.`,
        'success'
      );
    },
    [refreshSubscription, notify]
  );

  return (
    <div className="min-h-screen w-full bg-[#FAF9F6] text-[#18261B] font-ui">
      {onBack && (
        <div className="max-w-[1140px] mx-auto px-4 sm:px-8 pt-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F4F2EC] hover:bg-[#E8EFE9] border border-[rgba(24,38,27,0.08)] text-xs font-medium text-[#18261B] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#2D5A3C]" />
            <span>Back to garden</span>
          </button>
        </div>
      )}
      {/* Verified Payment Confirmation Banner */}
      {verifiedReceipt && (
        <div className="max-w-[1140px] mx-auto px-4 sm:px-8 pt-6">
          <div className="rounded-2xl bg-[#E8EFE9] border border-[#2D5A3C]/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#2D5A3C] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#18261B]">
                  {verifiedReceipt.planName} is now active
                </h3>
                <p className="text-xs text-[#5C695F] mt-0.5">
                  Payment ID: <span className="font-mono text-[#18261B]">{verifiedReceipt.razorpay_payment_id}</span> · ₹{formatINR(verifiedReceipt.amount)} ({verifiedReceipt.billingCycle})
                </p>
              </div>
            </div>
            {onNavigateToProfile && (
              <button
                type="button"
                onClick={onNavigateToProfile}
                className="px-4 py-2 rounded-full bg-[#18261B] text-[#FAF9F6] text-xs font-semibold hover:bg-[#2D5A3C] transition-colors cursor-pointer shrink-0"
              >
                View Billing & Receipts
              </button>
            )}
          </div>
        </div>
      )}

      {/* HERO + BILLING INTERVAL TOGGLE */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-10 text-center">
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_EDITORIAL }}
          className="font-display text-[44px] sm:text-[60px] leading-[0.98] tracking-[-0.025em] text-[#18261B] max-w-[760px] mx-auto"
        >
          Simple pricing that{' '}
          <span className="italic text-[#2D5A3C]">grows with your garden.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.12, ease: EASE_EDITORIAL }}
          className="mt-4 text-[15px] sm:text-[16px] text-[#5C695F] max-w-[540px] mx-auto leading-relaxed"
        >
          Start free with your first five houseplants, upgrade for full disease recovery
          timelines, or run an entire plant nursery with your team.
        </motion.p>

        {/* Monthly / Yearly Segmented Pill Toggle */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.18, ease: EASE_EDITORIAL }}
          className="mt-9 inline-flex items-center gap-3"
        >
          <div className="relative inline-flex items-center p-1 rounded-full bg-[#F4F2EC] border border-[rgba(24,38,27,0.08)]">
            {([
              { id: 'monthly', label: 'Monthly' },
              { id: 'yearly', label: 'Yearly' },
            ] as const).map((opt) => {
              const isSelected = billing === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBilling(opt.id)}
                  className={`relative z-10 px-5 py-2 rounded-full text-[13.5px] font-medium transition-colors duration-200 cursor-pointer ${
                    isSelected ? 'text-[#FAF9F6]' : 'text-[#5C695F] hover:text-[#18261B]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="billingTogglePill"
                      transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
                      className="absolute inset-0 rounded-full bg-[#18261B] -z-10"
                    />
                  )}
                  {opt.label}
                </button>
              );
            })}
          </div>

          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#E8EFE9] border border-[#2D5A3C]/15 font-mono text-[11px] font-medium text-[#2D5A3C]">
            Save 20%
          </span>
        </motion.div>
      </section>

      {/* 3 EDITORIAL PRICING CARDS */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-8 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PLANS.map((plan, idx) => {
            const isFeatured = plan.featured;
            const isCurrent = activePlanId === plan.id;
            const displayPrice =
              billing === 'yearly' ? plan.yearlyMonthlyEquivalent : plan.monthlyPrice;

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.14 + idx * 0.07, ease: EASE_EDITORIAL }}
                className={`relative rounded-[24px] p-7 sm:p-8 flex flex-col justify-between transition-colors ${
                  isFeatured
                    ? 'bg-[#18261B] text-[#FAF9F6] border border-[#2D5A3C]'
                    : 'bg-[#F4F2EC]/65 text-[#18261B] border border-[rgba(24,38,27,0.09)] hover:border-[rgba(24,38,27,0.18)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <span
                      className={`font-mono text-[11px] uppercase tracking-[0.1em] ${
                        isFeatured ? 'text-[#A3C4AE]' : 'text-[#5C695F]'
                      }`}
                    >
                      {plan.audience || plan.badge}
                    </span>

                    {isFeatured && (
                      <span className="px-2.5 py-1 rounded-full bg-[#2D5A3C] text-[#FAF9F6] font-mono text-[10px] uppercase tracking-[0.1em]">
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <h2 className="text-[24px] font-semibold tracking-[-0.02em] leading-tight">
                    {plan.name}
                  </h2>
                  <p
                    className={`text-[13.5px] leading-relaxed mt-2 min-h-[42px] ${
                      isFeatured ? 'text-[#FAF9F6]/70' : 'text-[#5C695F]'
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  <div className="mt-6">
                    <AnimatedPrice amount={displayPrice} isFeatured={isFeatured} />
                    <div
                      className={`text-[12px] mt-1.5 h-[18px] ${
                        isFeatured ? 'text-[#A3C4AE]' : 'text-[#5C695F]'
                      }`}
                    >
                      {plan.monthlyPrice === 0
                        ? 'Free forever'
                        : billing === 'yearly'
                          ? `Billed ₹${formatINR(plan.yearlyTotal)} annually`
                          : `Billed ₹${formatINR(plan.monthlyPrice)} monthly`}
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => handleSelectPlan(plan)}
                    className={`mt-6 w-full py-3.5 px-5 rounded-full text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors ${
                      isCurrent
                        ? isFeatured
                          ? 'bg-[#2D5A3C]/40 text-[#FAF9F6] border border-[#FAF9F6]/20 cursor-default'
                          : 'bg-[#E8EFE9] text-[#2D5A3C] border border-[#2D5A3C]/20 cursor-default'
                        : isFeatured
                          ? 'bg-[#FAF9F6] hover:bg-[#E8EFE9] text-[#18261B] cursor-pointer'
                          : 'bg-[#18261B] hover:bg-[#2D5A3C] text-[#FAF9F6] cursor-pointer'
                    }`}
                  >
                    <span>{isCurrent ? 'Current Active Plan' : plan.ctaLabel}</span>
                    {!isCurrent && <ArrowRight className="w-4 h-4" />}
                  </motion.button>

                  <div
                    className={`text-center text-[11.5px] mt-2.5 ${
                      isFeatured ? 'text-[#FAF9F6]/55' : 'text-[#5C695F]'
                    }`}
                  >
                    {plan.footnote}
                  </div>

                  <div
                    className={`my-6 border-t ${
                      isFeatured ? 'border-[#FAF9F6]/12' : 'border-[rgba(24,38,27,0.08)]'
                    }`}
                  />

                  <div
                    className={`text-[12px] font-semibold mb-3.5 ${
                      isFeatured ? 'text-[#FAF9F6]/90' : 'text-[#18261B]'
                    }`}
                  >
                    {plan.includedHeading}
                  </div>

                  <ul className="flex flex-col gap-3">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-[13.5px] leading-snug">
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            isFeatured
                              ? 'bg-[#2D5A3C] text-[#FAF9F6]'
                              : 'bg-[#E8EFE9] text-[#2D5A3C]'
                          }`}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[2.8]" />
                        </span>
                        <span className={isFeatured ? 'text-[#FAF9F6]/88' : 'text-[#18261B]/90'}>
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] text-[#5C695F]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#2D5A3C]" />
            <span>Secured by Razorpay</span>
          </span>
          <span className="hidden sm:inline opacity-30">·</span>
          <span>UPI, Cards & NetBanking</span>
          <span className="hidden sm:inline opacity-30">·</span>
          <span>Cancel anytime in 1 click</span>
          <span className="hidden sm:inline opacity-30">·</span>
          <span>GST invoices for Nurseries</span>
        </div>
      </section>

      {/* COMPARISON MATRIX */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-8 pt-8 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#2D5A3C] mb-2">
              Detailed Breakdown
            </div>
            <h2 className="font-display text-[36px] sm:text-[42px] leading-none tracking-[-0.02em] text-[#18261B]">
              Compare plans side by side
            </h2>
          </div>
          <p className="text-[13.5px] text-[#5C695F] max-w-[340px]">
            Every limit, diagnostic capability, and nursery tool verified across all three tiers.
          </p>
        </div>

        <div className="rounded-[20px] border border-[rgba(24,38,27,0.09)] bg-[#FAF9F6] overflow-x-auto">
          <div className="min-w-[700px]">
            <div className="sticky top-0 z-20 grid grid-cols-[1.6fr_1fr_1fr_1fr] bg-[#F4F2EC]/95 backdrop-blur-md border-b border-[rgba(24,38,27,0.09)]">
              <div className="p-5 flex items-end font-mono text-[11px] uppercase tracking-[0.12em] text-[#5C695F]">
                Capability
              </div>
              {PLANS.map((plan) => {
                const price =
                  billing === 'yearly' ? plan.yearlyMonthlyEquivalent : plan.monthlyPrice;
                const isCurrent = activePlanId === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`p-5 border-l border-[rgba(24,38,27,0.07)] flex flex-col gap-2.5 ${
                      plan.featured ? 'bg-[#E8EFE9]/45' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[14.5px] font-semibold text-[#18261B]">
                        {plan.name}
                      </span>
                      <span className="font-mono text-[11.5px] text-[#5C695F] tabular-nums">
                        ₹{formatINR(price)}/mo
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(plan)}
                      className={`w-full py-2 px-3 rounded-full text-[12px] font-semibold transition-colors ${
                        isCurrent
                          ? 'bg-[#E8EFE9] text-[#2D5A3C] cursor-default'
                          : plan.featured
                            ? 'bg-[#2D5A3C] hover:bg-[#18261B] text-[#FAF9F6] cursor-pointer'
                            : 'bg-[#FAF9F6] hover:bg-[#18261B] hover:text-[#FAF9F6] text-[#18261B] border border-[rgba(24,38,27,0.14)] cursor-pointer'
                      }`}
                    >
                      {isCurrent ? 'Active' : plan.id === 'seed' ? 'Downgrade' : `Choose ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {COMPARISON_CATEGORIES.map((group) => (
              <div key={group.category}>
                <div className="px-5 py-3 bg-[#F4F2EC]/55 border-y border-[rgba(24,38,27,0.07)] font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#2D5A3C]">
                  {group.category}
                </div>
                {group.rows.map((row, rowIdx) => (
                  <div
                    key={row.label}
                    className={`grid grid-cols-[1.6fr_1fr_1fr_1fr] items-center hover:bg-[#F4F2EC]/35 transition-colors ${
                      rowIdx !== group.rows.length - 1
                        ? 'border-b border-[rgba(24,38,27,0.06)]'
                        : ''
                    }`}
                  >
                    <div className="px-5 py-4">
                      <div className="text-[13.5px] font-medium text-[#18261B]">{row.label}</div>
                      {row.hint && (
                        <div className="text-[11.5px] text-[#5C695F] mt-0.5">{row.hint}</div>
                      )}
                    </div>
                    <div className="px-5 py-4 border-l border-[rgba(24,38,27,0.06)] flex justify-center text-center">
                      <MatrixCell value={row.seed} />
                    </div>
                    <div className="px-5 py-4 border-l border-[rgba(24,38,27,0.06)] bg-[#E8EFE9]/25 flex justify-center text-center">
                      <MatrixCell value={row.grower} highlight />
                    </div>
                    <div className="px-5 py-4 border-l border-[rgba(24,38,27,0.06)] flex justify-center text-center">
                      <MatrixCell value={row.nursery} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BILLING FAQ ACCORDION */}
      <section className="max-w-[780px] mx-auto px-4 sm:px-8 pb-20">
        <div className="text-center mb-10">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#2D5A3C] mb-2">
            Questions & Clarity
          </div>
          <h2 className="font-display text-[36px] sm:text-[40px] leading-none tracking-[-0.02em] text-[#18261B]">
            Billing FAQ
          </h2>
        </div>

        <div className="border-t border-[rgba(24,38,27,0.09)]">
          {BILLING_FAQS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={item.q} className="border-b border-[rgba(24,38,27,0.09)]">
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left group cursor-pointer"
                >
                  <span className="text-[15px] font-medium text-[#18261B] group-hover:text-[#2D5A3C] transition-colors">
                    {item.q}
                  </span>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                    className="text-[#5C695F] shrink-0"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
                      className="overflow-hidden"
                    >
                      <p className="pb-5 pr-8 text-[14px] leading-[1.7] text-[#5C695F]">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {checkoutPlan && (
        <CheckoutSheet
          plan={checkoutPlan}
          billing={billing}
          onBillingChange={setBilling}
          onClose={() => setCheckoutPlan(null)}
          onPaymentSuccess={handlePaymentSuccess}
          onOpenAuthModal={onOpenAuthModal}
        />
      )}
    </div>
  );
};

export default PricingPage;
