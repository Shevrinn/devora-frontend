export type PaymentMethodItem = {
  id: string;
  name: string;
  category: "credits" | "idr" | "usd";
  description: string | null;
  isActive: boolean;
  visibility?: "active" | "inactive" | "private";
  available?: boolean;
  unavailableReason?: string | null;
};

export type PaymentChannel = {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  icon: string | null;
  visibility: string;
  available: boolean;
  preferredGatewayId: string | null;
  gateways: { id: string }[];
};

export function planPaymentOptions(
  plan: { paymentMethods?: string[]; price: number },
  methods: PaymentMethodItem[],
  channels: PaymentChannel[] | null,
  idrToCredits: number,
  balance: number,
) {
  const rails = plan.paymentMethods?.length ? plan.paymentMethods : ["IDR"];
  const categories = new Set<string>();
  if (rails.includes("IDR")) categories.add("idr");
  if (rails.includes("USD")) categories.add("usd");
  if (rails.includes("CREDITS") && plan.price > 0) categories.add("credits");
  const visibleChannels = (channels ?? []).filter(c =>
    (c.visibility === "active" || c.visibility === "private") && categories.has(c.category),
  );
  // External processors are only selectable via a channel's preferred gateway.
  // Credits is an internal method and normally has no channel at all.
  const linkedIds = new Set((channels ?? []).flatMap(c => c.gateways.map(g => g.id)));
  const creditsEquivalent = idrToCredits > 0 ? Math.round(plan.price / idrToCredits) : 0;
  const eligibleMethods = methods.filter(m =>
    m.category === "credits" && categories.has(m.category) && !linkedIds.has(m.id),
  ).map(m => {
    const visible = m.visibility === "active" || m.visibility === "private" || m.isActive;
    const insufficient = creditsEquivalent > 0 && balance < creditsEquivalent;
    const disabledReason = m.available === false
      ? (m.unavailableReason || "Temporarily unavailable").replace(/^\s*·\s*/, "")
      : !visible ? "Unavailable" : insufficient ? "Insufficient credits" : null;
    return { ...m, disabledReason };
  });
  return {
    channels: visibleChannels,
    methods: eligibleMethods,
    creditsEquivalent,
    selectedMethodId: visibleChannels.find(c => c.available && c.preferredGatewayId)?.preferredGatewayId
      ?? eligibleMethods.find(m => m.disabledReason === null)?.id ?? "",
  };
}
