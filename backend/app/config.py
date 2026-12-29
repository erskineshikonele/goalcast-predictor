import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")
BASE_URL = os.getenv("FOOTBALL_CHARTS_BASE_URL")
API_KEY = os.getenv("FOOTBALL_CHARTS_API_KEY")
LEAGUES = [s.strip() for s in os.getenv("LEAGUES", "").split(",") if s.strip()]
XI_DECAY = float(os.getenv("XI_DECAY", "0.0018"))
RHO_INIT = float(os.getenv("RHO_INIT", "-0.05"))

JWT_SECRET = os.getenv("JWT_SECRET", "change-this-to-a-long-random-string")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.getenv("JWT_EXPIRE_HOURS", "168"))

RESEND_API_KEY = os.getenv("RESEND_API_KEY", "")
RESEND_FROM = os.getenv("RESEND_FROM", "onboarding@resend.dev")
FRONTEND_URL = os.getenv("FRONTEND_URL", "https://goalcast-predictor.vercel.app")
