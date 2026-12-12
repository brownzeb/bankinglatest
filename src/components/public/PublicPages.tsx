import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  Smartphone,
  Store,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { submitSupportInquiry } from '../../lib/firestoreService';
import { WHATSAPP_SUPPORT_DISPLAY, getWhatsAppSupportUrl } from '../../lib/supportConfig';

const CARDS_IMG = '/src/assets/images/card_metal_showcase_1796129106517.jpg';
const TABAC_IMG = '/src/assets/images/point_of_sale_tabac_1796129105983.jpg';
const MOBILE_IMG = '/src/assets/images/mobile_app_lifestyle_1796129105428.jpg';

const CARD_TIERS = [
  {
    id: 'CLASSIC',
    name: 'Nickel Classic',
    annualRef: '€25 / year',
    subtitle: 'The iconic everyday account & card',
    bgClass: 'bg-gradient-to-br from-[#FF8A00] via-[#FFB800] to-[#FFE000] text-[#14161B]',
    accentLine: 'bg-[#14161B]/15',
    fxFee: '€2.50 outside SEPA · €1.50 SEPA ATM',
    sepa: 'Unlimited free SEPA & instant SEPA',
    cashDeposit: '3 free partner withdrawals/mo, then €0.50',
    insurance: 'Zero overdraft · €0 unpaid fees',
  },
  {
    id: 'MY_NIVELLE',
    name: 'My Nickel',
    annualRef: '€25/yr + €10',
    subtitle: 'Personalized card design & color finish',
    bgClass: 'bg-[#1C1F26] text-white border border-neutral-700',
    accentLine: 'bg-[#FFE000]',
    fxFee: '€2.50 outside SEPA · €1.50 SEPA ATM',
    sepa: 'Unlimited free SEPA & instant SEPA',
    cashDeposit: '3 free partner withdrawals/mo, then €0.50',
    insurance: 'Custom visual card + zero overdraft',
  },
  {
    id: 'CHROME',
    name: 'Nickel Chrome',
    annualRef: '€55 / year',
    subtitle: 'Free card payments worldwide & travel cover',
    bgClass: 'bg-gradient-to-br from-[#E2E4E9] via-[#C7CBD3] to-[#9DA3AF] text-[#14161B]',
    accentLine: 'bg-[#14161B]/20',
    fxFee: '€0 card payments worldwide · €1.50 ATM',
    sepa: 'Unlimited free SEPA & instant SEPA',
    cashDeposit: '3 free partner withdrawals/mo, then €0.50',
    insurance: 'Travel delay, snow & purchase insurance',
  },
  {
    id: 'METAL',
    name: 'Nickel Metal',
    annualRef: '€105 / year',
    subtitle: 'Zero fees globally on payments & ATMs',
    bgClass: 'bg-gradient-to-br from-[#181B22] via-[#262B36] to-[#0D0F13] text-white border border-neutral-700',
    accentLine: 'bg-[#FFE000]',
    fxFee: '€0 payments & €0 ATM withdrawals worldwide',
    sepa: 'Free instant card top-ups & SEPA',
    cashDeposit: 'Unlimited free partner cash withdrawals',
    insurance: 'Full medical, rental car & luggage cover',
  },
] as const;

