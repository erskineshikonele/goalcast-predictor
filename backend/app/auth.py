import hashlib
import secrets
from datetime import datetime, timedelta, timezone
import bcrypt
import httpx
import jwt
from .config import (
    JWT_SECRET,
    JWT_ALGORITHM,
    JWT_EXPIRE_HOURS,
    RESEND_API_KEY,
    RESEND_FROM,
    FRONTEND_URL,
)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_reset_token():
    raw = secrets.token_urlsafe(32)
    return raw, hash_reset_token(raw)


def create_access_token(user_id: int, email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "iat": now,
        "exp": now + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str):
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except Exception:
        return None


def send_reset_email(to_email: str, name: str, reset_link: str) -> bool:
    html = f"""
    <div style="font-family:Arial,sans-serif;background:#07131a;color:#eaf4f8;padding:32px;border-radius:12px">
      <h2 style="color:#14dc4b;margin:0 0 12px">GoalCast Password Reset</h2>
      <p>Hi {name or "there"},</p>
      <p>We received a request to reset your GoalCast password. Click the button below to choose a new one. This link expires in 60 minutes.</p>
      <p style="margin:24px 0">
        <a href="{reset_link}" style="background:#14dc4b;color:#001e28;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">
          Reset Password
        </a>
      </p>
      <p style="font-size:12px;color:#93aab6">If you did not request this, you can safely ignore this email.</p>
      <p style="font-size:11px;color:#5f7a87;word-break:break-all">Or copy this link: {reset_link}</p>
    </div>
    """

    if not RESEND_API_KEY:
        print(f"[DEV] Password reset link for {to_email}: {reset_link}", flush=True)
        return True

    try:
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {RESEND_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "from": RESEND_FROM,
                "to": [to_email],
                "subject": "Reset your GoalCast password",
                "html": html,
            },
            timeout=20,
        )
        if r.status_code >= 400:
            print(f"[resend] error {r.status_code}: {r.text}", flush=True)
            return False
        print(f"[resend] success {r.status_code}: {r.text}", flush=True)
        return True
    except Exception as e:
        print(f"[resend] exception: {e}", flush=True)
        return False
