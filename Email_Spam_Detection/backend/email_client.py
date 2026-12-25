"""Read-only IMAP connection and RFC 822 email parsing utilities.

Credentials are held strictly in process memory for the lifetime of an active
session (with automatic idle expiration) and are never written to disk, logged,
or returned by any API endpoint.
"""

from __future__ import annotations

import email
import imaplib
import re
import secrets
import socket
import ssl
import threading
import time
from dataclasses import dataclass, field
from email import policy
from email.header import decode_header, make_header
from html.parser import HTMLParser
from typing import Any


SESSION_TTL_SECONDS = 30 * 60
MAX_BODY_CHARS = 16_000
MAX_SCAN_LIMIT = 50
DEFAULT_TIMEOUT = 15


PROVIDER_PRESETS: list[dict[str, Any]] = [
    {
        "id": "gmail",
        "name": "Gmail",
        "host": "imap.gmail.com",
        "port": 993,
        "use_ssl": True,
        "note": "Requires 2-Step Verification and a 16-character Google App Password.",
    },
    {
        "id": "outlook",
        "name": "Outlook / Microsoft 365",
        "host": "outlook.office365.com",
        "port": 993,
        "use_ssl": True,
        "note": "Use your Microsoft account email and app password if MFA is enabled.",
    },
    {
        "id": "yahoo",
        "name": "Yahoo Mail",
        "host": "imap.mail.yahoo.com",
        "port": 993,
        "use_ssl": True,
        "note": "Generate an app password under Yahoo Account Security.",
    },
    {
        "id": "icloud",
        "name": "iCloud Mail",
        "host": "imap.mail.me.com",
        "port": 993,
        "use_ssl": True,
        "note": "Generate an app-specific password at account.apple.com.",
    },
    {
        "id": "fastmail",
        "name": "Fastmail",
        "host": "imap.fastmail.com",
        "port": 993,
        "use_ssl": True,
        "note": "Use an IMAP app password created in Fastmail Settings.",
    },
    {
        "id": "custom",
        "name": "Custom IMAP Server",
        "host": "",
        "port": 993,
        "use_ssl": True,
        "note": "Connect to any standard IMAP server over SSL (993) or STARTTLS (143).",
    },
]


class EmailConnectionError(Exception):
    """Raised when connecting to or reading from an IMAP server fails."""


