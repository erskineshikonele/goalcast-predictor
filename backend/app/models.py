from sqlalchemy import Column, Integer, String, Date, Float, DateTime, Boolean, Text, UniqueConstraint
from sqlalchemy.sql import func
from .db import Base


class League(Base):
    __tablename__ = "leagues"
    id = Column(Integer, primary_key=True)
    slug = Column(String, unique=True, index=True)
    name = Column(String)


class Fixture(Base):
    __tablename__ = "fixtures"
    id = Column(Integer, primary_key=True)
    external_id = Column(String, unique=True, index=True)
    league_slug = Column(String, index=True)
    date = Column(Date, index=True)
    kickoff = Column(String, nullable=True)
    home_team = Column(String)
    away_team = Column(String)
    home_goals = Column(Integer, nullable=True)
    away_goals = Column(Integer, nullable=True)
    status = Column(String, default="scheduled")


class Prediction(Base):
    __tablename__ = "predictions"
    id = Column(Integer, primary_key=True)
    fixture_external_id = Column(String, index=True)
    p_home = Column(Float)
    p_draw = Column(Float)
    p_away = Column(Float)
    p_over25 = Column(Float)
    p_btts = Column(Float)
    top_scores = Column(String)
    lambda_home = Column(Float, nullable=True)
    lambda_away = Column(Float, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("fixture_external_id", name="uq_pred_fixture"),)


class BacktestResult(Base):
    __tablename__ = "backtest_results"
    id = Column(Integer, primary_key=True)
    league_slug = Column(String, index=True)
    log_loss = Column(Float)
    brier = Column(Float)
    accuracy = Column(Float)
    n_matches = Column(Integer)
    created_at = Column(DateTime, server_default=func.now())


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    reset_token_hash = Column(String, nullable=True, index=True)
    reset_token_expires = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())


class UserPreference(Base):
    __tablename__ = "user_preferences"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, unique=True, index=True, nullable=False)
    favorite_leagues = Column(Text, default="[]")
    favorite_teams = Column(Text, default="[]")


class UserPick(Base):
    __tablename__ = "user_picks"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, index=True, nullable=False)
    user_name = Column(String, nullable=False)
    fixture_external_id = Column(String, index=True)
    league_slug = Column(String, index=True)
    match_date = Column(Date, index=True)
    home_team = Column(String)
    away_team = Column(String)
    pick_type = Column(String)
    pick_value = Column(String)
    points = Column(Float, default=0.0)
    settled = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())


class NotificationItem(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, index=True, nullable=False)
    kind = Column(String)
    title = Column(String)
    body = Column(Text)
    match_id = Column(String, nullable=True)
    league_slug = Column(String, nullable=True)
    read = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())


class UserLineup(Base):
    __tablename__ = "user_lineups"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, index=True, nullable=False)
    fixture_external_id = Column(String, index=True, nullable=False)
    payload = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
    __table_args__ = (UniqueConstraint("user_id", "fixture_external_id", name="uq_user_fixture_lineup"),)