function InteractiveCardVisual({
  tierId,
  holderName = 'CAMILLE LAURENT',
  last4 = '4829',
  compact = false,
}: {
  tierId: string;
  holderName?: string;
  last4?: string;
  compact?: boolean;
}) {
  const tier = CARD_TIERS.find((t) => t.id === tierId) || CARD_TIERS[0];
  return (
    <div
      className={`relative w-full ${
        compact ? 'max-w-[280px] p-4' : 'max-w-[370px] p-6'
      } aspect-[1.586/1] rounded-2xl flex flex-col justify-between shadow-lg transition-transform duration-200 hover:-translate-y-1 ${
        tier.bgClass
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`font-display ${compact ? 'text-base' : 'text-xl'} font-extrabold tracking-tight flex items-center gap-1.5`}>
          <span className="inline-block w-2 h-4 rounded-xs bg-current opacity-80" />
          <span>Nickel</span>
        </span>
        <span className="text-[11px] font-mono opacity-80">{tier.name}</span>
      </div>

      <div className="flex items-center gap-3">
        <div className={`${compact ? 'w-8 h-6' : 'w-11 h-8'} rounded-md border border-current/25 bg-current/10 grid grid-cols-3 gap-0.5 p-1`}>
          <div className="border-r border-current/20" />
          <div className="border-r border-current/20" />
          <div />
        </div>
        <div className={`h-0.5 flex-1 ${tier.accentLine}`} />
      </div>

      <div className="flex items-end justify-between">
        <div>
          <div className={`font-mono ${compact ? 'text-xs' : 'text-sm'} tracking-widest mb-0.5`}>
            5355 •••• •••• {last4}
          </div>
          <div className="text-[11px] font-semibold tracking-wide opacity-80 truncate max-w-[160px]">
            {holderName}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] opacity-70">EXP</div>
          <div className="font-mono text-[11px] font-semibold">09/29</div>
        </div>
      </div>
    </div>
  );
}

// 1. HOMEPAGE — Signature Nickel-inspired Yellow Hero + Onboarding Toggle + 4-Card Rack + Dark Network Section + Live App Preview
export function HomePage() {
  const { navigate } = useApp();
  const [onboardingMode, setOnboardingMode] = useState<'pos' | 'online'>('pos');
  const [selectedCard, setSelectedCard] = useState<string>('CLASSIC');
  const [phoneHideBalance, setPhoneHideBalance] = useState(false);
  const [phoneCardFrozen, setPhoneCardFrozen] = useState(false);
  const activeCard = CARD_TIERS.find((c) => c.id === selectedCard) || CARD_TIERS[0];

  return (
    <div>
      {/* Dark Charcoal & Orange Hero Matching Reference Composition */}
      <section className="bg-[#181B20] text-white">
        <div className="max-w-[1060px] mx-auto px-6 py-14 sm:py-16 lg:py-24">
          <div className="flex flex-col md:flex-row items-center justify-center gap-12 lg:gap-20">
            {/* Left Visual Column: Perk Lockup + Vertical Dual Card Fan */}
            <button
              type="button"
              onClick={() => navigate('/cards')}
              aria-label="Compare Nickel payment cards"
              className="group w-[260px] sm:w-[280px] shrink-0 flex flex-col items-center cursor-pointer focus:outline-none"
            >
              {/* Centered White Emblem + Curved Orange Smile Swoosh */}
              <div className="mb-6 flex flex-col items-center select-none">
                <div className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-white leading-none">
                  instant rib
                </div>
                <svg viewBox="0 0 120 18" className="w-24 h-3.5 mt-1" aria-hidden="true">
                  <path
                    d="M12 4 C 42 15, 78 15, 108 4"
                    fill="none"
                    stroke="#FF5C00"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M101 2 L110 4 L105 11"
                    fill="none"
                    stroke="#FF5C00"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              {/* Dual Overlapping Portrait Cards */}
              <div className="relative w-[240px] h-[230px] flex items-center justify-center">
                {/* Back Gold / Champagne Portrait Card */}
                <div className="absolute w-[138px] h-[214px] rounded-xl bg-gradient-to-br from-[#ECC16A] via-[#D8A141] to-[#B67822] p-3.5 flex flex-col justify-between text-[#2A1D08] shadow-2xl rotate-[9deg] translate-x-[46px] -translate-y-2 transition-transform duration-200 group-hover:rotate-[12deg]">
                  <div className="flex items-center justify-end gap-1.5 pt-4 pr-1">
                    <div className="w-7 h-5 rounded-[4px] bg-gradient-to-br from-[#F4E6B8] to-[#C69C4E] border border-black/20 grid grid-cols-3 gap-px p-0.5">
                      <div className="border-r border-black/15" />
                      <div className="border-r border-black/15" />
                      <div />
                    </div>
                    <svg viewBox="0 0 20 20" className="w-4 h-4 text-[#2A1D08]/75" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M5 14a7 7 0 0 0 0-8" strokeLinecap="round" />
                      <path d="M9 16a10 10 0 0 0 0-12" strokeLinecap="round" />
                      <path d="M13 18a13 13 0 0 0 0-16" strokeLinecap="round" />
                    </svg>
                  </div>
                  <div className="flex items-end justify-between">
                    <div className="flex items-center gap-1 font-display text-[11px] font-extrabold tracking-tight text-white/95">
                      <span className="flex flex-col items-center gap-[1.5px]" aria-hidden="true">
                        <span className="w-1 h-1 rounded-full bg-white/90" />
                        <span className="w-2 h-1 rounded-full bg-white/90" />
                        <span className="w-1 h-1 rounded-full bg-white/90" />
                      </span>
                      <span>Nickel</span>
                    </div>
                    <div className="flex -space-x-1.5">
                      <span className="w-4 h-4 rounded-full bg-[#EB001B]" />
                      <span className="w-4 h-4 rounded-full bg-[#FF5F00]/90" />
                    </div>
                  </div>
                </div>

                {/* Front Brushed Silver / Chrome Portrait Card */}
                <div className="relative z-10 w-[144px] h-[222px] rounded-xl bg-gradient-to-br from-[#A0A4AA] via-[#7A7E85] to-[#565A61] p-3.5 flex flex-col justify-between text-white shadow-[0_22px_45px_rgba(0,0,0,0.6)] -rotate-[4deg] -translate-x-[28px] translate-y-2 border border-white/15 overflow-hidden transition-transform duration-200 group-hover:-rotate-[6deg]">
                  {/* Subtle Left-Edge Brushed Horizontal Bands */}
                  <div className="absolute left-0 top-14 space-y-2.5 pointer-events-none" aria-hidden="true">
                    <div className="w-12 h-3.5 rounded-r-full bg-white/15" />
                    <div className="w-16 h-3.5 rounded-r-full bg-white/10" />
                    <div className="w-10 h-3.5 rounded-r-full bg-white/15" />
                  </div>

                  <div className="relative z-10 flex items-center justify-end gap-1.5 pt-4 pr-1">
                    <div className="w-7 h-5 rounded-[4px] bg-gradient-to-br from-[#E6E8EC] to-[#A6ABB4] border border-black/20 grid grid-cols-3 gap-px p-0.5">
                      <div className="border-r border-black/15" />
                      <div className="border-r border-black/15" />
                      <div />
                    </div>
                    <svg viewBox="0 0 20 20" className="w-4 h-4 text-white/85" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M5 14a7 7 0 0 0 0-8" strokeLinecap="round" />
                      <path d="M9 16a10 10 0 0 0 0-12" strokeLinecap="round" />
                      <path d="M13 18a13 13 0 0 0 0-16" strokeLinecap="round" />
                    </svg>
                  </div>

                  <div className="relative z-10 flex items-end justify-between">
                    <div className="flex items-center gap-1 font-display text-[11px] font-extrabold tracking-tight text-white">
                      <span className="flex flex-col items-center gap-[1.5px]" aria-hidden="true">
                        <span className="w-1 h-1 rounded-full bg-white" />
                        <span className="w-2 h-1 rounded-full bg-white" />
                        <span className="w-1 h-1 rounded-full bg-white" />
                      </span>
                      <span>Nickel</span>
                    </div>
                    <div className="flex -space-x-1.5">
                      <span className="w-4 h-4 rounded-full bg-white/45" />
                      <span className="w-4 h-4 rounded-full bg-white/30" />
                    </div>
                  </div>
                </div>
              </div>
            </button>

            {/* Right Typography & Primary Orange CTA Column */}
            <div className="text-center md:text-left max-w-[540px]">
              <h1 className="font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-extrabold leading-[1.1] tracking-tight text-balance">
                <span className="block text-white">1 ACCOUNT + 1 CARD + 1 RIB</span>
                <span className="block text-[#FF5C00] mt-1">AND ZERO OVERDRAFT FEES</span>
              </h1>
              <p className="text-sm sm:text-base text-neutral-300 mt-3.5 mb-7">
                Offer open to everyone for €25/year · French FR76 IBAN &amp; local cash access
              </p>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#FF5C00] hover:bg-[#e85300] text-white font-bold text-sm sm:text-base shadow-lg shadow-[#FF5C00]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open an account in 5 minutes
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="inline-flex items-center justify-center px-6 py-3.5 rounded-full border border-white/25 hover:bg-white/10 text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Clean White Trust Strip Anchored at Base of Hero */}
        <div className="bg-white dark:bg-[#0D0F13] border-b border-stone-200 dark:border-neutral-800 text-[#14161B] dark:text-white">
          <div className="max-w-[1200px] mx-auto px-6 py-7 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                5 minutes
              </div>
              <div className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                To open your account
              </div>
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                €25 / year
              </div>
              <div className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Standard subscription price
              </div>
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                €0 overdraft
              </div>
              <div className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                No hidden agios or penalties
              </div>
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                10,000+
              </div>
              <div className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Partner cash points in France
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Nickel Signature "How to Open in 3 Simple Steps" */}
      <section className="max-w-[1200px] mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Open your account online or at a neighborhood partner shop.
            </h2>
            <p className="mt-2.5 text-neutral-600 dark:text-neutral-400">
              All you need is an ID reference and a mobile phone number. Zero paperwork, zero income condition.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 shrink-0">
            <button
              type="button"
              onClick={() => setOnboardingMode('pos')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                onboardingMode === 'pos'
                  ? 'bg-[#FFE000] text-[#14161B]'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              At a Partner Shop (Tabac)
            </button>
            <button
              type="button"
              onClick={() => setOnboardingMode('online')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                onboardingMode === 'online'
                  ? 'bg-[#FFE000] text-[#14161B]'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Online Delivery
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(onboardingMode === 'pos'
            ? [
                {
                  step: '01',
                  title: 'Bring a phone & ID',
                  desc: 'Over 190 passport types, EU ID cards, and residence permits are supported in the Nickel model.',
                },
                {
                  step: '02',
                  title: 'Register at a local terminal',
                  desc: 'Complete your profile in 5 minutes at a neighborhood Tabac-Presse kiosk or right here online.',
                },
                {
                  step: '03',
                  title: 'Walk out with your card & RIB',
                  desc: 'Activate your Classic card immediately at the counter and print your French IBAN on the spot.',
                },
              ]
            : [
                {
                  step: '01',
                  title: 'Register in 5 minutes online',
                  desc: 'Create your Nickel account from your phone or computer with instant French IBAN issuance.',
                },
                {
                  step: '02',
                  title: 'Choose your card finish',
                  desc: 'Pick Classic, My Nickel, Chrome, or Metal and configure contactless & online payment controls.',
                },
                {
                  step: '03',
                  title: 'Start using your account',
                  desc: 'Top up your balance, send SEPA transfers between IBANs, and track real-time spending analytics.',
                },
              ]
          ).map((item) => (
            <div
              key={item.step}
              className="rounded-2xl bg-stone-50 dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-7"
            >
              <div className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#FFE000] text-[#14161B] font-mono text-sm font-extrabold mb-4">
                {item.step}
              </div>
              <h3 className="font-display text-lg font-bold mb-2">{item.title}</h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: 4 Card Offers Showcase (Classic, My Nickel, Chrome, Metal) */}
      <section className="bg-stone-50 dark:bg-neutral-900/50 border-y border-stone-200 dark:border-neutral-800 py-16">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
                4 cards adapted to your everyday needs.
              </h2>
              <p className="mt-2.5 text-neutral-600 dark:text-neutral-400">
                Start with Classic at €25/year or upgrade anytime inside the Customer Dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/cards')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#14161B] dark:text-[#FFE000] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Full card comparison matrix</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CARD_TIERS.map((tier) => {
              const isSelected = selectedCard === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedCard(tier.id)}
                  className={`text-left rounded-2xl p-5 border transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'bg-white dark:bg-neutral-900 border-[#14161B] dark:border-[#FFE000] shadow-md'
                      : 'bg-white dark:bg-neutral-900 border-stone-200 dark:border-neutral-800 hover:border-stone-300'
                  }`}
                >
                  <div>
                    <div className="mb-4">
                      <InteractiveCardVisual tierId={tier.id} compact />
                    </div>
                    <h3 className="font-display text-lg font-extrabold">{tier.name}</h3>
                    <div className="font-mono text-sm font-bold text-neutral-700 dark:text-[#FFE000] mt-0.5 mb-2">
                      {tier.annualRef}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      {tier.subtitle}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-stone-200 dark:border-neutral-800 text-xs font-semibold flex items-center justify-between">
                    <span>{isSelected ? 'Selected below' : 'Inspect details'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Card Breakdown + Studio Photo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-white dark:bg-neutral-900 rounded-2xl border border-stone-200 dark:border-neutral-800 p-6 sm:p-8">
            <div className="lg:col-span-6 space-y-4">
              <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
                Selected Card Profile
              </div>
              <h3 className="font-display text-2xl font-extrabold">
                {activeCard.name} — <span className="font-mono">{activeCard.annualRef}</span>
              </h3>
              <div className="divide-y divide-stone-200 dark:divide-neutral-800 text-sm">
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-neutral-500">Foreign &amp; ATM Fees</span>
                  <span className="font-semibold text-right">{activeCard.fxFee}</span>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-neutral-500">SEPA Transfers</span>
                  <span className="font-semibold text-right">{activeCard.sepa}</span>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-neutral-500">Partner Shop Cash</span>
                  <span className="font-semibold text-right">{activeCard.cashDeposit}</span>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-neutral-500">Account Protection</span>
                  <span className="font-semibold text-right">{activeCard.insurance}</span>
                </div>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="px-5 py-3 rounded-xl bg-[#FFE000] text-[#14161B] font-bold text-sm hover:bg-[#efd200] transition-colors"
                >
                  Open Account with {activeCard.name}
                </button>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-neutral-800">
                <img
                  src={CARDS_IMG}
                  alt="Nickel yellow, brushed chrome, and matte black metal payment cards"
                  referrerPolicy="no-referrer"
                  className="w-full h-72 object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Dark Contrast Band — Neighborhood Point de Vente Network */}
      <section className="bg-[#14161B] text-white py-16">
        <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-neutral-800">
              <img
                src={TABAC_IMG}
                alt="French neighborhood corner shop counter for cash deposits and withdrawals"
                referrerPolicy="no-referrer"
                className="w-full h-[360px] object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-bold text-[#FFE000] tracking-wide">
              Point de Vente Network · Everyday Proximity
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Deposit and withdraw cash right in your neighborhood.
            </h2>
            <p className="text-neutral-300 leading-relaxed">
              Just like France&apos;s corner-shop banking network, partner tobacconists and local newsagents serve as everyday cash counters — no branch appointments required.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl bg-neutral-900 border border-neutral-800 p-4">
                <div className="font-mono text-lg font-extrabold text-[#FFE000]">3 free / month</div>
                <div className="text-xs text-neutral-300 mt-1">
                  Partner cash withdrawals, then €0.50 (Unlimited on Metal)
                </div>
              </div>
              <div className="rounded-xl bg-neutral-900 border border-neutral-800 p-4">
                <div className="font-mono text-lg font-extrabold text-[#FFE000]">Free SEPA</div>
                <div className="text-xs text-neutral-300 mt-1">
                  Receive salaries, benefits, or instant transfers via your FR76 IBAN
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/services')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FFE000] text-[#14161B] font-bold text-sm hover:bg-[#efd200] transition-colors"
            >
              <span>Explore everyday services</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Section 5: Interactive Mobile App Preview + Lifestyle Shot */}
      <section className="max-w-[1200px] mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 flex justify-center">
            {/* Interactive Live Phone Mockup */}
            <div className="w-full max-w-[330px] rounded-[34px] bg-[#14161B] p-3.5 shadow-2xl border border-neutral-800 text-white">
              <div className="rounded-[24px] bg-white dark:bg-neutral-900 text-[#14161B] dark:text-white p-5 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="font-display font-extrabold text-base flex items-center gap-1.5">
                    <span className="inline-block w-2 h-4 rounded-xs bg-[#FFE000]" />
                    <span>Nickel App</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhoneHideBalance((v) => !v)}
                    className="p-1.5 rounded-lg bg-stone-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                    aria-label="Toggle balance visibility"
                  >
                    {phoneHideBalance ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                </div>

                <div className="rounded-2xl bg-[#FFE000] text-[#14161B] p-4">
                  <div className="text-[11px] font-semibold opacity-80">Available Balance</div>
                  <div className="font-mono text-2xl font-extrabold tabular-nums mt-0.5">
                    {phoneHideBalance ? '••••• €' : '1 842,65 €'}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] font-mono opacity-80">
                    <span>FR76 1759 •••• 409</span>
                    <span>{phoneCardFrozen ? 'CARD FROZEN' : 'ACTIVE'}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs border border-stone-200 dark:border-neutral-800 rounded-xl px-3.5 py-2.5">
                  <span className="font-semibold">Instant Card Freeze</span>
                  <button
                    type="button"
                    onClick={() => setPhoneCardFrozen((v) => !v)}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] transition-colors ${
                      phoneCardFrozen
                        ? 'bg-red-600 text-white'
                        : 'bg-[#14161B] text-white dark:bg-[#FFE000] dark:text-[#14161B]'
                    }`}
                  >
                    {phoneCardFrozen ? 'Unfreeze' : 'Freeze'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold text-neutral-500">Recent Activity</div>
                  {[
                    { name: 'Tabac Saint-Lazare', sub: 'Cash Deposit', amt: '+150,00 €', credit: true },
                    { name: 'Carrefour City Paris', sub: 'Card Payment', amt: '-68,40 €', credit: false },
                    { name: 'Café de Flore', sub: 'Contactless', amt: '-18,50 €', credit: false },
                  ].map((tx) => (
                    <div key={tx.name} className="flex items-center justify-between text-xs py-1">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-stone-100 dark:bg-neutral-800 flex items-center justify-center">
                          {tx.credit ? (
                            <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5 text-neutral-600 dark:text-neutral-300" />
                          )}
                        </div>
                        <div>
                          <div className="font-semibold">{tx.name}</div>
                          <div className="text-[10px] text-neutral-500">{tx.sub}</div>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          tx.credit ? 'text-emerald-600' : ''
                        }`}
                      >
                        {phoneHideBalance ? '••• €' : tx.amt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Real-time notifications, spending insights, and one-tap security.
            </h2>
            <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Manage your everyday banking directly from the Client Space: copy your French IBAN, hide balances with one click, freeze your Mastercard, or monitor spending categories in real time.
            </p>
            <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-neutral-800">
              <img
                src={MOBILE_IMG}
                alt="Minimalist smartphone alongside a yellow leather cardholder"
                referrerPolicy="no-referrer"
                className="w-full h-56 object-cover"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-5 py-3 rounded-xl bg-[#14161B] dark:bg-[#FFE000] text-white dark:text-[#14161B] font-bold text-sm"
              >
                Access Client Space
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="px-5 py-3 rounded-xl border border-stone-300 dark:border-neutral-700 font-semibold text-sm hover:bg-stone-100 dark:hover:bg-neutral-800"
              >
                Open an Account
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Transparent Pricing Summary Banner */}
      <section className="max-w-[1200px] mx-auto px-6 pb-20">
        <div className="rounded-2xl bg-[#FFE000] text-[#14161B] p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold mb-2 text-balance">
              No surprises. Transparent fees from day one.
            </h2>
            <p className="text-sm sm:text-base text-[#14161B]/85 leading-relaxed">
              Free bank transfer top-ups, free SEPA transfers, zero overdraft penalties, and clear answers in our Help Center.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/offers')}
              className="px-6 py-3.5 rounded-xl bg-[#14161B] text-white font-bold text-sm hover:bg-neutral-800 transition-colors"
            >
              View Full Price List
            </button>
            <button
              type="button"
              onClick={() => navigate('/help')}
              className="px-5 py-3.5 rounded-xl bg-white/85 text-[#14161B] font-semibold text-sm hover:bg-white transition-colors"
            >
              Help &amp; FAQ
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

// 2. ABOUT PAGE
export function AboutPage() {
  const { navigate } = useApp();
  return (
    <div className="max-w-[1200px] mx-auto px-6 py-16 space-y-16">
      <div className="max-w-3xl">
        <p className="text-xs font-bold text-neutral-600 dark:text-[#FFE000] mb-3">
          About Nickel · Everyday Banking
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-balance mb-5">
          Built around inclusive, neighborhood-first everyday banking.
        </h1>
        <p className="text-lg text-neutral-600 dark:text-neutral-300 leading-relaxed">
          Nickel pairs straightforward French banking tools with 10,000+ neighborhood partner points so anyone can open an account in minutes with clear, predictable pricing.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-8 border-t border-stone-200 dark:border-neutral-800">
        <div>
          <h3 className="font-display text-lg font-bold mb-2">Radical Simplicity</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            No hidden overdraft penalties or confusing tiered jargon. Every fee, transfer status, and card limit is displayed upfront.
          </p>
        </div>
        <div>
          <h3 className="font-display text-lg font-bold mb-2">Neighborhood Proximity</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Deposit and withdraw cash at local partner tobacconists and newsagents across France without waiting for a branch appointment.
          </p>
        </div>
        <div>
          <h3 className="font-display text-lg font-bold mb-2">Real-Time Protection</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Freeze your card in one tap, configure contactless or online spending rules, and monitor every euro from your Client Space.
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#FFE000] text-[#14161B] p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <h3 className="font-display text-xl font-extrabold mb-1">Ready in under 5 minutes</h3>
          <p className="text-sm text-[#14161B]/85">
            Open your Nickel account today to receive your French IBAN and choose your card finish.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/register')}
          className="px-5 py-2.5 rounded-xl bg-[#14161B] text-white font-bold text-sm hover:bg-neutral-800 transition-colors shrink-0"
        >
          Open an Account
        </button>
      </div>
    </div>
  );
}

// 3. OFFERS & PRICES PAGE
export function OffersPage() {
  const { navigate } = useApp();
  const [monthlyFxSpend, setMonthlyFxSpend] = useState(300);

  return (
    <div>
      <section className="bg-[#FFE000] text-[#14161B] py-14">
        <div className="max-w-[1200px] mx-auto px-6">
          <p className="text-xs font-bold text-[#14161B]/80 mb-2">Prices &amp; Account Offers · EUR Accounts</p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-balance max-w-3xl mb-4">
            Clear, honest pricing with zero overdraft fees.
          </h1>
          <p className="text-base sm:text-lg text-[#14161B]/85 max-w-2xl">
            Every Nickel account includes a French RIB (FR76), unlimited SEPA transfers, and real-time balance controls.
          </p>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-16 space-y-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {CARD_TIERS.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl p-6 flex flex-col justify-between border ${
                plan.id === 'METAL'
                  ? 'bg-[#14161B] text-white border-neutral-800'
                  : 'bg-white dark:bg-neutral-900 border-stone-200 dark:border-neutral-800'
              }`}
            >
              <div>
                <h2 className="font-display text-xl font-extrabold mb-1">{plan.name}</h2>
                <div className={`font-mono text-2xl font-extrabold tabular-nums mb-2 ${plan.id === 'METAL' ? 'text-[#FFE000]' : ''}`}>
                  {plan.annualRef}
                </div>
                <p className={`text-xs mb-5 ${plan.id === 'METAL' ? 'text-neutral-400' : 'text-neutral-500'}`}>
                  {plan.subtitle}
                </p>
                <ul className="space-y-2.5 text-xs mb-6">
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#FFE000]" />
                    <span>{plan.fxFee}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#FFE000]" />
                    <span>{plan.sepa}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#FFE000]" />
                    <span>{plan.cashDeposit}</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className={`w-full py-2.5 rounded-xl font-bold text-xs transition-colors ${
                  plan.id === 'METAL'
                    ? 'bg-[#FFE000] text-[#14161B] hover:bg-[#efd200]'
                    : 'bg-[#14161B] dark:bg-[#FFE000] text-white dark:text-[#14161B]'
                }`}
              >
                Choose {plan.name}
              </button>
            </div>
          ))}
        </div>

        {/* Detailed Transaction Fee Table */}
        <div className="space-y-6">
          <h2 className="font-display text-2xl font-extrabold">Transaction &amp; Fee Schedule</h2>
          <div className="overflow-x-auto rounded-2xl border border-stone-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-stone-200 dark:border-neutral-800 bg-stone-50 dark:bg-neutral-950/60 text-xs font-bold text-neutral-600 dark:text-neutral-400">
                  <th className="py-4 px-5">Operation</th>
                  <th className="py-4 px-5">Classic / My Nickel</th>
                  <th className="py-4 px-5">Chrome</th>
                  <th className="py-4 px-5">Metal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-neutral-800 text-sm">
                {[
                  ['Bank transfer top-up & SEPA transfers', 'Free', 'Free', 'Free'],
                  ['Card payments in Eurozone (€)', 'Free', 'Free', 'Free'],
                  ['Card payments in foreign currencies', '€1.50 / payment', 'Free', 'Free'],
                  ['Cash withdrawal at Partner Shop (France)', '3 free/mo, then €0.50', '3 free/mo, then €0.50', 'Unlimited Free'],
                  ['ATM withdrawal in Euros (SEPA)', '€1.50', '€1.50', 'Free'],
                  ['ATM withdrawal outside Eurozone', '€2.50', '€1.50', 'Free'],
                  ['Cash deposit at Partner Shop', '3% of amount', '3% of amount', '3% of amount'],
                  ['Instant top-up by card', '2% of amount', '2% of amount', 'Free'],
                  ['Overdraft / Agios fees', '€0 (Blocked)', '€0 (Blocked)', '€0 (Blocked)'],
                ].map(([op, c1, c2, c3]) => (
                  <tr key={op}>
                    <td className="py-3.5 px-5 font-medium">{op}</td>
                    <td className="py-3.5 px-5 font-mono text-xs">{c1}</td>
                    <td className="py-3.5 px-5 font-mono text-xs">{c2}</td>
                    <td className="py-3.5 px-5 font-mono text-xs font-bold text-emerald-700 dark:text-[#FFE000]">
                      {c3}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Interactive FX Fee Savings Calculator */}
        <div className="rounded-2xl bg-stone-50 dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8">
          <h3 className="font-display text-xl font-bold mb-2">Travel FX Savings Calculator</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            Compare foreign-currency spending costs between a typical 2.5% bank fee and Nickel Chrome / Metal.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div>
              <label className="flex items-center justify-between text-sm font-medium mb-2">
                <span>Monthly non-EUR card spend</span>
                <span className="font-mono font-bold tabular-nums">{monthlyFxSpend} € / mo</span>
              </label>
              <input
                type="range"
                min={0}
                max={3000}
                step={50}
                value={monthlyFxSpend}
                onChange={(e) => setMonthlyFxSpend(Number(e.target.value))}
                className="w-full accent-[#FFE000]"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-white dark:bg-neutral-950 border border-stone-200 dark:border-neutral-800 p-4">
                <div className="text-xs text-neutral-500">Typical Bank 2.5% FX</div>
                <div className="font-mono text-xl font-bold tabular-nums mt-1">
                  {(monthlyFxSpend * 12 * 0.025).toFixed(0)} € / yr
                </div>
              </div>
              <div className="rounded-xl bg-[#FFE000] text-[#14161B] p-4">
                <div className="text-xs font-semibold">Nickel Chrome / Metal</div>
                <div className="font-mono text-xl font-extrabold tabular-nums mt-1">0 € FX fees</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 4. CARD COMPARISON PAGE
export function CardsPage() {
  const { navigate } = useApp();
  const [previewTier, setPreviewTier] = useState('METAL');
  const [previewName, setPreviewName] = useState('CAMILLE LAURENT');

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-16 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6">
          <p className="text-xs font-bold text-neutral-600 dark:text-[#FFE000] mb-3">
            Card Comparison · Interactive Preview
          </p>
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-balance mb-4">
            Compare all 4 Nickel cards side by side.
          </h1>
          <p className="text-neutral-600 dark:text-neutral-300 mb-6">
            Customize the virtual card preview below with your own name and preferred card tier.
          </p>
          <div className="space-y-4 max-w-sm">
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Cardholder Name
              </label>
              <input
                type="text"
                maxLength={24}
                value={previewName}
                onChange={(e) => setPreviewName(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {CARD_TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPreviewTier(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    previewTier === t.id
                      ? 'bg-[#FFE000] text-[#14161B] border-[#FFE000]'
                      : 'border-stone-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="lg:col-span-6 flex justify-center">
          <InteractiveCardVisual tierId={previewTier} holderName={previewName || 'CAMILLE LAURENT'} />
        </div>
      </div>

      {/* Comparison Matrix */}
      <div className="overflow-x-auto rounded-2xl border border-stone-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-stone-200 dark:border-neutral-800 bg-stone-50 dark:bg-neutral-950/60 text-xs font-bold text-neutral-600 dark:text-neutral-400">
              <th className="py-4 px-5">Feature</th>
              {CARD_TIERS.map((t) => (
                <th key={t.id} className="py-4 px-5 text-[#14161B] dark:text-white">
                  {t.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-neutral-800 text-sm">
            <tr>
              <td className="py-4 px-5 font-medium">Annual Reference</td>
              {CARD_TIERS.map((t) => (
                <td key={t.id} className="py-4 px-5 font-mono font-bold tabular-nums">
                  {t.annualRef}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-4 px-5 font-medium">Foreign Currency Fees</td>
              {CARD_TIERS.map((t) => (
                <td key={t.id} className="py-4 px-5 text-neutral-600 dark:text-neutral-300">
                  {t.fxFee}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-4 px-5 font-medium">SEPA Transfers</td>
              {CARD_TIERS.map((t) => (
                <td key={t.id} className="py-4 px-5 text-neutral-600 dark:text-neutral-300">
                  {t.sepa}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-4 px-5 font-medium">Partner Shop Cash</td>
              {CARD_TIERS.map((t) => (
                <td key={t.id} className="py-4 px-5 text-neutral-600 dark:text-neutral-300">
                  {t.cashDeposit}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-4 px-5 font-medium">Protection</td>
              {CARD_TIERS.map((t) => (
                <td key={t.id} className="py-4 px-5 text-neutral-600 dark:text-neutral-300">
                  {t.insurance}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => navigate('/register')}
          className="px-6 py-3.5 rounded-xl bg-[#FFE000] text-[#14161B] font-bold text-sm hover:bg-[#efd200] transition-colors"
        >
          Open an Account &amp; Customize Card
        </button>
      </div>
    </div>
  );
}

// 5. SERVICES PAGE
export function ServicesPage() {
  const { navigate } = useApp();
  const [cashAmount, setCashAmount] = useState(100);

  return (
    <div>
      <section className="bg-[#14161B] text-white py-14">
        <div className="max-w-[1200px] mx-auto px-6">
          <p className="text-xs font-bold text-[#FFE000] mb-2">
            Everyday Services · Point de Vente &amp; Digital
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-balance max-w-3xl mb-4">
            Practical services built for neighborhood life and travel.
          </h1>
          <p className="text-base sm:text-lg text-neutral-300 max-w-2xl">
            From counter cash deposits and SEPA transfers to mobile wallet readiness and real-time card controls.
          </p>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-16 space-y-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Store,
              title: 'Partner Cash Deposits & Withdrawals',
              desc: '3 free cash withdrawals per month at partner Tabac-Presse points (€0.50 thereafter; free on Metal). Cash deposits carry a transparent 3% fee.',
            },
            {
              icon: Globe,
              title: 'SEPA Credit & Instant Transfers',
              desc: 'Receive salaries or benefits with your French FR76 IBAN and send SEPA transfers to other IBANs with zero transfer fees.',
            },
            {
              icon: Lock,
              title: 'Instant Card Freeze & Security',
              desc: 'Freeze or unfreeze your card immediately, toggle online payments, or view your CVV inside your Client Space.',
            },
            {
              icon: Smartphone,
              title: 'Apple Pay & Google Pay Ready',
              desc: 'Seamless contactless mobile wallet support alongside instant transaction alerts (60 free SMS alerts/yr included).',
            },
            {
              icon: ShieldCheck,
              title: 'Zero Overdraft & Compliance',
              desc: 'Balances never go negative automatically. High-value transfers of 500 € or more undergo dedicated compliance review.',
            },
            {
              icon: CreditCard,
              title: 'International Transfers & Protection',
              desc: 'Send money abroad cleanly and enjoy travel delay, purchase, and medical coverage on Chrome and Metal cards.',
            },
          ].map((svc) => (
            <div
              key={svc.title}
              className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-7"
            >
              <svc.icon className="h-6 w-6 text-[#14161B] dark:text-[#FFE000] mb-4" />
              <h3 className="font-display text-lg font-bold mb-2">{svc.title}</h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">{svc.desc}</p>
            </div>
          ))}
        </div>

        {/* Partner Cash Deposit Slip Estimator */}
        <div className="rounded-2xl bg-stone-50 dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <h3 className="font-display text-2xl font-bold mb-2">Partner Counter Deposit Calculator</h3>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-5">
              Estimate your Point de Vente cash deposit slip before visiting a neighborhood partner counter or depositing in your Client Space.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {[50, 100, 250, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCashAmount(amt)}
                  className={`px-4 py-2 rounded-lg font-mono text-sm font-bold border transition-colors ${
                    cashAmount === amt
                      ? 'bg-[#FFE000] text-[#14161B] border-[#FFE000]'
                      : 'bg-white dark:bg-neutral-950 border-stone-300 dark:border-neutral-700'
                  }`}
                >
                  +{amt} €
                </button>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 rounded-xl bg-white dark:bg-neutral-950 border border-stone-200 dark:border-neutral-800 p-6">
            <div className="text-xs text-neutral-500 mb-1">Partner Counter Slip</div>
            <div className="font-display font-bold text-lg mb-3">Tabac Saint-Lazare · Paris 9e</div>
            <div className="flex justify-between text-sm py-2 border-y border-stone-200 dark:border-neutral-800">
              <span className="text-neutral-500">Deposit Amount</span>
              <span className="font-mono font-bold tabular-nums">+{cashAmount.toFixed(2)} €</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="mt-4 w-full py-2.5 rounded-lg bg-[#14161B] dark:bg-[#FFE000] text-white dark:text-[#14161B] text-xs font-bold"
            >
              Open Account &amp; Deposit Funds
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 6. HELP & FAQ PAGE
const FAQ_ITEMS = [
  {
    cat: 'Account & RIB',
    q: 'How do I open a Nickel account?',
    a: 'Click "Open an account in 5 minutes" from the homepage, fill in your name, email, phone number, and password, and you will immediately receive your personal NVL-FR account ID and French FR76 IBAN.',
  },
  {
    cat: 'Account & RIB',
    q: 'Can I receive my salary or send SEPA transfers with my FR76 IBAN?',
    a: 'Yes. Your French FR76 IBAN and BIC (NVLLFRPPXXX) are available in your Client Space under Overview and Account & RIB, and you can transfer funds directly between Nickel IBANs.',
  },
  {
    cat: 'Cards & PIN',
    q: 'Can I freeze my card or change my monthly spending limit?',
    a: 'Yes. Inside your Client Space under "My Card", you can flip the card to view its CVV, freeze or unfreeze it immediately, toggle contactless and online payments, and switch card finishes.',
  },
  {
    cat: 'Partner Shops',
    q: 'Why do some SEPA transfers or high-value operations show as PENDING?',
    a: 'Operations of 500.00 € or more, or transfers flagged for manual verification, enter our compliance review queue and settle immediately once approved by Nickel Operations.',
  },
  {
    cat: 'Security',
    q: 'How is my account protected against unauthorized access?',
    a: 'All passwords are hashed with bcrypt, active sessions use signed revocable tokens, and changing your password automatically signs out other active sessions.',
  },
];

export function HelpPage() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');

  const categories = ['All', 'Account & RIB', 'Cards & PIN', 'Partner Shops', 'Security'];
  const filtered = FAQ_ITEMS.filter((item) => {
    const matchesCat = cat === 'All' || item.cat === cat;
    const matchesQ =
      !query.trim() ||
      item.q.toLowerCase().includes(query.toLowerCase()) ||
      item.a.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQ;
  });

  return (
    <div className="max-w-[960px] mx-auto px-6 py-16 space-y-10">
      <div>
        <p className="text-xs font-bold text-neutral-600 dark:text-[#FFE000] mb-3">
          Help Center &amp; FAQ
        </p>
        <h1 className="font-display text-4xl font-extrabold tracking-tight mb-4">
          How can we help you?
        </h1>
        <div className="relative">
          <Search className="h-4 w-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions about RIB, cards, pending approvals..."
            className="w-full rounded-xl border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 pl-11 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              cat === c
                ? 'bg-[#FFE000] text-[#14161B]'
                : 'bg-stone-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-stone-200 dark:hover:bg-neutral-800'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="divide-y divide-stone-200 dark:divide-neutral-800 border-y border-stone-200 dark:border-neutral-800">
        {filtered.map((item) => (
          <div key={item.q} className="py-6">
            <div className="text-xs text-neutral-500 mb-1.5">{item.cat}</div>
            <h3 className="font-display text-lg font-bold mb-2 flex items-start gap-2.5">
              <HelpCircle className="h-5 w-5 text-[#14161B] dark:text-[#FFE000] shrink-0 mt-0.5" />
              <span>{item.q}</span>
            </h3>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed pl-7">
              {item.a}
            </p>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="py-12 text-center text-sm text-neutral-500">
            No FAQ entries matched your search.
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-stone-200 dark:border-neutral-800 bg-stone-50 dark:bg-neutral-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold">Need direct bank support?</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Chat with Nickel WhatsApp Customer Care at{' '}
            <span className="font-mono font-semibold text-neutral-900 dark:text-white">
              {WHATSAPP_SUPPORT_DISPLAY}
            </span>
            .
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.Tawk_API?.maximize?.()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFE000] hover:bg-[#efd200] text-neutral-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Open Live Chat</span>
          </button>
          <a
            href={getWhatsAppSupportUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-neutral-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Chat on WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}

// 7. CONTACT PAGE
export function ContactPage() {
  const { pushToast, firebaseUser } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Account & Card Support');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await submitSupportInquiry(firebaseUser?.uid || null, { name, email, topic, message });
      setSubmitted(true);
      pushToast('success', 'Support inquiry submitted.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12">
      <div className="lg:col-span-5 space-y-6">
        <p className="text-xs font-bold text-neutral-600 dark:text-[#FFE000]">
          Contact · Customer Support
        </p>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">
          Get in touch with the Nickel Support team.
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
          Have a question about opening an account, your FR76 IBAN, or card controls? Send our team a message below.
        </p>
        <div className="space-y-4 pt-4 border-t border-stone-200 dark:border-neutral-800 text-sm">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-neutral-800 bg-stone-50 dark:bg-neutral-900 p-4">
            <div className="flex items-center gap-3 min-w-0">
              <MessageCircle className="h-5 w-5 text-[#25D366] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  WhatsApp Customer Care
                </div>
                <div className="font-mono font-semibold text-neutral-900 dark:text-white">
                  {WHATSAPP_SUPPORT_DISPLAY}
                </div>
              </div>
            </div>
            <a
              href={getWhatsAppSupportUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg bg-[#25D366] hover:bg-[#1fb858] text-neutral-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              Chat on WhatsApp
            </a>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-neutral-800 bg-stone-50 dark:bg-neutral-900 p-4">
            <div className="min-w-0">
              <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                24/7 Live Web Chat
              </div>
              <div className="font-semibold text-neutral-900 dark:text-white">
                Nickel Instant Support
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.Tawk_API?.maximize?.()}
              className="px-3.5 py-2 rounded-lg bg-[#FFE000] hover:bg-[#efd200] text-neutral-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              Open Live Chat
            </button>
          </div>
          <div className="flex items-center gap-3">
            <Mail className="h-4 w-4 text-neutral-500" />
            <span>support@nickel.fr</span>
          </div>
          <div className="flex items-center gap-3">
            <MapPin className="h-4 w-4 text-neutral-500" />
            <span>18 Rue de Rivoli, 75004 Paris, France</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        {submitted ? (
          <div className="rounded-2xl bg-stone-50 dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8">
            <h2 className="font-display text-2xl font-bold mb-2">Message received</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
              Thank you, {name}. Your support request has been logged and our team will reply to {email}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setName('');
                setEmail('');
                setMessage('');
              }}
              className="px-5 py-2.5 rounded-xl bg-[#FFE000] text-[#14161B] font-bold text-sm"
            >
              Send another message
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 space-y-5"
          >
            {error && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Topic</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              >
                <option>Account &amp; Card Support</option>
                <option>SEPA Transfer Question</option>
                <option>Card Lost or Frozen</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Message</label>
              <textarea
                rows={4}
                required
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#FFE000] text-[#14161B] font-bold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
