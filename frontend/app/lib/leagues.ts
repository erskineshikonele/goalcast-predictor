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

// Primary: current official / verified sources
export const LEAGUE_LOGO_PRIMARY: Record<string, string> = {
  "eng.1": "https://img.logo.dev/premierleague.com?token=pk_public&size=512&format=png",
  "eng.2": "https://cdn.brandfetch.io/efl.com/w/512/h/512",
  "esp.1": "https://img.logo.dev/laliga.com?token=pk_public&size=512&format=png",
  "esp.2": "https://cdn.brandfetch.io/laliga.com/w/512/h/512",
  "ita.1": "https://cdn.brandfetch.io/legaseriea.it/w/512/h/512",
  "ita.2": "https://cdn.brandfetch.io/legaseriea.it/w/512/h/512",
  "ger.1": "https://img.logo.dev/bundesliga.com?token=pk_public&size=512&format=png",
  "ger.2": "https://cdn.brandfetch.io/bundesliga.com/w/512/h/512",
  "fra.1": "https://cdn.brandfetch.io/ligue1.fr/w/512/h/512",
  "fra.2": "https://cdn.brandfetch.io/ligue1.fr/w/512/h/512",
  "uefa.champions": "https://upload.wikimedia.org/wikipedia/commons/e/e2/UEFA_Champions_League_logo.png",
  "uefa.europa": "https://upload.wikimedia.org/wikipedia/commons/7/78/Europa_League_2021.svg",
  "uefa.europa.conf": "https://media.api-sports.io/football/leagues/848.png",
  "ned.1": "https://cdn.brandfetch.io/eredivisie.nl/w/512/h/512",
  "por.1": "https://cdn.brandfetch.io/ligaportugal.pt/w/512/h/512",
  "rsa.1": "https://cdn.brandfetch.io/betway.com/w/512/h/512",
};

// Fallback: API-Sports / official league site assets
export const LEAGUE_LOGO_FALLBACK: Record<string, string> = {
  "eng.1": "https://media.api-sports.io/football/leagues/39.png",
  "eng.2": "https://media.api-sports.io/football/leagues/40.png",
  "esp.1": "https://media.api-sports.io/football/leagues/140.png",
  "esp.2": "https://media.api-sports.io/football/leagues/141.png",
  "ita.1": "https://media.api-sports.io/football/leagues/135.png",
  "ita.2": "https://media.api-sports.io/football/leagues/136.png",
  "ger.1": "https://media.api-sports.io/football/leagues/78.png",
  "ger.2": "https://media.api-sports.io/football/leagues/79.png",
  "fra.1": "https://media.api-sports.io/football/leagues/61.png",
  "fra.2": "https://media.api-sports.io/football/leagues/62.png",
  "uefa.champions": "https://media.api-sports.io/football/leagues/2.png",
  "uefa.europa": "https://media.api-sports.io/football/leagues/3.png",
  "uefa.europa.conf": "https://upload.wikimedia.org/wikipedia/commons/2/26/UEFA_Conference_League_logo_%282024_version%29.svg",
  "ned.1": "https://media.api-sports.io/football/leagues/88.png",
  "por.1": "https://media.api-sports.io/football/leagues/94.png",
  "rsa.1": "https://www.psl.co.za/assets/images/logo.png",
};

export const TOP_5 = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1"];
export const PINNED = ["rsa.1"];

export const leagueName = (slug: string) => LEAGUE_NAMES[slug] || slug;
export const leagueBadge = (slug: string) => LEAGUE_BADGES[slug] || "SO";
export const leagueCountry = (slug: string) => LEAGUE_COUNTRY[slug] || "Other";
