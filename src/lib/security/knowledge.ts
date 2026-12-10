export const knowledgeVersion = 1;

type Localized = { en: string; pt: string };
type Rule = {
  id: string;
  title: Localized;
  description: Localized;
  applicability: Localized;
  impact: Localized;
  recommendation: Localized;
  severityRationale: Localized;
  limitations: Localized;
  reference: string;
};

const commonRationale: Localized = {
  en: "Observation from one authorized HEAD response; exploitability was not tested.",
  pt: "Observação de uma resposta HEAD autorizada; a explorabilidade não foi testada.",
};
const commonLimit: Localized = {
  en: "A HEAD response alone does not prove browser behavior or an exploitable vulnerability.",
  pt: "Uma resposta HEAD isolada não comprova o comportamento do navegador nem uma vulnerabilidade explorável.",
};
const rules: Rule[] = [
  [
    "content-security-policy",
    "Content Security Policy",
    "Controls which resources a page may load.",
    "Controla quais recursos uma página pode carregar.",
    "Web pages that render active content.",
    "Páginas web que exibem conteúdo ativo.",
    "An absent or weak policy may reduce defense against injected content.",
    "Uma política ausente ou fraca pode reduzir a defesa contra conteúdo injetado.",
    "Define and test a policy suited to the application; consider Report-Only before enforcement.",
    "Defina e teste uma política adequada à aplicação; considere Report-Only antes de aplicar.",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy",
  ],
  [
    "strict-transport-security",
    "HTTP Strict Transport Security",
    "Instructs browsers to use HTTPS on future visits.",
    "Instrui navegadores a usar HTTPS em visitas futuras.",
    "HTTPS responses on a domain name.",
    "Respostas HTTPS em um nome de domínio.",
    "Without HSTS, future HTTP visits may not be upgraded by the browser.",
    "Sem HSTS, visitas HTTP futuras podem não ser atualizadas pelo navegador.",
    "Review HTTPS deployment and set an appropriate max-age after testing.",
    "Revise a implantação HTTPS e defina max-age adequado após testes.",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security",
  ],
  [
    "x-content-type-options",
    "X-Content-Type-Options",
    "Limits MIME type sniffing when set to nosniff.",
    "Limita a detecção de tipo MIME quando definido como nosniff.",
    "HTTP responses serving scripts and styles.",
    "Respostas HTTP que servem scripts e estilos.",
    "Content type confusion may weaken browser protections.",
    "Confusão de tipo de conteúdo pode reduzir proteções do navegador.",
    "Set nosniff and ensure accurate Content-Type values.",
    "Defina nosniff e garanta valores Content-Type corretos.",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options",
  ],
  [
    "x-frame-options",
    "X-Frame-Options",
    "Controls whether a page can be embedded in frames.",
    "Controla se uma página pode ser incorporada em frames.",
    "HTML pages that should restrict embedding.",
    "Páginas HTML que devem restringir incorporação.",
    "Unrestricted embedding may increase clickjacking exposure.",
    "Incorporação irrestrita pode aumentar a exposição a clickjacking.",
    "Use DENY or SAMEORIGIN where appropriate, or CSP frame-ancestors.",
    "Use DENY ou SAMEORIGIN quando adequado, ou CSP frame-ancestors.",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options",
  ],
  [
    "referrer-policy",
    "Referrer-Policy",
    "Controls referrer information sent with requests.",
    "Controla informações de referência enviadas com requisições.",
    "Responses that may navigate to other origins.",
    "Respostas que podem navegar para outras origens.",
    "An unsuitable policy may disclose URL information.",
    "Uma política inadequada pode divulgar informações da URL.",
    "Choose a policy matching the sensitivity of URLs and navigation needs.",
    "Escolha uma política compatível com a sensibilidade das URLs e a navegação.",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy",
  ],
  [
    "permissions-policy",
    "Permissions-Policy",
    "Controls access to selected browser features.",
    "Controla o acesso a recursos selecionados do navegador.",
    "Pages using or restricting browser features.",
    "Páginas que usam ou restringem recursos do navegador.",
    "An absent policy may leave features available under browser defaults.",
    "Uma política ausente pode deixar recursos disponíveis conforme padrões do navegador.",
    "Declare only the features and origins the application needs.",
    "Declare apenas os recursos e origens necessários à aplicação.",
    "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy",
  ],
].map(
  ([
    id,
    title,
    enDescription,
    ptDescription,
    enApplicable,
    ptApplicable,
    enImpact,
    ptImpact,
    enRecommendation,
    ptRecommendation,
    reference,
  ]) => ({
    id,
    title: { en: title, pt: title },
    description: { en: enDescription, pt: ptDescription },
    applicability: { en: enApplicable, pt: ptApplicable },
    impact: { en: enImpact, pt: ptImpact },
    recommendation: { en: enRecommendation, pt: ptRecommendation },
    severityRationale: commonRationale,
    limitations: commonLimit,
    reference,
  }),
);

export const knowledge = Object.fromEntries(
  rules.map((rule) => [rule.id, rule]),
) as Record<string, Rule>;
export function localizedKnowledge(ruleId: string, language: "pt-BR" | "en") {
  const [, id, state] = ruleId.split(":");
  const rule = knowledge[id];
  if (!rule || !["absent", "potentially_inadequate"].includes(state))
    return null;
  const locale = language === "pt-BR" ? "pt" : "en";
  return {
    title: `${rule.title[locale]}: ${state === "absent" ? (locale === "pt" ? "não observado" : "not observed") : locale === "pt" ? "potencialmente inadequado" : "potentially inadequate"}`,
    description: `${rule.description[locale]} ${state === "absent" ? (locale === "pt" ? "Não observado na resposta HEAD autorizada." : "Not observed in the authorized HEAD response.") : locale === "pt" ? "Valor potencialmente inadequado na resposta HEAD autorizada." : "Potentially inadequate value in the authorized HEAD response."}`,
    impact: rule.impact[locale],
    recommendation: rule.recommendation[locale],
    severityRationale: rule.severityRationale[locale],
    limitation: rule.limitations[locale],
    reference: rule.reference,
  };
}
export const tlsKnowledge: Rule = {
  id: "tls-certificate",
  title: { en: "TLS certificate metadata", pt: "Metadados do certificado TLS" },
  description: {
    en: "Records certificate validity and hostname checks.",
    pt: "Registra validade do certificado e verificação de nome.",
  },
  applicability: {
    en: "Authorized HTTPS endpoint.",
    pt: "Endpoint HTTPS autorizado.",
  },
  impact: {
    en: "A failed check may affect connection trust.",
    pt: "Uma verificação reprovada pode afetar a confiança na conexão.",
  },
  recommendation: {
    en: "Review the certificate chain, hostname and expiry.",
    pt: "Revise cadeia, nome e validade do certificado.",
  },
  severityRationale: {
    en: "Metadata alone does not establish exploitability.",
    pt: "Metadados isolados não comprovam explorabilidade.",
  },
  limitations: {
    en: "One connection and certificate observation only.",
    pt: "Apenas uma conexão e observação do certificado.",
  },
  reference:
    "https://developer.mozilla.org/en-US/docs/Web/Security/Transport_Layer_Security",
};
