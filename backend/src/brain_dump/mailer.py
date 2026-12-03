"""Sending email. Behind a small interface so tests can capture messages."""

import asyncio
import smtplib
import sys
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Protocol

from brain_dump.config import Settings


@dataclass(frozen=True)
class Mail:
    to: str
    subject: str
    text: str


class Mailer(Protocol):
    async def send(self, mail: Mail) -> None: ...


class SmtpMailer:
    def __init__(self, settings: Settings) -> None:
        self._s = settings

    async def send(self, mail: Mail) -> None:
        await asyncio.to_thread(self._send_sync, mail)

    def _send_sync(self, mail: Mail) -> None:
        msg = EmailMessage()
        msg["From"] = self._s.smtp_from
        msg["To"] = mail.to
        msg["Subject"] = mail.subject
        msg.set_content(mail.text)
        with smtplib.SMTP(self._s.smtp_host, self._s.smtp_port, timeout=10) as smtp:
            if self._s.smtp_starttls:
                smtp.starttls()
            if self._s.smtp_user:
                smtp.login(self._s.smtp_user, self._s.smtp_password)
            smtp.send_message(msg)


class ConsoleMailer:
    """Development only (refused in prod): prints the email, sign-in link included."""

    async def send(self, mail: Mail) -> None:
        print(f"\n--- email to {mail.to}: {mail.subject}\n{mail.text}\n---", file=sys.stderr)


def make_mailer(settings: Settings) -> Mailer:
    return ConsoleMailer() if settings.email_backend == "console" else SmtpMailer(settings)
