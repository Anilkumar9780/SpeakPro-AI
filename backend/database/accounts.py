"""Account tables live in the original database. Application records use per-account databases."""
from sqlalchemy import Table, Column, Integer, String, Boolean, DateTime, ForeignKey, MetaData, UniqueConstraint

metadata = MetaData()
users = Table("auth_users", metadata,
    Column("id", Integer, primary_key=True), Column("full_name", String(120), nullable=False),
    Column("email", String(254), unique=True, nullable=False), Column("password_hash", String),
    Column("profile_image", String), Column("email_verified", Boolean, nullable=False, default=False),
    Column("account_status", String, nullable=False, default="active"),
    Column("created_at", DateTime, nullable=False), Column("updated_at", DateTime, nullable=False),
    Column("last_login_at", DateTime))
identities = Table("auth_identities", metadata,
    Column("id", Integer, primary_key=True), Column("user_id", ForeignKey(users.c.id), nullable=False),
    Column("provider", String, nullable=False), Column("provider_user_id", String, nullable=False),
    UniqueConstraint("provider", "provider_user_id"), UniqueConstraint("user_id", "provider"))
sessions = Table("auth_sessions", metadata,
    Column("id", Integer, primary_key=True), Column("user_id", ForeignKey(users.c.id), index=True),
    Column("session_token_hash", String(64), unique=True, nullable=False),
    Column("created_at", DateTime, nullable=False), Column("expires_at", DateTime, nullable=False),
    Column("revoked_at", DateTime))

def token_table(name):
    return Table(name, metadata,
        Column("id", Integer, primary_key=True), Column("user_id", ForeignKey(users.c.id), nullable=False),
        Column("token_hash", String(64), unique=True, nullable=False),
        Column("expires_at", DateTime, nullable=False), Column("used_at", DateTime))

resets = token_table("auth_password_resets")
verifications = token_table("auth_email_verifications")


subscriptions = Table("auth_subscriptions", metadata,
    Column("user_id", ForeignKey(users.c.id), primary_key=True),
    Column("plan", String(32), nullable=False),
    Column("status", String(32), nullable=False),
)
