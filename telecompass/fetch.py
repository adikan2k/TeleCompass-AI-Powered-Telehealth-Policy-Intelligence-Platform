"""Polite fetching (rule 14): robots.txt first, one request at a time, a wait, an honest name.

Everything fetched is untrusted data. It is stored and parsed, never run or obeyed.
"""

import hashlib
import ssl
import threading
import time
from collections.abc import Callable
from datetime import UTC, datetime
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx
import truststore

from telecompass import store
from telecompass.db import Connection
from telecompass.models import FetchedPage, Snapshot

AGENT_NAME = "TeleCompass"
USER_AGENT = (
    f"{AGENT_NAME}/0.1 "
    "(+https://github.com/adikan2k/TeleCompass-AI-Powered-Telehealth-Policy-Intelligence-Platform)"
)
WAIT_SECONDS = 10.0
MAX_REDIRECTS = 3

STATE_NAMES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California",
    "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia",
    "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois",
    "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
    "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
    "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York",
    "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon",
    "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
    "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia",
    "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}  # fmt: skip


def slug(name: str) -> str:
    """A state's name as CCHP writes it in addresses, and as we name the jurisdiction."""
    return name.lower().replace(" ", "-")


# Every state and DC: CCHP has one policy page for each.
CCHP_STATE_URLS = {
    slug(name): f"https://www.cchpca.org/{slug(name)}/" for name in STATE_NAMES.values()
}


class FetchRefused(RuntimeError):
    """We must not, or could not safely, fetch this. Stop and tell Aditya."""


class RobotsForbid(FetchRefused):
    """The site's robots.txt says no. Never worked around."""


class AlreadyFetched(RuntimeError):
    """A snapshot of this page is already stored."""


def utc_now() -> datetime:
    return datetime.now(UTC)


def new_client() -> httpx.Client:
    """An HTTP client that names itself honestly and never follows redirects on its own.

    Certificates are checked against the operating system's trust store (truststore), as a
    browser does. Some government sites send an incomplete certificate chain; the system store
    can complete it, Python's bundled list cannot. Verification is never turned off.
    """
    context = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    return httpx.Client(
        headers={"User-Agent": USER_AGENT}, timeout=30.0, follow_redirects=False, verify=context
    )


