"""Who may change things. REVIEWERS holds one name and secret token each: "Ana=token;Ben=token".
Reading is open. Every change needs a token, and is recorded under the name the token belongs to."""
import os
import secrets

from fastapi import Header, HTTPException

from . import db

MIN_TOKEN = 16
DEMO_VISITOR = "a demo visitor"


def _reviewers() -> dict[str, str]:
    found = {}
    for part in filter(None, (p.strip() for p in os.environ.get("REVIEWERS", "").split(";"))):
        name, _, token = (x.strip() for x in part.partition("="))
        if not name or len(token) < MIN_TOKEN:
            raise HTTPException(503, f"REVIEWERS is not set up correctly: each entry is name=token, and a token has "
                                     f"at least {MIN_TOKEN} characters.")
        found[name] = token
    return found


def reviewer(authorization: str = Header("")) -> str:
    """The signed-in reviewer's name. A visitor of the public demo can only change their own copy."""
    if db.SCHEMA.get():
        return DEMO_VISITOR
    known = _reviewers()
    if not known:
        raise HTTPException(503, "No reviewer is set up, so nothing can be changed. Set REVIEWERS, see .env.example.")
    scheme, _, given = authorization.partition(" ")
    name = None
    for who, token in known.items():         # compares with all of them, in constant time
        if secrets.compare_digest(token.encode(), given.strip().encode()):
            name = who
    if scheme.lower() != "bearer" or name is None:
        raise HTTPException(401, "Sign in as a reviewer first.", headers={"WWW-Authenticate": "Bearer"})
    return name
