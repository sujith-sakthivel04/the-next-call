"""Live Meko, through the existing client. Returns parsed JSON and raises MekoError on any failure."""
import asyncio
import json
from contextlib import asynccontextmanager

from nextcall import meko

from . import budget

WAIT = 60                          # seconds for one answer; without a limit a silent server would hold a case forever
FORBIDDEN = ("memory_promote", "_delete", "_share", "_unshare")


class MekoError(Exception):
    pass


def parse(result):
    text = "".join(c.text for c in result.content if getattr(c, "text", None))
    try:
        return json.loads(text)
    except ValueError:
        return text


class Meko:
    def __init__(self, session):
        self.session = session

    async def call(self, tool: str, args: dict):
        if any(word in tool for word in FORBIDDEN):
            raise MekoError(f"{tool} is not allowed")
        budget.check_search(tool)
        try:
            async with asyncio.timeout(WAIT):
                result = await meko.call(self.session, tool, args)
        except TimeoutError as e:
            raise MekoError(f"{tool} failed: no answer in {WAIT} seconds") from e
        except Exception as e:
            raise MekoError(f"{tool} failed: {type(e).__name__}") from e
        body = parse(result)
        if result.is_error or (isinstance(body, dict) and body.get("error")):
            raise MekoError(f"{tool} failed: {str(body)[:300]}")
        return body


def _leaf(error: BaseException) -> BaseException:
    """The MCP client wraps errors raised inside a session in exception groups."""
    while isinstance(error, BaseExceptionGroup) and len(error.exceptions) == 1:
        error = error.exceptions[0]
    return error


@asynccontextmanager
async def open_meko():
    if not meko.KEY:
        raise MekoError("MEKO_API_KEY is not set")
    connected = False
    try:
        async with asyncio.timeout(WAIT) as waiting:
            async with meko.session({"Authorization": f"Bearer {meko.KEY}"}) as session:
                connected = True
                waiting.reschedule(None)            # the limit is for connecting; each call has its own
                yield Meko(session)
    except Exception as e:
        error = _leaf(e)
        if not connected:
            raise MekoError(f"could not connect to Meko: {type(error).__name__}") from e
        raise error from None
