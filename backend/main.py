import json
import time
from typing import Any, Dict, List, Optional, Set

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import re
import os
import pymysql
from pymysql.cursors import DictCursor
from contextlib import contextmanager

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────────────────────
# MySQL connection config — set these in your .env file:
#   DB_HOST=localhost
#   DB_PORT=3306
#   DB_USER=root
#   DB_PASSWORD=yourpassword
#   DB_NAME=chatapp
# ─────────────────────────────────────────────
DB_CONFIG = {
    "host":     os.getenv("DB_HOST", "localhost"),
    "port":     int(os.getenv("DB_PORT", 3306)),
    "user":     os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", ""),
    "database": os.getenv("DB_NAME", "chatapp"),
    "charset":  "utf8mb4",
    "cursorclass": DictCursor,
    "autocommit": True,
}


def get_conn():
    return pymysql.connect(**DB_CONFIG)


@contextmanager
def db():
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            yield cur
    finally:
        conn.close()


# ─────────────────────────────────────────────
# Create tables on startup
# ─────────────────────────────────────────────
def init_db():
    conn = get_conn()
    with conn.cursor() as cur:
        cur.execute("""
            CREATE TABLE IF NOT EXISTS users (
                email        VARCHAR(255) PRIMARY KEY,
                display_name VARCHAR(80)  NOT NULL,
                created_at   DOUBLE       NOT NULL DEFAULT 0
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """)
        cur.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id         BIGINT AUTO_INCREMENT PRIMARY KEY,
                sender     VARCHAR(255) NOT NULL,
                recipient  VARCHAR(255) NOT NULL,
                text       TEXT         NOT NULL,
                ts         DOUBLE       NOT NULL,
                INDEX idx_pair (sender, recipient),
                INDEX idx_ts   (ts)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        """)
    conn.commit()
    conn.close()


init_db()

# ─────────────────────────────────────────────
# In-memory presence & connections (these are runtime-only — that's fine)
# ─────────────────────────────────────────────
presence: Dict[str, Dict[str, Any]] = {}
active_connections: Dict[str, WebSocket] = {}


# ─────────────────────────────────────────────
# DB helpers
# ─────────────────────────────────────────────
def db_get_all_users() -> List[Dict]:
    with db() as cur:
        cur.execute("SELECT email, display_name FROM users ORDER BY email")
        return cur.fetchall()


def db_user_exists(email: str) -> bool:
    with db() as cur:
        cur.execute("SELECT 1 FROM users WHERE email = %s", (email,))
        return cur.fetchone() is not None


def db_register_user(email: str, display_name: str):
    with db() as cur:
        cur.execute("""
            INSERT INTO users (email, display_name, created_at)
            VALUES (%s, %s, %s)
            ON DUPLICATE KEY UPDATE display_name = VALUES(display_name)
        """, (email, display_name, time.time()))


def db_save_message(sender: str, recipient: str, text: str, ts: float):
    with db() as cur:
        cur.execute("""
            INSERT INTO messages (sender, recipient, text, ts)
            VALUES (%s, %s, %s, %s)
        """, (sender, recipient, text, ts))


def db_get_messages(user1: str, user2: str) -> List[Dict]:
    with db() as cur:
        cur.execute("""
            SELECT sender, recipient AS `to`, text, ts
            FROM messages
            WHERE (sender = %s AND recipient = %s)
               OR (sender = %s AND recipient = %s)
            ORDER BY ts ASC
        """, (user1, user2, user2, user1))
        return cur.fetchall()


# ─────────────────────────────────────────────
# Presence helpers
# ─────────────────────────────────────────────
def ensure_presence(email: str):
    if email not in presence:
        presence[email] = {"online": False, "last_seen": None}


def users_snapshot() -> List[Dict[str, Any]]:
    rows = db_get_all_users()
    out = []
    for row in rows:
        email = row["email"]
        ensure_presence(email)
        p = presence[email]
        out.append({
            "email":        email,
            "display_name": row["display_name"],
            "online":       bool(p.get("online")),
            "last_seen":    p.get("last_seen"),
        })
    return out


async def broadcast_presence():
    payload = {"type": "presence", "users": users_snapshot()}
    stale = []
    for email, ws in list(active_connections.items()):
        try:
            await ws.send_text(json.dumps(payload))
        except Exception:
            stale.append(email)
    for email in stale:
        active_connections.pop(email, None)


async def send_to_user(email: str, payload: Dict[str, Any]):
    ws = active_connections.get(email)
    if not ws:
        return
    try:
        await ws.send_text(json.dumps(payload))
    except Exception:
        active_connections.pop(email, None)


# ─────────────────────────────────────────────
# Pydantic schemas
# ─────────────────────────────────────────────
class RegisterSchema(BaseModel):
    email: str
    display_name: str



@app.get("/lookup")
def lookup_user(email: str):
    em = email.strip().lower()
    with db() as cur:
        cur.execute("SELECT display_name FROM users WHERE email = %s", (em,))
        row = cur.fetchone()
    if row:
        return {"exists": True, "display_name": row["display_name"]}
    return {"exists": False}

# ─────────────────────────────────────────────
# REST endpoints
# ─────────────────────────────────────────────




@app.post("/register")
async def register(data: RegisterSchema):
    email = data.email.strip().lower()
    name  = data.display_name.strip()

    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    if len(name) < 1 or len(name) > 80:
        raise HTTPException(status_code=400, detail="Display name must be 1–80 characters.")

    db_register_user(email, name)
    ensure_presence(email)
    presence[email]["online"] = email in active_connections
    await broadcast_presence()
    return {"status": "ok", "email": email, "display_name": name}


@app.get("/users")
def list_users():
    return {"users": users_snapshot()}


@app.get("/messages")
def get_messages(user1: str, user2: str):
    u1 = user1.strip().lower()
    u2 = user2.strip().lower()
    rows = db_get_messages(u1, u2)
    # Rename 'to' key for frontend compatibility
    return [
        {"sender": r["sender"], "to": r["to"], "text": r["text"], "ts": r["ts"]}
        for r in rows
    ]


# ─────────────────────────────────────────────
# WebSocket endpoint
# ─────────────────────────────────────────────
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    email: Optional[str] = None
    try:
        # First message must be auth
        raw  = await websocket.receive_text()
        data = json.loads(raw)
        if data.get("type") != "auth" or not data.get("email"):
            await websocket.close(code=4400)
            return

        email = data["email"].strip().lower()
        if not db_user_exists(email):
            await websocket.close(code=4401)
            return

        # Kick old connection for the same user
        if email in active_connections:
            try:
                await active_connections[email].close(code=4402)
            except Exception:
                pass
            active_connections.pop(email, None)

        active_connections[email] = websocket
        ensure_presence(email)
        presence[email]["online"] = True
        await broadcast_presence()

        # Main receive loop
        while True:
            raw = await websocket.receive_text()
            msg = json.loads(raw)
            mtype = msg.get("type")

            if mtype == "message":
                sender = (msg.get("sender") or "").strip().lower()
                to     = (msg.get("to")     or "").strip().lower()
                text   = (msg.get("text")   or "").strip()

                if sender != email or not to or not text:
                    continue
                if not db_user_exists(sender) or not db_user_exists(to):
                    continue

                ts = time.time()
                # ✅ Persist to MySQL
                db_save_message(sender, to, text, ts)

                out = {"type": "message", "sender": sender, "to": to, "text": text, "ts": ts}
                await send_to_user(sender, out)
                if to != sender:
                    await send_to_user(to, out)

            elif mtype == "typing":
                from_addr = (msg.get("from") or "").strip().lower()
                to_addr   = (msg.get("to")   or "").strip().lower()
                if from_addr != email or not to_addr:
                    continue
                await send_to_user(
                    to_addr,
                    {"type": "typing", "from": from_addr, "to": to_addr},
                )

    except WebSocketDisconnect:
        pass
    finally:
        if email:
            active_connections.pop(email, None)
            ensure_presence(email)
            presence[email]["online"]    = False
            presence[email]["last_seen"] = time.time()
            await broadcast_presence()