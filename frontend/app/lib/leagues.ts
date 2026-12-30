export const LEAGUE_NAMES: Record<string, string> = {
  "eng.1": "Premier League",
  "eng.2": "Championship",
  "esp.1": "La Liga",
  "esp.2": "Segunda Division",
  "ita.1": "Serie A",
  "ita.2": "Serie B",
  "ger.1": "Bundesliga",
  "ger.2": "2. Bundesliga",
  "fra.1": "Ligue 1",
  "fra.2": "Ligue 2",
  "uefa.champions": "Champions League",
  "uefa.europa": "Europa League",
  "uefa.europa.conf": "Conference League",
  "ned.1": "Eredivisie",
  "por.1": "Primeira Liga",
  "rsa.1": "Betway Premiership",
};

export const LEAGUE_BADGES: Record<string, string> = {
  "eng.1": "EN", "eng.2": "EN2",
  "esp.1": "ES", "esp.2": "ES2",
  "ita.1": "IT", "ita.2": "IT2",
  "ger.1": "DE", "ger.2": "DE2",
  "fra.1": "FR", "fra.2": "FR2",
  "uefa.champions": "CL", "uefa.europa": "EL", "uefa.europa.conf": "ECL",
  "ned.1": "NL", "por.1": "PT",
  "rsa.1": "RSA",
};

export const LEAGUE_COUNTRY: Record<string, string> = {
  "eng.1": "England", "eng.2": "England",
  "esp.1": "Spain", "esp.2": "Spain",
  "ita.1": "Italy", "ita.2": "Italy",
  "ger.1": "Germany", "ger.2": "Germany",
  "fra.1": "France", "fra.2": "France",
  "uefa.champions": "Europe", "uefa.europa": "Europe", "uefa.europa.conf": "Europe",
  "ned.1": "Netherlands", "por.1": "Portugal",
  "rsa.1": "South Africa",
};

// Verified current sources:
// - PSL: official site asset (psl.co.za)
// - Others: Brandfetch public CDN (auto-updated from official league sites)
// - UEFA: official UEFA brand mark (shared across UCL/UEL/UECL)
export const LEAGUE_LOGO_DOMAINS: Record<string, string> = {
  "eng.1": "premierleague.com",
  "eng.2": "efl.com",
  "esp.1": "laliga.com",
  "esp.2": "laliga.com",
  "ita.1": "legaseriea.it",
  "ita.2": "legaseriea.it",
  "ger.1": "bundesliga.com",
  "ger.2": "bundesliga.com",
  "fra.1": "ligue1.fr",
  "fra.2": "ligue1.fr",
  "uefa.champions": "uefa.com",
  "uefa.europa": "uefa.com",
  "uefa.europa.conf": "uefa.com",
  "ned.1": "eredivisie.nl",
  "por.1": "ligaportugal.pt",
  "rsa.1": "psl.co.za",
};

export const leagueLogoUrl = (slug: string): string | null => {
  if (slug === "rsa.1") {
    return "https://www.psl.co.za/assets/images/logo.png";
  }
  const domain = LEAGUE_LOGO_DOMAINS[slug];
  return domain ? `https://cdn.brandfetch.io/${domain}/w/512/h/512` : null;
};

export const TOP_5 = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"];
export const PINNED = ["rsa.1"];

export const leagueName = (slug: string) => LEAGUE_NAMES[slug] || slug;
export const leagueBadge = (slug: string) => LEAGUE_BADGES[slug] || "SO";
export const leagueCountry = (slug: string) => LEAGUE_COUNTRY[slug] || "Other";
