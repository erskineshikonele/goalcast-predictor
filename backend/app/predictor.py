import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.stats import poisson
from .config import XI_DECAY, RHO_INIT

MAX_GOALS = 10

class DixonColes:
    def __init__(self):
        self.teams = []
        self.idx = {}
        self.attack = None
        self.defense = None
        self.home_adv = 0.0
        self.rho = RHO_INIT

    @staticmethod
    def _tau(x, y, lam, mu, rho):
        if x == 0 and y == 0: return 1 - lam * mu * rho
        if x == 0 and y == 1: return 1 + lam * rho
        if x == 1 and y == 0: return 1 + mu * rho
        if x == 1 and y == 1: return 1 - rho
        return 1.0

    def fit(self, df, reference_date=None):
        teams = sorted(set(df.home_team) | set(df.away_team))
        self.teams = teams
        self.idx = {t: i for i, t in enumerate(teams)}
        n = len(teams)

        dates = pd.to_datetime(df.date)
        ref = pd.Timestamp(reference_date) if reference_date is not None else dates.max()
        days = (ref - dates).dt.days.to_numpy()
        weights = np.exp(-XI_DECAY * days)

        hi = df.home_team.map(self.idx).to_numpy()
        ai = df.away_team.map(self.idx).to_numpy()
        hg = df.home_goals.to_numpy()
        ag = df.away_goals.to_numpy()

        m00 = (hg == 0) & (ag == 0)
        m01 = (hg == 0) & (ag == 1)
        m10 = (hg == 1) & (ag == 0)
        m11 = (hg == 1) & (ag == 1)

        def unpack(x):
            return x[:n], x[n:2*n], x[-2], x[-1]

        def nll(x):
            attack, defense, home_adv, rho = unpack(x)
            lam = np.exp(attack[hi] - defense[ai] + home_adv)
            mu = np.exp(attack[ai] - defense[hi])

            tau = np.ones_like(lam)
            tau[m00] = 1 - lam[m00] * mu[m00] * rho
            tau[m01] = 1 + lam[m01] * rho
            tau[m10] = 1 + mu[m10] * rho
            tau[m11] = 1 - rho
            tau = np.clip(tau, 1e-9, None)

            ll = tau * poisson.pmf(hg, lam) * poisson.pmf(ag, mu)
            ll = np.clip(ll, 1e-12, None)
            reg = 1e-3 * (np.sum(attack**2) + np.sum(defense**2))
            return -np.sum(weights * np.log(ll)) + reg

        x0 = np.concatenate([np.zeros(n), np.zeros(n), [0.1], [RHO_INIT]])
        bounds = [(-3, 3)] * (2 * n) + [(-1, 1), (-0.3, 0.3)]
        res = minimize(nll, x0, method="L-BFGS-B", bounds=bounds,
                       options={"maxiter": 200, "ftol": 1e-8})
        attack, defense, home_adv, rho = unpack(res.x)
        shift = attack.mean()
        self.attack = attack - shift
        self.defense = defense + shift
        self.home_adv = float(home_adv)
        self.rho = float(rho)
        return self

    def score_grid(self, home, away):
        i, j = self.idx[home], self.idx[away]
        lam = np.exp(self.attack[i] - self.defense[j] + self.home_adv)
        mu = np.exp(self.attack[j] - self.defense[i])
        grid = np.zeros((MAX_GOALS + 1, MAX_GOALS + 1))
        for x in range(MAX_GOALS + 1):
            for y in range(MAX_GOALS + 1):
                t = self._tau(x, y, lam, mu, self.rho)
                grid[x, y] = max(t, 0) * poisson.pmf(x, lam) * poisson.pmf(y, mu)
        grid /= grid.sum()
        return grid, lam, mu

    def predict(self, home, away):
        grid, lam, mu = self.score_grid(home, away)
        p_home = grid[np.tril_indices_from(grid, k=-1)].sum()
        p_draw = np.trace(grid)
        p_away = grid[np.triu_indices_from(grid, k=1)].sum()
        total = np.add.outer(np.arange(MAX_GOALS+1), np.arange(MAX_GOALS+1))
        p_over25 = grid[total > 2.5].sum()
        p_btts = grid[1:, 1:].sum()

        flat = [(f"{x}-{y}", float(grid[x, y]))
                for x in range(MAX_GOALS + 1) for y in range(MAX_GOALS + 1)]
        flat.sort(key=lambda kv: kv[1], reverse=True)
        top_scores = [{"score": s, "p": round(p, 4)} for s, p in flat[:5]]

        return {
            "p_home": round(float(p_home), 4),
            "p_draw": round(float(p_draw), 4),
            "p_away": round(float(p_away), 4),
            "p_over25": round(float(p_over25), 4),
            "p_btts": round(float(p_btts), 4),
            "lambda_home": round(float(lam), 3),
            "lambda_away": round(float(mu), 3),
            "top_scores": top_scores,
        }