class SiteTurns:
    """Shared by fetchers working side by side in one process: one lock and one last-request
    time per site, so two workers can never send requests to the same site at once, even when a
    redirect leads both onto it."""

    def __init__(self) -> None:
        self._guard = threading.Lock()
        self._locks: dict[str, threading.Lock] = {}
        self.last: dict[str, datetime | None] = {}

    def lock(self, host: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(host, threading.Lock())


class Fetcher:
    """Sends requests one at a time and waits between requests to the same site."""

    def __init__(
        self,
        conn: Connection,
        client: httpx.Client,
        wait_seconds: float = WAIT_SECONDS,
        sleep: Callable[[float], None] = time.sleep,
        now: Callable[[], datetime] = utc_now,
        turns: SiteTurns | None = None,
    ) -> None:
        self.conn = conn
        self.client = client
        self.wait_seconds = wait_seconds
        self.sleep = sleep
        self.now = now
        self.host_wait: dict[str, float] = {}  # a site's own crawl delay, when longer than ours
        self.turns = turns or SiteTurns()
        self._last = self.turns.last  # last request per host, as also logged in fetch_log
        self._robots: dict[str, RobotFileParser | None] = {}  # read once per site per run

    def _last_request(self, host: str) -> datetime | None:
        """When we last asked this host: from the database the first time, then remembered.

        Every request is still written to fetch_log; remembering only spares a database
        round trip per site each time the next site is chosen (with a thousand sites, those
        round trips were slower than the waits themselves).
        """
        if host not in self._last:
            self._last[host] = store.last_request_at(self.conn, host)
        return self._last[host]

    def ready_in(self, host: str) -> float:
        """Seconds until the next request to this host may be sent (0 when it may go now)."""
        last = self._last_request(host)
        if last is None:
            return 0.0
        wait = self.host_wait.get(host, self.wait_seconds)
        return max(wait - (self.now() - last).total_seconds(), 0.0)

    def _wait_for(self, host: str) -> None:
        """Sleep until the wait has passed since our last request to this host."""
        remaining = self.ready_in(host)
        if remaining > 0:
            self.sleep(remaining)

    def _get_once(self, url: str) -> httpx.Response:
        """One request, after the wait, written to fetch_log whether it works or not."""
        host = urlsplit(url).netloc
        with self.turns.lock(host):  # held through the wait and the request
            self._wait_for(host)
            at = self.now()
            self._last[host] = at
            try:
                response = self.client.get(url)
            except httpx.HTTPError:
                store.log_request(self.conn, host, url, at, None)
                raise
            store.log_request(self.conn, host, url, at, response.status_code)
            return response

    def get(self, url: str) -> httpx.Response:
        """Get a URL, following a few redirects, each as its own waited request."""
        response = self._get_once(url)
        for _ in range(MAX_REDIRECTS):
            if not response.is_redirect:
                return response
            url = urljoin(url, response.headers["location"])
            response = self._get_once(url)
        if response.is_redirect:
            raise FetchRefused(f"Too many redirects, last one at {url}")
        return response

    def _robots_rules(self, url: str) -> RobotFileParser | None:
        """The site's robots.txt rules, read once per run. None means it has no robots.txt."""
        parts = urlsplit(url)
        site = f"{parts.scheme}://{parts.netloc}"
        if site in self._robots:
            return self._robots[site]
        robots_url = f"{site}/robots.txt"
        response = self.get(robots_url)
        if response.status_code in (404, 410):
            rules = None  # No robots.txt: no crawl rules are stated (RFC 9309).
        elif response.status_code != 200:
            raise FetchRefused(
                f"{robots_url} answered {response.status_code}. Not fetching until it is looked at."
            )
        else:
            rules = RobotFileParser()
            rules.parse(response.text.splitlines())
            delay = rules.crawl_delay(AGENT_NAME)
            if delay is not None:
                self.host_wait[parts.netloc] = max(self.wait_seconds, float(delay))
        self._robots[site] = rules
        return rules

    def check_robots(self, url: str) -> None:
        """Raise RobotsForbid unless the site's robots.txt lets us fetch url."""
        rules = self._robots_rules(url)
        if rules is not None and not rules.can_fetch(AGENT_NAME, url):
            raise RobotsForbid(f"robots.txt forbids fetching {url}")

    def fetch(self, url: str) -> FetchedPage:
        """Fetch one page. Anything other than 200 is refused, so no error page is stored."""
        response = self.get(url)
        fetched_at = self.now()
        if response.status_code != 200:
            raise FetchRefused(f"{url} answered {response.status_code}")
        return FetchedPage(
            url=str(response.url),
            status=response.status_code,
            fetched_at=fetched_at,
            sha256=hashlib.sha256(response.content).hexdigest(),
            body=response.text,
            content=response.content,
            content_type=response.headers.get("content-type", "").split(";")[0].strip().lower(),
        )


def fetch_jurisdiction(
    conn: Connection, fetcher: Fetcher, jurisdiction: str, force: bool = False
) -> Snapshot:
    """Fetch a jurisdiction's CCHP page once and store it as a snapshot."""
    if jurisdiction not in CCHP_STATE_URLS:
        known = ", ".join(sorted(CCHP_STATE_URLS))
        raise FetchRefused(f"Unknown jurisdiction '{jurisdiction}'. Known: {known}")
    existing = store.latest_snapshot(conn, jurisdiction)
    if existing is not None and not force:
        raise AlreadyFetched(
            f"{jurisdiction} was already fetched at {existing.fetched_at:%Y-%m-%d %H:%M} UTC "
            f"(snapshot {existing.id}). Use --force to fetch again."
        )
    url = CCHP_STATE_URLS[jurisdiction]
    fetcher.check_robots(url)
    page = fetcher.fetch(url)
    return store.save_snapshot(conn, jurisdiction, page)
