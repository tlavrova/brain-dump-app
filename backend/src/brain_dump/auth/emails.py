"""Wording of the emails the app sends."""

from brain_dump.config import Settings
from brain_dump.mailer import Mail


def login_email(settings: Settings, to: str, token: str) -> Mail:
    # The token is in the fragment, so it never reaches server logs or Referer headers.
    link = f"{settings.app_url.rstrip('/')}/auth/verify#token={token}"
    return Mail(
        to=to,
        subject="Sign in to Brain Dump",
        text=(
            f"Open this link to sign in:\n\n{link}\n\n"
            f"It works once and expires in {settings.login_token_minutes} minutes. "
            "If you did not ask for it, ignore this email."
        ),
    )
