import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
BASE_URL = os.getenv("FOOTBALL_CHARTS_BASE_URL")
API_KEY = os.getenv("FOOTBALL_CHARTS_API_KEY")
LEAGUES = [s.strip() for s in os.getenv("LEAGUES", "").split(",") if s.strip()]
XI_DECAY = float(os.getenv("XI_DECAY", "0.0018"))
RHO_INIT = float(os.getenv("RHO_INIT", "-0.05"))
