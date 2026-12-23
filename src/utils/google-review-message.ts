export interface GoogleReviewMessageParams {
  customerName?: string | null;
  companyName?: string | null;
  featuredService?: string | null;
  reviewUrl?: string | null;
}

/**
 * Monta a mensagem padrão de pedido de avaliação no Google via WhatsApp,
 * incentivando o cliente a mencionar o serviço realizado (boost de SEO Local).
 */
export function buildGoogleReviewWhatsAppMessage({
  customerName,
  companyName,
  featuredService,
  reviewUrl,
}: GoogleReviewMessageParams): string {
  const cleanCustomer = String(customerName || "").trim() || "cliente";
  const cleanCompany = String(companyName || "").trim() || "nossa equipe";
  const cleanService = String(featuredService || "").trim();
  const cleanLink = String(reviewUrl || "").trim();

  const serviceHint = cleanService
    ? ` — se quiser mencionar qual serviço foi realizado (ex: ${cleanService}), melhor ainda!`
    : " — se quiser mencionar qual serviço foi realizado, melhor ainda!";

  const linkPart = cleanLink ? ` Segue o link: ${cleanLink}.` : "";

  return `Olá, ${cleanCustomer}! Tudo bem? Aqui é da ${cleanCompany}! Obrigado mais uma vez por confiar o seu serviço à nossa equipe. Se puder deixar uma avaliação rápida pra gente no Google, ajuda muito o nosso trabalho na região${serviceHint}${linkPart} Qualquer coisa que precisar, estamos à disposição!`;
}