class _HTMLTextExtractor(HTMLParser):
    _SKIP_TAGS = {"script", "style", "head", "noscript"}
    _BLOCK_TAGS = {"p", "br", "div", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._skip_depth = 0
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in self._SKIP_TAGS:
            self._skip_depth += 1
        elif t in self._BLOCK_TAGS and self._skip_depth == 0:
            self._parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in self._SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif t in self._BLOCK_TAGS and self._skip_depth == 0:
            self._parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            self._parts.append(data)

    def get_text(self) -> str:
        raw = "".join(self._parts)
        raw = re.sub(r"[ \t\r\f\v]+", " ", raw)
        raw = re.sub(r"\n{3,}", "\n\n", raw)
        return raw.strip()


def _html_to_text(html_content: str) -> str:
    parser = _HTMLTextExtractor()
    parser.feed(html_content)
    parser.close()
    return parser.get_text()


def _decode_hdr(value: str | None) -> str:
    if not value:
        return ""
    try:
        return str(make_header(decode_header(value))).strip()
    except Exception:
        return value.strip()


def _decode_bytes(payload: bytes | None, charset: str | None) -> str:
    if not payload:
        return ""
    for enc in [charset, "utf-8", "latin-1"]:
        if not enc:
            continue
        try:
            return payload.decode(enc, errors="replace")
        except (LookupError, UnicodeDecodeError):
            continue
    return payload.decode("utf-8", errors="replace")


def parse_email_message(raw_bytes: bytes, uid: str = "") -> dict[str, Any]:
    """Parse raw RFC 822 email bytes into structured metadata and clean text."""
    msg = email.message_from_bytes(raw_bytes, policy=policy.default)

    subject = _decode_hdr(msg.get("Subject")) or "(No subject)"
    sender = _decode_hdr(msg.get("From")) or "(Unknown sender)"
    recipient = _decode_hdr(msg.get("To"))
    date = _decode_hdr(msg.get("Date"))
    message_id = _decode_hdr(msg.get("Message-ID"))

    plain_parts: list[str] = []
    html_parts: list[str] = []
    attachments: list[str] = []

    if msg.is_multipart():
        for part in msg.walk():
            disposition = str(part.get_content_disposition() or "").lower()
            filename = part.get_filename()
            if filename:
                attachments.append(_decode_hdr(filename))
                continue
            if disposition == "attachment":
                continue
            ctype = part.get_content_type()
            payload = part.get_payload(decode=True)
            if payload is None:
                continue
            text = _decode_bytes(payload, part.get_content_charset())
            if ctype == "text/plain":
                plain_parts.append(text)
            elif ctype == "text/html":
                html_parts.append(text)
    else:
        ctype = msg.get_content_type()
        payload = msg.get_payload(decode=True)
        text = _decode_bytes(payload, msg.get_content_charset())
        if ctype == "text/html":
            html_parts.append(text)
        else:
            plain_parts.append(text)

    body = "\n\n".join(p.strip() for p in plain_parts if p.strip())
    if not body and html_parts:
        body = _html_to_text("\n\n".join(html_parts))
    body = re.sub(r"\r\n?", "\n", body)
    body = re.sub(r"\n{3,}", "\n\n", body).strip()

    if len(body) > MAX_BODY_CHARS:
        body = body[:MAX_BODY_CHARS] + "\n\n[Truncated]"

    preview = re.sub(r"\s+", " ", body).strip()[:160]
    combined = f"Subject: {subject}\n\n{body}" if body else f"Subject: {subject}"

    return {
        "uid": uid,
        "message_id": message_id,
        "subject": subject,
        "sender": sender,
        "recipient": recipient,
        "date": date,
        "body": body,
        "preview": preview,
        "attachments": attachments,
        "combined_text": combined[:20_000],
    }


_LIST_LINE = re.compile(r'^\((?P<flags>[^)]*)\)\s+(?:"(?P<delim>[^"]*)"|NIL)\s+(?P<name>.+)$')


def _parse_folder_name(raw_line: bytes) -> str | None:
    line = raw_line.decode("utf-8", errors="replace").strip()
    m = _LIST_LINE.match(line)
    if not m:
        return None
    flags = m.group("flags").lower()
    if "\\noselect" in flags:
        return None
    name = m.group("name").strip()
    if name.startswith('"') and name.endswith('"') and len(name) >= 2:
        name = name[1:-1].replace('\\"', '"').replace("\\\\", "\\")
    return name or None


def _quote_mailbox(name: str) -> str:
    escaped = name.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def _open_imap(
    host: str,
    port: int,
    use_ssl: bool,
    username: str,
    password: str,
    timeout: int = DEFAULT_TIMEOUT,
) -> imaplib.IMAP4:
    try:
        if use_ssl:
            ctx = ssl.create_default_context()
            conn: imaplib.IMAP4 = imaplib.IMAP4_SSL(host, port, ssl_context=ctx, timeout=timeout)
        else:
            conn = imaplib.IMAP4(host, port, timeout=timeout)
            try:
                conn.starttls(ssl_context=ssl.create_default_context())
            except imaplib.IMAP4.error as exc:
                conn.logout()
                raise EmailConnectionError(
                    f"Server did not accept STARTTLS on port {port}. Enable SSL (port 993) if supported."
                ) from exc
    except (socket.timeout, TimeoutError) as exc:
        raise EmailConnectionError(
            f"Connection to {host}:{port} timed out. Verify the hostname, port, and firewall settings."
        ) from exc
    except socket.gaierror as exc:
        raise EmailConnectionError(f"Could not resolve IMAP server '{host}'.") from exc
    except ssl.SSLError as exc:
        raise EmailConnectionError(f"TLS/SSL handshake failed for {host}:{port}: {exc}") from exc
    except OSError as exc:
        raise EmailConnectionError(f"Could not connect to {host}:{port}: {exc}") from exc

    try:
        conn.login(username, password)
    except imaplib.IMAP4.error as exc:
        try:
            conn.logout()
        except Exception:
            pass
        detail = str(exc)
        if "app" in detail.lower() or "web login" in detail.lower() or "application-specific" in detail.lower():
            hint = " Use an App Password generated in your provider's security settings."
        else:
            hint = " Check your email address and password. Most providers (Gmail, Yahoo, iCloud) require an App Password."
        raise EmailConnectionError(f"Authentication failed.{hint}") from exc
    return conn


def list_folders_and_verify(
    host: str, port: int, use_ssl: bool, username: str, password: str
) -> list[str]:
    conn = _open_imap(host, port, use_ssl, username, password)
    try:
        status, data = conn.list()
        folders: list[str] = []
        if status == "OK" and data:
            for item in data:
                if isinstance(item, bytes):
                    name = _parse_folder_name(item)
                    if name and name not in folders:
                        folders.append(name)
        if not folders:
            folders = ["INBOX"]
        # Put INBOX first, then spam/junk folders, then alphabetical
        def sort_key(f: str) -> tuple[int, str]:
            low = f.lower()
            if low == "inbox":
                return (0, low)
            if "spam" in low or "junk" in low:
                return (1, low)
            return (2, low)

        folders.sort(key=sort_key)
        return folders
    finally:
        try:
            conn.logout()
        except Exception:
            pass


@dataclass
class ImapSession:
    session_id: str
    host: str
    port: int
    use_ssl: bool
    username: str
    password: str
    folders: list[str]
    created_at: float = field(default_factory=time.time)
    last_used: float = field(default_factory=time.time)


class SessionStore:
    """Thread-safe ephemeral in-memory store for active IMAP sessions."""

    def __init__(self, ttl_seconds: int = SESSION_TTL_SECONDS) -> None:
        self._ttl = ttl_seconds
        self._lock = threading.Lock()
        self._sessions: dict[str, ImapSession] = {}

    def _prune_locked(self) -> None:
        now = time.time()
        expired = [sid for sid, s in self._sessions.items() if now - s.last_used > self._ttl]
        for sid in expired:
            del self._sessions[sid]

    def create(
        self, host: str, port: int, use_ssl: bool, username: str, password: str, folders: list[str]
    ) -> ImapSession:
        sid = secrets.token_urlsafe(32)
        session = ImapSession(
            session_id=sid,
            host=host,
            port=port,
            use_ssl=use_ssl,
            username=username,
            password=password,
            folders=folders,
        )
        with self._lock:
            self._prune_locked()
            self._sessions[sid] = session
        return session

    def get(self, session_id: str | None) -> ImapSession | None:
        if not session_id:
            return None
        with self._lock:
            self._prune_locked()
            session = self._sessions.get(session_id)
            if session:
                session.last_used = time.time()
            return session

    def delete(self, session_id: str | None) -> bool:
        if not session_id:
            return False
        with self._lock:
            return self._sessions.pop(session_id, None) is not None


def fetch_folder_messages(
    session: ImapSession, folder: str = "INBOX", limit: int = 20
) -> tuple[list[dict[str, Any]], int]:
    """Fetch the most recent `limit` messages from `folder` in read-only mode.

    Returns (messages_newest_first, total_in_folder).
    """
    limit = max(1, min(int(limit), MAX_SCAN_LIMIT))
    conn = _open_imap(
        session.host, session.port, session.use_ssl, session.username, session.password
    )
    try:
        status, sel_data = conn.select(_quote_mailbox(folder), readonly=True)
        if status != "OK":
            raise EmailConnectionError(f"Could not open folder '{folder}'.")
        total_in_folder = 0
        if sel_data and sel_data[0]:
            try:
                total_in_folder = int(sel_data[0])
            except ValueError:
                total_in_folder = 0

        status, search_data = conn.uid("search", None, "ALL")
        if status != "OK" or not search_data or not search_data[0]:
            return [], total_in_folder

        uids = search_data[0].split()
        total_in_folder = max(total_in_folder, len(uids))
        selected = list(reversed(uids[-limit:]))

        messages: list[dict[str, Any]] = []
        for uid_bytes in selected:
            uid_str = uid_bytes.decode("ascii", errors="ignore")
            f_status, f_data = conn.uid("fetch", uid_bytes, "(BODY.PEEK[])")
            if f_status != "OK" or not f_data:
                continue
            raw_bytes: bytes | None = None
            for part in f_data:
                if isinstance(part, tuple) and len(part) >= 2 and isinstance(part[1], (bytes, bytearray)):
                    raw_bytes = bytes(part[1])
                    break
            if raw_bytes is None:
                continue
            messages.append(parse_email_message(raw_bytes, uid=uid_str))
        return messages, total_in_folder
    except imaplib.IMAP4.error as exc:
        raise EmailConnectionError(f"IMAP error while reading '{folder}': {exc}") from exc
    finally:
        try:
            conn.close()
        except Exception:
            pass
        try:
            conn.logout()
        except Exception:
            pass
